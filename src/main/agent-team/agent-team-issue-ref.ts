import type { AgentTeamState } from '../../shared/agent-team/agent-team-types'

/** An issue by its Orca id or, when unambiguous, its tracker key (`#48`, `API-128`). */
export function resolveIssueId(state: AgentTeamState, ref: string): string {
  const wanted = ref.trim()
  if (state.issues.some((issue) => issue.id === wanted)) {
    return wanted
  }
  const key = wanted.replace(/^#/, '').toLowerCase()
  const matches = state.issues.filter(
    (issue) =>
      issue.status !== 'discarded' && issue.tracker?.key.replace(/^#/, '').toLowerCase() === key
  )
  if (matches.length === 1) {
    return matches[0].id
  }
  throw new Error(
    matches.length > 1
      ? `${ref} matches several issues; pass the issue id from orca team issues.`
      : `No issue ${ref}. Run orca team issues to list them.`
  )
}
