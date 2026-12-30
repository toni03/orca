import type { AgentTeamState } from './agent-team-types'

/** One Manager bot for every team, one per team, or one per project: the user picks which they talk to. */
export type AgentTeamManagerScope = 'shared' | 'per-team' | 'per-project'

export const AGENT_TEAM_MANAGER_SCOPES: readonly AgentTeamManagerScope[] = [
  'shared',
  'per-team',
  'per-project'
]

/** Orca bot ids by what they manage. */
export type AgentTeamManagerBots = {
  /** Every team; with one per project, the projects that have no Manager of their own. */
  shared?: string
  /** By team id. */
  teams?: Record<string, string>
  /** By the project's repo id (a group's tracker repo). */
  projects?: Record<string, string>
}

/** The work a Manager is asked about: an issue's team and project. */
export type AgentTeamManagedWork = { teamId: string | null; repoId?: string | null }

/** What one Manager bot runs. */
export type AgentTeamManagerCoverage =
  | { kind: 'all' }
  | { kind: 'teams'; teamIds: string[] }
  /** `others`: it also runs the projects that have no Manager of their own. */
  | { kind: 'projects'; repoIds: string[]; others: boolean }

type ScopeState = Pick<AgentTeamState, 'managerScope' | 'managerBots'>

export function managerScopeOf(state: Pick<AgentTeamState, 'managerScope'>): AgentTeamManagerScope {
  return state.managerScope ?? 'shared'
}

/** The bot that manages `work`, or null when that Manager was never created. */
export function managerBotIdFor(state: ScopeState, work: AgentTeamManagedWork): string | null {
  const bots = state.managerBots ?? {}
  const scope = managerScopeOf(state)
  if (scope === 'per-team' && work.teamId !== null) {
    return bots.teams?.[work.teamId] ?? null
  }
  if (scope === 'per-project' && work.repoId) {
    return bots.projects?.[work.repoId] ?? bots.shared ?? null
  }
  return bots.shared ?? null
}

/** Every Manager bot the current scope uses, each with what it runs. */
export function activeManagerBots(
  state: ScopeState & Pick<AgentTeamState, 'teams' | 'projects'>
): { botId: string; covers: AgentTeamManagerCoverage }[] {
  const bots = state.managerBots ?? {}
  const scope = managerScopeOf(state)
  if (scope === 'per-team') {
    return state.teams.flatMap((team) => {
      const botId = bots.teams?.[team.id]
      return botId ? [{ botId, covers: { kind: 'teams' as const, teamIds: [team.id] } }] : []
    })
  }
  if (scope === 'shared') {
    return bots.shared ? [{ botId: bots.shared, covers: { kind: 'all' } }] : []
  }
  const own = state.projects.flatMap((project) => {
    const botId = bots.projects?.[project.repoId]
    return botId
      ? [{ botId, covers: { kind: 'projects' as const, repoIds: [project.repoId], others: false } }]
      : []
  })
  if (!bots.shared) {
    return own
  }
  const rest = state.projects
    .filter((project) => !bots.projects?.[project.repoId])
    .map((project) => project.repoId)
  return [...own, { botId: bots.shared, covers: { kind: 'projects', repoIds: rest, others: true } }]
}

/** Drops ids of bots that no longer exist, so a deleted bot can be created again. */
export function pruneManagerBots(
  bots: AgentTeamManagerBots | undefined,
  exists: (botId: string) => boolean
): AgentTeamManagerBots | undefined {
  if (!bots) {
    return bots
  }
  const keep = (byId: Record<string, string> | undefined): Record<string, string> =>
    Object.fromEntries(Object.entries(byId ?? {}).filter(([, botId]) => exists(botId)))
  const teams = keep(bots.teams)
  const projects = keep(bots.projects)
  return {
    ...(bots.shared && exists(bots.shared) ? { shared: bots.shared } : {}),
    ...(Object.keys(teams).length > 0 ? { teams } : {}),
    ...(Object.keys(projects).length > 0 ? { projects } : {})
  }
}

/** Every Manager bot id recorded, whatever the scope. */
export function allManagerBotIds(bots: AgentTeamManagerBots | undefined): string[] {
  const ids = [
    bots?.shared,
    ...Object.values(bots?.teams ?? {}),
    ...Object.values(bots?.projects ?? {})
  ]
  return [...new Set(ids.filter((id): id is string => typeof id === 'string'))]
}
