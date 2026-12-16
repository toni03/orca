import type { GitStatusResult } from '../../shared/git/status/git-status-types'
import { replaceAgentTeamIssue } from '../../shared/agent-team/agent-team-pipeline'
import type { AgentTeamState } from '../../shared/agent-team/agent-team-types'

/** Notes on the issue which of its worktrees stayed on disk, and why. */
export function recordKeptWorktree(
  state: AgentTeamState,
  issueId: string,
  worktreeId: string,
  reason: string
): AgentTeamState {
  const issue = state.issues.find((candidate) => candidate.id === issueId)
  if (!issue) {
    return state
  }
  const others = (issue.keptWorktrees ?? []).filter((entry) => entry.worktreeId !== worktreeId)
  return replaceAgentTeamIssue(state, {
    ...issue,
    keptWorktrees: [...others, { worktreeId, reason }]
  })
}

/** Force removes only what the seats left untracked; `kept` says why a worktree must stay. */
export type FinishedWorktreeRemoval = { force: boolean } | { kept: string }

const LISTED_PATHS = 3

/** How the worktree of a done or discarded issue goes: its scratch files with it, real work never. */
export function finishedWorktreeRemoval(status: GitStatusResult | null): FinishedWorktreeRemoval {
  if (!status || status.readError) {
    // Unknown state: Orca's own clean check decides.
    return { force: false }
  }
  // Edits inside a submodule (a build regenerating its files) are not the issue's work; a moved
  // submodule commit is.
  const changed = status.entries.filter((entry) =>
    entry.submodule ? entry.submodule.commitChanged : entry.status !== 'untracked'
  )
  if (changed.length > 0 || status.didHitLimit) {
    const paths = changed
      .slice(0, LISTED_PATHS)
      .map((entry) => (entry.submodule ? `${entry.path} (submodule commit)` : entry.path))
    const more = changed.length > LISTED_PATHS || status.didHitLimit ? ', …' : ''
    return { kept: `uncommitted changes (${paths.join(', ')}${more})` }
  }
  const upstream = status.upstreamStatus
  if (upstream?.hasUpstream && upstream.ahead > 0) {
    return {
      kept: `${upstream.ahead} commit(s) not pushed to ${upstream.upstreamName ?? 'its upstream'}`
    }
  }
  // Force also covers a clean checkout with submodules, which Git never removes without it.
  return { force: true }
}
