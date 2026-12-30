import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AgentTeamManagedWork } from '../../shared/agent-team/agent-team-manager-bots'
import type { AgentTeamProject } from '../../shared/agent-team/agent-team-types'
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { normalizeLocalBranchRef } from '../git/worktrees/worktree-operation-options'
import { effectiveProjectSpecStorage } from '../../shared/agent-team/agent-team-spec-storage'
import { resolveAgentTeamCliCommand } from './agent-team-cli-command'
import {
  extraDirArgs,
  seatLaunchPreferences as launchPreferences
} from './agent-team-seat-launch-args'
import type { AgentTeamLauncher } from './agent-team-launcher'
import { BOT_TEMPLATE_SKILLS, type BotTemplateSkill } from '../../shared/bots/create/bot-templates'
import { BOT_TEMPLATE_SKILL_TEXT } from '../bots/bot-template-skills/bot-template-skill-text'
import { keptSessionMethods } from './agent-team-kept-sessions'
import { readAgentDefinition } from './agent-team-agent-definitions'
import { runtimeWorktreeMethods } from './agent-team-runtime-worktrees'
import {
  liveWorkerSeats,
  sendToWorkerSeat,
  startWorkerSeat,
  stopWorkerSeat,
  workerSeatDispatch,
  workerSeatHandle,
  WorkerSeatWatch,
  type WorkerSeatManager
} from './agent-team-worker-seats'

/** Lets the report command print its answer before the tab goes away. */
const CLOSE_AFTER_REPORT_MS = 5_000

/** Repository-stored specs live at this path in the project's main checkout. */
export const AGENT_TEAM_PROJECT_SPEC_PATH = join('.orca', 'agent-team.md')

export async function readRepositoryProjectSpec(repoPath: string): Promise<string | null> {
  try {
    const text = await readFile(join(repoPath, AGENT_TEAM_PROJECT_SPEC_PATH), 'utf8')
    return text.trim() ? text : null
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

export function createAgentTeamRuntimeLauncher(
  runtime: OrcaRuntimeService,
  store: Store,
  /** The Manager bot that coordinates an issue's seats as Orca workers; null keeps terminal seats. */
  managerFor: (work: AgentTeamManagedWork) => WorkerSeatManager | null = () => null
): AgentTeamLauncher {
  const ptyIdByHandle = new Map<string, string>()
  const turnStopListeners = new Set<(handle: string, reason: string) => void>()
  const workers = new WorkerSeatWatch(runtime, ({ handle, reason }) => {
    for (const listener of turnStopListeners) {
      listener(handle, reason)
    }
  })
  // Orca workers take no extra dirs, so a grouped issue's seats stay terminals that can add them.
  const workerManager = (
    work: { teamId: string; repoId: string },
    extraDirs: string[] | undefined
  ): WorkerSeatManager | null => {
    const manager =
      extraDirs?.length || !runtime.parts.bots.records.enabled() ? null : managerFor(work)
    return manager?.chatSessionId ? manager : null
  }
  const closeSession = async (terminalHandle: string): Promise<void> => {
    const dispatchId = workerSeatDispatch(terminalHandle)
    if (dispatchId) {
      workers.forget(dispatchId)
    }
    await new Promise((resolve) => setTimeout(resolve, CLOSE_AFTER_REPORT_MS))
    await (dispatchId
      ? stopWorkerSeat(runtime, dispatchId)
      : runtime.parts.tabClose.closeTerminal(terminalHandle))
  }

  return {
    cliCommand: resolveAgentTeamCliCommand,
    readAgentDefinition,
    orcaSkillText: (name) =>
      (BOT_TEMPLATE_SKILLS as readonly string[]).includes(name)
        ? BOT_TEMPLATE_SKILL_TEXT[name as BotTemplateSkill]
        : null,
    isFolderProject: (repoId) => store.getRepo(repoId)?.kind === 'folder',
    repoName: (repoId) => store.getRepo(repoId)?.displayName ?? repoId,
    async createLinkedWorktree({ repoId, name, baseBranch, title, branch }) {
      const create = (reuse: string | undefined) =>
        runtime.parts.workspaceCreation.createManagedWorktree({
          repoSelector: `id:${repoId}`,
          name,
          ...(baseBranch ? { baseBranch } : {}),
          ...(reuse
            ? { branchIntent: 'open-existing-v2' as const, branchNameOverride: reuse }
            : {}),
          displayName: title,
          displayNameKind: 'user',
          runHooks: false,
          setupDecision: 'run',
          activate: false,
          lineage: { noParent: true }
        })
      // Older issues saved the full ref, which Orca would prefix again.
      const reuse = branch ? normalizeLocalBranchRef(branch) : undefined
      const created = await create(reuse).catch((error: unknown) => {
        if (reuse && error instanceof Error && /was not found locally/.test(error.message)) {
          return create(undefined)
        }
        throw error
      })
      return {
        worktreeId: created.worktree.id,
        path: created.worktree.path,
        ...(created.worktree.branch
          ? { branch: normalizeLocalBranchRef(created.worktree.branch) }
          : {})
      }
    },
    async launchInNewWorktree({
      teamId,
      repoId,
      name,
      baseBranch,
      seat,
      prompt,
      title,
      extraDirs
    }) {
      const repo = store.getRepo(repoId)
      const manager = repo?.kind === 'folder' ? null : workerManager({ teamId, repoId }, extraDirs)
      if (manager) {
        const started = await startWorkerSeat(runtime, manager, {
          placement: { kind: 'new-worktree', repoId, name, ...(baseBranch ? { baseBranch } : {}) },
          seat,
          prompt,
          title
        })
        if (!started.worktreeId) {
          await stopWorkerSeat(runtime, started.dispatchId).catch(() => undefined)
          throw new Error('The worker started, but Orca did not report its worktree.')
        }
        return {
          worktreeId: started.worktreeId,
          ...(started.branch ? { branch: started.branch } : {}),
          terminalHandle: workerSeatHandle(started.dispatchId)
        }
      }
      const extraAgentArgs = extraDirArgs(seat.agent, extraDirs)
      if (repo?.kind === 'folder') {
        // No git to isolate a worktree: Build works in the folder, and every issue locks the project.
        const launched = await runtime.parts.launches.launchAgentTerminal(`path:${repo.path}`, {
          agent: seat.agent,
          prompt,
          title,
          suppressStartupUpdatePrompt: true,
          // Seat steps run unattended: they must not unfold collapsed projects in the sidebar.
          surfaceOwner: false,
          ...(launchPreferences(seat) ? { launchPreferences: launchPreferences(seat) } : {})
        })
        if (launched.ptyId) {
          ptyIdByHandle.set(launched.handle, launched.ptyId)
        }
        return { worktreeId: launched.worktreeId, terminalHandle: launched.handle }
      }
      const created = await runtime.parts.workspaceCreation.createManagedWorktree({
        repoSelector: `id:${repoId}`,
        name,
        ...(baseBranch ? { baseBranch } : {}),
        displayName: title,
        displayNameKind: 'user',
        runHooks: false,
        setupDecision: 'run',
        awaitTerminalProvisioning: true,
        createdWithAgent: seat.agent,
        startupAgent: seat.agent,
        startupPrompt: prompt,
        startupLaunchSource: 'agent-team',
        startupSuppressUpdatePrompt: true,
        ...(extraAgentArgs ? { startupExtraAgentArgs: extraAgentArgs } : {}),
        ...(launchPreferences(seat) ? { startupLaunchPreferences: launchPreferences(seat) } : {}),
        activate: false,
        lineage: { noParent: true }
      })
      const handle = created.startupTerminal?.handle
      if (!handle) {
        throw new Error(
          created.warning || 'The worktree was created, but no agent terminal started.'
        )
      }
      if (created.startupTerminal?.ptyId) {
        ptyIdByHandle.set(handle, created.startupTerminal.ptyId)
      }
      return {
        worktreeId: created.worktree.id,
        ...(created.worktree.branch
          ? { branch: normalizeLocalBranchRef(created.worktree.branch) }
          : {}),
        terminalHandle: handle
      }
    },

    async launchInWorktree({ teamId, repoId, worktreeId, seat, prompt, title, extraDirs }) {
      const manager = workerManager({ teamId, repoId }, extraDirs)
      if (manager) {
        const started = await startWorkerSeat(runtime, manager, {
          placement: { kind: 'worktree', worktreeId },
          seat,
          prompt,
          title
        })
        return { terminalHandle: workerSeatHandle(started.dispatchId) }
      }
      const extraAgentArgs = extraDirArgs(seat.agent, extraDirs)
      const launched = await runtime.parts.launches.launchAgentTerminal(`id:${worktreeId}`, {
        agent: seat.agent,
        prompt,
        title,
        suppressStartupUpdatePrompt: true,
        // Seat steps run unattended: they must not unfold collapsed projects in the sidebar.
        surfaceOwner: false,
        ...(extraAgentArgs ? { extraAgentArgs } : {}),
        ...(launchPreferences(seat) ? { launchPreferences: launchPreferences(seat) } : {})
      })
      if (launched.ptyId) {
        ptyIdByHandle.set(launched.handle, launched.ptyId)
      }
      return { terminalHandle: launched.handle }
    },

    async readProjectSpec(project: AgentTeamProject | undefined, repoId: string) {
      const repo = store.getRepo(repoId)
      if (effectiveProjectSpecStorage(project, repo) === 'local') {
        return project?.localSpec?.trim() ? project.localSpec : null
      }
      if (!repo) {
        return null
      }
      return readRepositoryProjectSpec(repo.path)
    },

    async liveTerminals(handles) {
      const dispatchIds = handles.flatMap((handle) => workerSeatDispatch(handle) ?? [])
      const terminalHandles = handles.filter((handle) => !workerSeatDispatch(handle))
      const listed = terminalHandles.length
        ? await runtime.parts.queries
            .listTerminals(undefined, terminalHandles.length, {
              handles: terminalHandles,
              requireFreshPtyLiveness: true
            })
            .catch(() => null)
        : { terminals: [] }
      if (!listed) {
        return null
      }
      const live = new Map<string, string | null>(
        listed.terminals
          .filter((terminal) => terminal.connected)
          .map((terminal) => [terminal.handle, terminal.ptyId])
      )
      for (const dispatchId of await liveWorkerSeats(runtime, dispatchIds)) {
        live.set(workerSeatHandle(dispatchId), null)
      }
      return live
    },
    watchTurnStops(listener) {
      turnStopListeners.add(listener)
      return () => {
        turnStopListeners.delete(listener)
        if (turnStopListeners.size === 0) {
          workers.dispose()
        }
      }
    },
    async sendToSession(terminalHandle, text) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      if (dispatchId) {
        sendToWorkerSeat(runtime, dispatchId, text)
        return
      }
      await runtime.parts.input.sendTerminalAgentPrompt(terminalHandle, text, {
        inputKind: 'driving'
      })
    },
    closeSession,
    ...keptSessionMethods({ runtime, workers, workerManager, closeSession }),
    async findMergeRequest(repoId, branch) {
      const reply = await runtime.getHostedReviewForBranch({
        repoSelector: `id:${repoId}`,
        branch,
        force: true
      })
      const review = reply && 'readOutcome' in reply ? reply.review : reply
      return review ? { url: review.url, state: review.state, updatedAt: review.updatedAt } : null
    },
    ...runtimeWorktreeMethods(runtime),
    watchExit(terminalHandle, onExit, knownPtyId) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      if (dispatchId) {
        workers.watch(dispatchId, onExit)
        return
      }
      const ptyId = ptyIdByHandle.get(terminalHandle) ?? knownPtyId
      if (!ptyId) {
        return
      }
      const unsubscribe = runtime.parts.ptyHost.subscribeToPtyExit(ptyId, () => {
        unsubscribe()
        ptyIdByHandle.delete(terminalHandle)
        onExit()
      })
    }
  }
}
