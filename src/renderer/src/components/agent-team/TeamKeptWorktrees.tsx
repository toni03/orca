import { FolderGit2 } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import type { AgentTeamIssue } from '../../../../shared/agent-team/agent-team-types'

/** The worktrees a finished issue left on disk that still exist. */
export function useKeptWorktrees(
  issue: AgentTeamIssue
): NonNullable<AgentTeamIssue['keptWorktrees']> {
  // A joined string keeps the selector stable between renders.
  const present = useAppStore((s) =>
    (issue.keptWorktrees ?? [])
      .filter((entry) => findWorktreeById(s, entry.worktreeId))
      .map((entry) => entry.worktreeId)
      .join('\n')
  )
  return (issue.keptWorktrees ?? []).filter((entry) =>
    present.split('\n').includes(entry.worktreeId)
  )
}

/** The worktrees a finished issue left on disk, and why, until they are removed. */
export function TeamKeptWorktrees({
  issue,
  onOpen
}: {
  issue: AgentTeamIssue
  onOpen: () => void
}): React.JSX.Element | null {
  const kept = useKeptWorktrees(issue)
  if (kept.length === 0) {
    return null
  }
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
      {kept.map((entry) => (
        <div key={entry.worktreeId} className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-muted-foreground">
            {translate(
              'auto.components.agentTeam.TeamKeptWorktrees.kept',
              'Orca kept the worktree: {{reason}}. Open it to save or discard that work, then delete it.',
              { reason: entry.reason }
            )}
          </p>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              activateAndRevealWorktree(entry.worktreeId)
              onOpen()
            }}
          >
            <FolderGit2 />
            {translate(
              'auto.components.agentTeam.TeamIssueHistoryDialog.openWorktree',
              'Open the worktree'
            )}
          </Button>
        </div>
      ))}
    </section>
  )
}
