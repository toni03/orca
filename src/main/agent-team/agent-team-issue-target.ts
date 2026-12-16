import { teamProjectRepoId } from '../../shared/agent-team/agent-team-project-groups'
import { projectTracker } from '../../shared/agent-team/agent-team-project-tracker'
import type { AgentTeamState, AgentTeamTrackerRef } from '../../shared/agent-team/agent-team-types'
import type { Repo } from '../../shared/repository/repo-types'
import { resolveByIdOrName } from './agent-team-config-views'
import { resolveTeam } from './agent-team-structure-views'

export type AgentTeamIssueTarget = {
  repoId: string
  teamId: string
  tracker?: AgentTeamTrackerRef
}

/** Where `orca team issue add` files an issue: project and team by id or name, and the
 *  project's effective tracker (chosen or the repo's code host), as `team project show` reports it. */
export function resolveIssueTarget(
  state: AgentTeamState,
  repos: readonly Repo[],
  ref: { repo: string; team: string; trackerKey?: string; trackerUrl?: string }
): AgentTeamIssueTarget {
  const repo = resolveByIdOrName(
    repos,
    ref.repo,
    (candidate) => candidate.id,
    (candidate) => candidate.displayName,
    'project',
    'orca team context'
  )
  const repoId = teamProjectRepoId(state, repo.id)
  const team = resolveTeam(state, ref.team)
  if (!ref.trackerKey) {
    return { repoId, teamId: team.id }
  }
  const provider = projectTracker(
    state.projects.find((project) => project.repoId === repoId),
    repos.find((candidate) => candidate.id === repoId)
  )?.provider
  if (!provider) {
    throw new Error(
      'Link a tracker to this project in Team settings before recording a tracker key.'
    )
  }
  return {
    repoId,
    teamId: team.id,
    tracker: {
      provider,
      key: ref.trackerKey,
      ...(ref.trackerUrl ? { url: ref.trackerUrl } : {})
    }
  }
}
