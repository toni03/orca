import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  applyAgentTeamStateCommand,
  isAgentTeamEngineCommand,
  sessionsEndedBy,
  type AgentTeamCommand,
  type AgentTeamStateCommand
} from '../../shared/agent-team/agent-team-commands'
import { AgentTeamMutationError } from '../../shared/agent-team/agent-team-mutations'
import type { AgentTeamState } from '../../shared/agent-team/agent-team-types'
import { adoptOrphanProjectGroups } from '../../shared/agent-team/agent-team-project-groups'
import type { Store } from '../persistence/loading-store/store'
import type { Repo } from '../../shared/repository/repo-types'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { AgentTeamEngine, AgentTeamError } from './agent-team-engine'
import { closeAgentTeamSession, type AgentTeamLauncher } from './agent-team-launcher'
import {
  AGENT_TEAM_PROJECT_SPEC_PATH,
  createAgentTeamRuntimeLauncher,
  readRepositoryProjectSpec
} from './agent-team-runtime-launcher'
import { AgentTeamStore } from './agent-team-store'
import { buildAgentTeamContext } from './agent-team-context-build'
import { addAgentTeamManagerBot, syncAgentTeamManagerBots } from './agent-team-manager-bot'
import {
  isEmptyManagerConfig,
  normalizeManagerConfig,
  type AgentTeamManagerConfig
} from '../../shared/agent-team/agent-team-manager-config'
import { startAgentTeamBackground } from './agent-team-background'
import type { AgentTeamUsageSources } from './agent-team-usage-collector'
import { resolveAgentTeamCliCommand } from './agent-team-cli-command'
import type { AgentTeamIssueLiveStatus } from '../../shared/agent-team/agent-team-ipc'
import {
  managerBotIdFor,
  type AgentTeamManagerScope
} from '../../shared/agent-team/agent-team-manager-bots'
import type { Bot } from '../../shared/bot-types'
import { readAgentTeamIssueLiveStatus } from './agent-team-issue-status'
import { reconcileAgentTeamSessionsAfterRestart } from './agent-team-restart-reconcile'
import { watchAgentTeamSessions } from './agent-team-session-watch'
import { AgentTeamTrackerSync } from './agent-team-tracker-sync'
import { effectiveProjectSpecStorage } from '../../shared/agent-team/agent-team-spec-storage'
import type { AgentTeamContext } from '../../shared/agent-team/agent-team-context'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { managerTeamChat } from './agent-team-manager-team-chat'
import { resolveManagerBot, setManagerSummary, tellManagerOwner } from './agent-team-manager-notes'

const TICK_INTERVAL_MS = 30_000
const RECONCILE_DELAY_MS = 15_000

export type AgentTeamProjectSpecRead = {
  storage: 'repository' | 'local'
  text: string
  /** Repository specs are read from this file; null when the repo is remote. */
  path: string | null
}

export class AgentTeamService {
  private readonly engine: AgentTeamEngine
  private readonly launcher: AgentTeamLauncher
  private readonly trackerSync: AgentTeamTrackerSync
  private readonly disposers: (() => void)[] = []

  constructor(
    private readonly store: AgentTeamStore,
    private readonly runtime: OrcaRuntimeService,
    private readonly repos: Store,
    private readonly usage: AgentTeamUsageSources,
    private readonly planLimits: () => RateLimitService | null = () => null
  ) {
    this.launcher = createAgentTeamRuntimeLauncher(runtime, repos, (work) => {
      const botId = managerBotIdFor(store.get(), work)
      const bot = botId
        ? runtime.parts.bots.records.list().find((entry) => entry.id === botId)
        : undefined
      return bot ? { ...bot, coordinatorChat: () => managerTeamChat(runtime, store, bot) } : null
    })
    this.trackerSync = new AgentTeamTrackerSync(store, runtime, repos)
    this.engine = new AgentTeamEngine(store, this.launcher)
  }

  start(): void {
    this.disposers.push(watchAgentTeamSessions(this.runtime, this.launcher, this.engine))
    this.disposers.push(
      ...startAgentTeamBackground({
        store: this.store,
        runtime: this.runtime,
        repos: this.repos,
        usage: this.usage,
        planLimits: this.planLimits(),
        trackerSync: this.trackerSync,
        execute: (command) => void this.execute(command),
        tick: () => void this.engine.tick()
      })
    )
    const timer = setInterval(() => void this.engine.tick(), TICK_INTERVAL_MS)
    timer.unref?.()
    this.disposers.push(() => clearInterval(timer))
    void this.engine.tick()
    // Give the terminal host time to re-attach surviving sessions before judging them.
    const reconcile = setTimeout(
      () =>
        void reconcileAgentTeamSessionsAfterRestart({
          state: () => this.store.get(),
          launcher: this.launcher,
          stopAssignment: (id, reason, detail) =>
            void this.engine.stopUnreported(id, reason, detail)
        }).then(() => this.engine.tick()),
      RECONCILE_DELAY_MS
    )
    reconcile.unref?.()
    this.disposers.push(() => clearTimeout(reconcile))
  }

  stop(): void {
    for (const dispose of this.disposers.splice(0)) {
      dispose()
    }
    this.store.flushSync()
  }

  getState(): AgentTeamState {
    return this.store.get()
  }

  subscribe(listener: (state: AgentTeamState) => void): () => void {
    return this.store.subscribe(listener)
  }

  execute(command: AgentTeamCommand): AgentTeamState {
    try {
      if (isAgentTeamEngineCommand(command)) {
        if (command.kind === 'issue.decide') {
          this.engine.decide(command.issueId, command.decision)
        } else {
          this.engine.report(command.assignmentId, command.result)
        }
        return this.store.get()
      }
      const ruled = this.withFolderRules(command)
      const ended = sessionsEndedBy(this.store.get(), ruled)
      const next = this.store.update((state) =>
        applyAgentTeamStateCommand(this.withOrphanGroupsAdopted(state, ruled), ruled, {
          newId: randomUUID,
          now: Date.now()
        })
      )
      ended.forEach((assignment) => closeAgentTeamSession(this.launcher, assignment))
      void this.engine.tick()
      return next
    } catch (error) {
      if (error instanceof AgentTeamMutationError || error instanceof AgentTeamError) {
        throw new Error(error.message)
      }
      throw error
    }
  }

  context(): Promise<AgentTeamContext> {
    return buildAgentTeamContext(this.store.get(), this.repos, (repoId) =>
      this.readProjectSpec(repoId)
    )
  }

  /** Creates the Manager bot of the current scope; `teamId` or `repoId` names what it runs alone. */
  createManagerBot(args: { agent: Bot['agent']; teamId?: string; repoId?: string }): Promise<Bot> {
    return addAgentTeamManagerBot(this.runtime, this.store, {
      ...args,
      cliCommand: resolveAgentTeamCliCommand(),
      repoName: (repoId) => this.repos.getRepo(repoId)?.displayName ?? repoId
    })
  }

  setManagerScope(scope: AgentTeamManagerScope): AgentTeamState {
    return this.store.update((state) => ({ ...state, managerScope: scope }))
  }

  /** Saves the user's Manager setup and rewrites the SOUL and skills of every Manager bot to match. */
  setManagerConfig(config: AgentTeamManagerConfig | null): AgentTeamState {
    const normalized = config ? normalizeManagerConfig(config) : undefined
    const next = this.store.update((state) => {
      const { managerConfig: _previous, ...rest } = state
      return isEmptyManagerConfig(normalized) ? rest : { ...rest, managerConfig: normalized }
    })
    void syncAgentTeamManagerBots(this.runtime, this.store, resolveAgentTeamCliCommand()).catch(
      (error: unknown) => console.warn('[agent-team] applying the Manager setup failed:', error)
    )
    return next
  }

  /** The Manager a CLI call means: named, the calling chat's bot, or the only one. */
  managerBot(target: { manager?: string; callerBotId?: string }): Bot {
    return resolveManagerBot(this.store.get(), this.runtime.parts.bots.records.list(), target)
  }

  tellOwner(bot: Bot, text: string): Promise<void> {
    return tellManagerOwner(this.runtime, this.store, bot, text)
  }

  setManagerSummary(botId: string, text: string): AgentTeamState {
    return setManagerSummary(this.store, botId, text)
  }

  /** Orca's repos and project groups, for CLI commands that name a project or group. */
  repoCatalog(): { repos: Repo[]; projectGroups: ProjectGroup[] } {
    return { repos: this.repos.getRepos(), projectGroups: this.repos.getProjectGroups() }
  }

  /** Display names for clients without the repo list, e.g. Orca Mobile. */
  projectLabels(): { repoId: string; name: string; color: string | null }[] {
    return this.store.get().projects.map((project) => {
      const repo = this.repos.getRepo(project.repoId)
      return {
        repoId: project.repoId,
        name: repo?.displayName ?? project.repoId,
        color: repo?.badgeColor ?? null
      }
    })
  }

  issueLiveStatus(issueId: string): Promise<AgentTeamIssueLiveStatus> {
    const issue = this.store.get().issues.find((candidate) => candidate.id === issueId)
    return issue
      ? readAgentTeamIssueLiveStatus(this.runtime, issue)
      : Promise.resolve({ tracker: null, review: null })
  }

  /** Folder projects share one directory, so their issues always lock the project. */
  liveProjectGroupIds(): Set<string> {
    return new Set(this.repos.getProjectGroups().map((group) => group.id))
  }

  private withOrphanGroupsAdopted(
    state: AgentTeamState,
    command: AgentTeamStateCommand
  ): AgentTeamState {
    return command.kind === 'group.update'
      ? adoptOrphanProjectGroups(state, command.group, this.liveProjectGroupIds())
      : state
  }

  private withFolderRules(command: AgentTeamStateCommand): AgentTeamStateCommand {
    const isFolder = (repoId: string): boolean => this.repos.getRepo(repoId)?.kind === 'folder'
    if (command.kind === 'issue.create' && isFolder(command.repoId)) {
      return { ...command, scope: 'exclusive' }
    }
    if (command.kind === 'issue.update' && command.scope && command.scope !== 'exclusive') {
      const issue = this.store.get().issues.find((candidate) => candidate.id === command.issueId)
      if (issue && isFolder(issue.repoId)) {
        return { ...command, scope: 'exclusive' }
      }
    }
    return command
  }

  async readProjectSpec(repoId: string): Promise<AgentTeamProjectSpecRead> {
    const project = this.store.get().projects.find((candidate) => candidate.repoId === repoId)
    const repo = this.repos.getRepo(repoId)
    if (effectiveProjectSpecStorage(project, repo) === 'local') {
      return { storage: 'local', text: project?.localSpec ?? '', path: null }
    }
    if (!repo) {
      return { storage: 'repository', text: '', path: null }
    }
    return {
      storage: 'repository',
      text: (await readRepositoryProjectSpec(repo.path)) ?? '',
      path: join(repo.path, AGENT_TEAM_PROJECT_SPEC_PATH)
    }
  }

  async writeProjectSpec(repoId: string, text: string): Promise<void> {
    const project = this.store.get().projects.find((candidate) => candidate.repoId === repoId)
    const repo = this.repos.getRepo(repoId)
    if (effectiveProjectSpecStorage(project, repo) === 'local') {
      this.execute({ kind: 'project.update', repoId, patch: { localSpec: text } })
      return
    }
    if (!repo) {
      throw new Error('This project is no longer in Orca.')
    }
    const file = join(repo.path, AGENT_TEAM_PROJECT_SPEC_PATH)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text, 'utf8')
  }
}

export function createAgentTeamService(
  runtime: OrcaRuntimeService,
  repos: Store,
  usage: AgentTeamUsageSources,
  planLimits?: () => RateLimitService | null
): AgentTeamService {
  return new AgentTeamService(new AgentTeamStore(), runtime, repos, usage, planLimits)
}
