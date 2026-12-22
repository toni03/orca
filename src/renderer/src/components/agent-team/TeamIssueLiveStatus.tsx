import { useEffect, useState } from 'react'
import { GitBranch } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/class-names'
import type { AgentTeamIssueLiveStatus } from '../../../../shared/agent-team/agent-team-ipc'
import type { AgentTeamIssue } from '../../../../shared/agent-team/agent-team-types'
import {
  issueRepoReviews,
  summarizeReviews,
  type AgentTeamRepoReview,
  type AgentTeamReview
} from '../../../../shared/agent-team/agent-team-review-summary'
import { isMergeRequestUrl } from './team-labels'

/** Reads the tracker and code host again whenever the issue moves. */
function useIssueLiveStatus(issue: AgentTeamIssue): AgentTeamIssueLiveStatus | null {
  const [status, setStatus] = useState<AgentTeamIssueLiveStatus | null>(null)
  const { id, updatedAt } = issue
  useEffect(() => {
    let cancelled = false
    void window.api.agentTeam
      .issueLiveStatus(id)
      .then((next) => {
        if (!cancelled) {
          setStatus(next)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [id, updatedAt])
  return status
}

function reviewStateLabel(review: AgentTeamReview): string {
  if (review.conflicting && review.state !== 'merged' && review.state !== 'closed') {
    return translate('auto.components.agentTeam.TeamIssueSheet.reviewConflicting', 'Conflicts')
  }
  switch (review.state) {
    case 'open':
      return translate('auto.components.agentTeam.TeamIssueSheet.reviewOpen', 'Open')
    case 'draft':
      return translate('auto.components.agentTeam.TeamIssueSheet.reviewDraft', 'Draft')
    case 'merged':
      return translate('auto.components.agentTeam.TeamIssueSheet.reviewMerged', 'Merged')
    case 'closed':
      return translate('auto.components.agentTeam.TeamIssueSheet.reviewClosed', 'Closed')
  }
}

function checksLabel(checks: AgentTeamReview['checks']): string {
  switch (checks) {
    case 'success':
      return translate('auto.components.agentTeam.TeamIssueSheet.checksPassed', 'checks passed')
    case 'failure':
      return translate('auto.components.agentTeam.TeamIssueSheet.checksFailed', 'checks failed')
    case 'pending':
      return translate('auto.components.agentTeam.TeamIssueSheet.checksRunning', 'checks running')
    default:
      return ''
  }
}

function TeamReviewLink({
  review,
  repoName
}: {
  review: AgentTeamReview
  repoName?: string
}): React.JSX.Element {
  const checks = checksLabel(review.checks)
  return (
    <a
      href={review.url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <GitBranch className="size-3" />
      {repoName ? <span>{repoName}</span> : null}
      {isMergeRequestUrl(review.url)
        ? translate(
            'auto.components.agentTeam.TeamIssueSheet.mergeRequestState',
            'MR !{{number}}',
            {
              number: review.number
            }
          )
        : translate('auto.components.agentTeam.TeamIssueSheet.pullRequestState', 'PR #{{number}}', {
            number: review.number
          })}
      <span className={review.conflicting ? 'text-destructive' : 'text-foreground'}>
        {reviewStateLabel(review)}
      </span>
      {checks ? <span>· {checks}</span> : null}
    </a>
  )
}

/** Tracker state and labels, and the branch's pull request state, as their services report them. */
export function TeamIssueLiveStatus({
  issue
}: {
  issue: AgentTeamIssue
}): React.JSX.Element | null {
  const status = useIssueLiveStatus(issue)
  const repos = useAppStoreKey('repos')
  if (!status || (!status.tracker && !status.review && !status.linkedReviews)) {
    return null
  }
  const { tracker, review } = status
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {tracker ? (
        <Badge variant={tracker.open ? 'outline' : 'secondary'}>
          {tracker.open
            ? translate(
                'auto.components.agentTeam.TeamIssueSheet.trackerOpen',
                'Open · {{state}}',
                {
                  state: tracker.state
                }
              )
            : translate(
                'auto.components.agentTeam.TeamIssueSheet.trackerClosed',
                'Closed · {{state}}',
                { state: tracker.state }
              )}
        </Badge>
      ) : null}
      {tracker?.labels.map((label) => (
        <Badge key={label} variant="secondary" className="font-normal">
          {label}
        </Badge>
      ))}
      {status.linkedReviews ? (
        <ReviewsMergedBadge reviews={issueRepoReviews(issue.repoId, status)} />
      ) : null}
      {review ? (
        <TeamReviewLink
          review={review}
          repoName={status.linkedReviews ? repoName(repos, issue.repoId) : undefined}
        />
      ) : null}
      {status.linkedReviews?.map((entry) => (
        <TeamReviewLink
          key={entry.repoId}
          review={entry.review}
          repoName={repoName(repos, entry.repoId)}
        />
      ))}
    </div>
  )
}

function repoName(repos: readonly { id: string; displayName: string }[], repoId: string): string {
  return repos.find((repo) => repo.id === repoId)?.displayName ?? repoId
}

/** "1/2 merged": a grouped issue is not merged until every repo's review is. */
function ReviewsMergedBadge({
  reviews,
  className
}: {
  reviews: readonly AgentTeamRepoReview[]
  className?: string
}): React.JSX.Element | null {
  const summary = summarizeReviews(reviews)
  if (summary.total < 2) {
    return null
  }
  return (
    <Badge variant={summary.allMerged ? 'secondary' : 'outline'} className={className}>
      {translate(
        'auto.components.agentTeam.TeamIssueSheet.reviewsMerged',
        '{{merged}}/{{total}} merged',
        {
          merged: summary.merged,
          total: summary.total
        }
      )}
    </Badge>
  )
}

/** One link per repo review of a grouped issue, with its state, for the board card. */
export function TeamIssueCardReviews({
  issue
}: {
  issue: AgentTeamIssue
}): React.JSX.Element | null {
  const status = useIssueLiveStatus(issue)
  const repos = useAppStoreKey('repos')
  const reviews = issueRepoReviews(issue.repoId, status)
  if (reviews.length === 0) {
    return null
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
      <ReviewsMergedBadge reviews={reviews} className="h-4 px-1 text-[10px]" />
      {reviews.map(({ repoId, review }) => {
        const name = repoName(repos, repoId)
        const state = reviewStateLabel(review)
        return (
          <a
            key={repoId}
            href={review.url}
            target="_blank"
            rel="noreferrer"
            title={translate(
              'auto.components.agentTeam.TeamIssueCard.openRepoReview',
              'Open the review of {{repo}}',
              {
                repo: name
              }
            )}
            onClick={(event) => event.stopPropagation()}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded border border-border px-1 hover:bg-accent hover:text-foreground"
          >
            <span className="min-w-0 truncate">{name}</span>
            <span
              className={cn(
                'shrink-0',
                review.conflicting ? 'text-destructive' : 'text-foreground'
              )}
            >
              {state}
            </span>
          </a>
        )
      })}
    </div>
  )
}
