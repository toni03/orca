import { ExternalLink, FolderGit2, GitPullRequest } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import type { AgentTeamIssue } from '../../../../shared/agent-team/agent-team-types'
import { reviewUrlLabel } from '../../../../shared/agent-team/agent-team-review-summary'
import { issueKey, openReviewLabel } from './team-labels'
import { TeamIconButton, TeamIconLink } from './TeamIconButton'

const linkClass =
  'inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground'

/** The issue in its tracker, its merge request and its worktree, each one click away. */
export function TeamIssueLinks({
  issue,
  onOpenWorktree
}: {
  issue: AgentTeamIssue
  /** Runs after the worktree opens, for example to close the surface the links sit on. */
  onOpenWorktree?: () => void
}): React.JSX.Element {
  const reviews = issue.mergeRequests ?? (issue.mergeRequest ? [issue.mergeRequest] : [])
  const worktreeId =
    issue.status !== 'done' && issue.status !== 'discarded' ? issue.worktreeId : undefined
  return (
    <>
      {issue.tracker?.url ? (
        <TeamIconLink
          href={issue.tracker.url}
          className={linkClass}
          label={translate(
            'auto.components.agentTeam.TeamIssueCard.openTracker',
            'Open {{key}} in the tracker',
            { key: issueKey(issue) }
          )}
        >
          <ExternalLink className="size-3.5" />
        </TeamIconLink>
      ) : null}
      {reviews.map(({ url }) => (
        <TeamIconLink
          key={url}
          href={url}
          className={linkClass}
          label={reviews.length > 1 ? reviewUrlLabel(url) : openReviewLabel(url)}
        >
          <GitPullRequest className="size-3.5" />
        </TeamIconLink>
      ))}
      {worktreeId ? (
        <TeamIconButton
          size="icon-sm"
          label={translate(
            'auto.components.agentTeam.TeamIssueHistoryDialog.openWorktree',
            'Open the worktree'
          )}
          onClick={() => {
            activateAndRevealWorktree(worktreeId)
            onOpenWorktree?.()
          }}
        >
          <FolderGit2 />
        </TeamIconButton>
      ) : null}
    </>
  )
}
