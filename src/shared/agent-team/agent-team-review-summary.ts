import type { AgentTeamIssueLiveStatus } from './agent-team-ipc'

export type AgentTeamReview = NonNullable<AgentTeamIssueLiveStatus['review']>
export type AgentTeamRepoReview = { repoId: string; review: AgentTeamReview }

/** Every review of an issue, its own repo first, then the other repos of its group. */
export function issueRepoReviews(
  repoId: string,
  status: AgentTeamIssueLiveStatus | null
): AgentTeamRepoReview[] {
  if (!status) {
    return []
  }
  return [
    ...(status.review ? [{ repoId, review: status.review }] : []),
    ...(status.linkedReviews ?? [])
  ]
}

/** A grouped issue is merged only once every one of its reviews is. */
export function summarizeReviews(reviews: readonly AgentTeamRepoReview[]): {
  total: number
  merged: number
  allMerged: boolean
} {
  const merged = reviews.filter((entry) => entry.review.state === 'merged').length
  return {
    total: reviews.length,
    merged,
    allMerged: reviews.length > 0 && merged === reviews.length
  }
}

/** Short name of a review from its URL: `web !12` on GitLab, `web #12` on GitHub and the rest. */
export function reviewUrlLabel(url: string): string {
  const gitlab = /\/([^/]+)\/-\/merge_requests\/(\d+)/.exec(url)
  if (gitlab) {
    return `${gitlab[1]} !${gitlab[2]}`
  }
  const other = /\/([^/]+)\/pulls?\/(\d+)/.exec(url)
  return other ? `${other[1]} #${other[2]}` : url
}
