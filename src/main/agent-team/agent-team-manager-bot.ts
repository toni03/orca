// The Manager is an Orca bot: made here with the orca-team skill, then talked to like any bot.
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { botFirstKickoff } from '../../shared/bots/create/bot-import'
import { BOT_OWN_SKILLS_FOLDER } from '../../shared/bots/sharing/bot-package'
import {
  AGENT_TEAM_MANAGER_SKILL,
  AGENT_TEAM_MANAGER_TEMPLATE_SKILLS,
  composeAgentTeamManagerSkill
} from '../../shared/agent-team/agent-team-manager-prompt'
import { BOT_TEMPLATE_SKILL_TEXT } from '../bots/bot-template-skills/bot-template-skill-text'
import type { BotTemplateSkill } from '../../shared/bots/create/bot-templates'
import type { AgentTeamManagerConfig } from '../../shared/agent-team/agent-team-manager-config'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runtimeBotChats } from '../bots/chats/bot-chat-session'
import { applyBotPackage } from '../bots/sharing/bot-package-apply'
import { BOT_MEMORY_SEED, botHomeFolder } from '../bots/workspaces/bot-home'
import { botShareCreateDeps } from '../runtime/rpc/methods/bots/sharing/share-create-deps'
import {
  allManagerBotIds,
  managerScopeOf,
  pruneManagerBots
} from '../../shared/agent-team/agent-team-manager-bots'
import type { AgentTeamStore } from './agent-team-store'

export type AgentTeamManagerBotInput = {
  agent: Bot['agent']
  /** The team it manages alone; absent for the Manager of every team. */
  team?: { id: string; name: string }
  /** The project it manages alone, with one Manager per project. */
  project?: { repoId: string; name: string }
  /** With one Manager per project: the Manager of the projects that have none of their own. */
  otherProjects?: boolean
  cliCommand: string | null
  config?: AgentTeamManagerConfig
}

function managerPurpose(input: AgentTeamManagerBotInput): string {
  if (input.team) {
    return `Manages the ${input.team.name} agent team in Orca (team id ${input.team.id}): only that team's issues, seats and steps.`
  }
  if (input.project) {
    return `Manages the agent teams' work on the ${input.project.name} project in Orca (repo id ${input.project.repoId}): only that project's issues, seats and steps, whichever team runs them.`
  }
  return input.otherProjects
    ? "Manages the agent teams' work in Orca on the projects that have no Manager of their own: their issues, seats and steps."
    : "Manages the user's agent teams in Orca: issues, seats, steps and what waits for the user."
}

function managerName(input: AgentTeamManagerBotInput): string {
  const owner = input.team?.name ?? input.project?.name
  return owner ? `${owner} Manager` : 'Team Manager'
}

/** Orca's template skills a Manager gets: its own and any the user chose. */
function managerTemplateSkills(config: AgentTeamManagerConfig | undefined): BotTemplateSkill[] {
  const chosen = (config?.skills ?? []).filter((skill): skill is BotTemplateSkill =>
    Object.hasOwn(BOT_TEMPLATE_SKILL_TEXT, skill)
  )
  return [...new Set<BotTemplateSkill>([...AGENT_TEAM_MANAGER_TEMPLATE_SKILLS, ...chosen])]
}

/** Creates the Manager bot with its skill and sends its first turn, as New bot does. */
export async function createAgentTeamManagerBot(
  runtime: OrcaRuntimeService,
  input: AgentTeamManagerBotInput
): Promise<Bot> {
  runtime.parts.bots.records.assertEnabled()
  const created = await runtime.parts.bots.records.create({
    name: managerName(input),
    agent: input.agent,
    seed: {
      purpose: managerPurpose(input),
      does: 'Turns requests into tracker issues, queues them for the seats, unblocks them and reports progress.',
      reports: 'Here, when you ask and when tracker-linked issues move'
    }
  })
  const bot = await applyBotPackage(botShareCreateDeps(runtime), created, {
    files: [
      {
        to: `${BOT_OWN_SKILLS_FOLDER}/${AGENT_TEAM_MANAGER_SKILL}/SKILL.md`,
        text: composeAgentTeamManagerSkill(input.cliCommand, input.config?.skills)
      },
      ...managerTemplateSkills(input.config).map((skill) => ({
        to: `${BOT_OWN_SKILLS_FOLDER}/${skill}/SKILL.md`,
        text: BOT_TEMPLATE_SKILL_TEXT[skill]
      })),
      ...(input.config?.soul
        ? [
            {
              to: 'SOUL.md',
              text: `${input.config.soul}
`
            }
          ]
        : []),
      ...(input.config?.memorySeed
        ? [
            {
              to: 'MEMORY.md',
              text: `${BOT_MEMORY_SEED}
${input.config.memorySeed}
`
            }
          ]
        : [])
    ],
    tools: [],
    schedules: [],
    setup: {
      template: 'Agent team Manager',
      firstSteps:
        'Uses its orca-team skill: reads `orca team context --json` and asks what the team should work on.',
      connectors: [],
      toolsToSignIn: [],
      schedulesOff: [],
      eventsSuggested: []
    }
  })
  runtimeBotChats(runtime)
    .sendToChat(bot.id, 'owner', botFirstKickoff(bot), 'bot-created')
    .catch((error: unknown) => console.warn('[agent-team] Manager first turn failed:', error))
  return bot
}

/** Rewrites the skill of existing Manager bots, so they follow this build's CLI and the user's Manager
 *  setup, writes that setup's SOUL.md, and adds the template skills they lack; a template skill the owner
 *  edited stays as it is, and MEMORY.md is never touched. */
export async function refreshAgentTeamManagerSkill(
  runtime: OrcaRuntimeService,
  botIds: readonly string[],
  cliCommand: string | null,
  config?: AgentTeamManagerConfig
): Promise<void> {
  const deps = botShareCreateDeps(runtime)
  const text = composeAgentTeamManagerSkill(cliCommand, config?.skills)
  const writeIfChanged = async (path: string, next: string): Promise<void> => {
    if ((await deps.filesystem.readText(path)) !== next) {
      await deps.filesystem.writeText(path, next)
    }
  }
  for (const bot of runtime.parts.bots.records
    .list()
    .filter((entry) => botIds.includes(entry.id))) {
    const home = botHomeFolder(bot, deps.botsRoot())
    const folder = join(home, BOT_OWN_SKILLS_FOLDER, AGENT_TEAM_MANAGER_SKILL)
    await deps.filesystem.makeDirectory(folder)
    await writeIfChanged(join(folder, 'SKILL.md'), text)
    if (config?.soul) {
      await writeIfChanged(
        join(home, 'SOUL.md'),
        `${config.soul}
`
      )
    }
    for (const skill of managerTemplateSkills(config)) {
      const skillFolder = join(home, BOT_OWN_SKILLS_FOLDER, skill)
      const skillPath = join(skillFolder, 'SKILL.md')
      if ((await deps.filesystem.readText(skillPath)) === null) {
        await deps.filesystem.makeDirectory(skillFolder)
        await deps.filesystem.writeText(skillPath, BOT_TEMPLATE_SKILL_TEXT[skill])
      }
    }
  }
}

type ManagerBotStore = Pick<AgentTeamStore, 'get' | 'update'>

/** Creates the Manager bot for the current scope and records it: `teamId` with one per team, `repoId`
 *  with one per project (none there makes the Manager of the projects without their own). */
export async function addAgentTeamManagerBot(
  runtime: OrcaRuntimeService,
  store: ManagerBotStore,
  args: {
    agent: Bot['agent']
    teamId?: string
    repoId?: string
    cliCommand: string | null
    repoName: (repoId: string) => string
  }
): Promise<Bot> {
  const state = store.get()
  const scope = managerScopeOf(state)
  const team =
    scope === 'per-team' ? state.teams.find((candidate) => candidate.id === args.teamId) : undefined
  if (scope === 'per-team' && !team) {
    throw new Error('Pick the team this Manager runs.')
  }
  const repoId = scope === 'per-project' ? args.repoId : undefined
  if (repoId && !state.projects.some((project) => project.repoId === repoId)) {
    throw new Error('That project is not set up in Settings › Team.')
  }
  const bot = await createAgentTeamManagerBot(runtime, {
    agent: args.agent,
    cliCommand: args.cliCommand,
    config: state.managerConfig,
    ...(team ? { team: { id: team.id, name: team.name } } : {}),
    ...(repoId ? { project: { repoId, name: args.repoName(repoId) } } : {}),
    ...(scope === 'per-project' && !repoId ? { otherProjects: true } : {})
  })
  store.update((current) => {
    const bots = current.managerBots ?? {}
    const managerBots = team
      ? { ...bots, teams: { ...bots.teams, [team.id]: bot.id } }
      : repoId
        ? { ...bots, projects: { ...bots.projects, [repoId]: bot.id } }
        : { ...bots, shared: bot.id }
    return { ...current, managerBots }
  })
  return bot
}

/** Forgets Manager bots the user deleted and keeps the others' skill current. */
export async function syncAgentTeamManagerBots(
  runtime: OrcaRuntimeService,
  store: ManagerBotStore,
  cliCommand: string | null
): Promise<void> {
  if (!runtime.parts.bots.records.enabled()) {
    return
  }
  const existing = new Set(runtime.parts.bots.records.list().map((bot) => bot.id))
  const pruned = pruneManagerBots(store.get().managerBots, (botId) => existing.has(botId))
  if (JSON.stringify(pruned) !== JSON.stringify(store.get().managerBots)) {
    store.update((current) => ({ ...current, managerBots: pruned }))
  }
  await refreshAgentTeamManagerSkill(
    runtime,
    allManagerBotIds(pruned),
    cliCommand,
    store.get().managerConfig
  )
}
