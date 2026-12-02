import { FolderGit2 } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { findWorktreeById } from '@/store/github/refresh/worktree-refresh'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import type { AgentTeamState } from '../../../../shared/agent-team/agent-team-types'
import { issueKey } from './team-labels'

/** Finished issues whose worktree Orca kept on disk; each goes away once its worktree is deleted. */
export function TeamKeptWorktreesBanner({
  state
}: {
  state: AgentTeamState
}): React.JSX.Element | null {
  // A joined string keeps the selector stable between renders.
  const present = useAppStore((s) =>
    state.issues
      .flatMap((issue) => issue.keptWorktrees ?? [])
      .filter((entry) => findWorktreeById(s, entry.worktreeId))
      .map((entry) => entry.worktreeId)
      .join('\n')
  )
  const live = new Set(present.split('\n'))
  const kept = state.issues.flatMap((issue) =>
    (issue.keptWorktrees ?? [])
      .filter((entry) => live.has(entry.worktreeId))
      .map((entry) => ({ issue, ...entry }))
  )
  if (kept.length === 0) {
    return null
  }
  return (
    <div className="flex flex-col gap-2">
      {kept.map(({ issue, worktreeId, reason }) => (
        <div
          key={worktreeId}
          role="status"
          className="flex items-start gap-3 rounded-lg border border-agent-question/45 bg-agent-question/5 px-3 py-2"
        >
          <FolderGit2 className="mt-0.5 size-4 shrink-0 text-agent-question-text" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium">
              {translate(
                'auto.components.agentTeam.TeamKeptWorktreesBanner.title',
                '{{key}} is finished, but Orca kept its worktree',
                { key: issueKey(issue) }
              )}
            </span>
            <span className="text-xs text-muted-foreground">
              {translate(
                'auto.components.agentTeam.TeamKeptWorktrees.kept',
                'Orca kept the worktree: {{reason}}. Open it to save or discard that work, then delete it.',
                { reason }
              )}
            </span>
          </div>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => activateAndRevealWorktree(worktreeId)}
          >
            {translate(
              'auto.components.agentTeam.TeamIssueHistoryDialog.openWorktree',
              'Open the worktree'
            )}
          </Button>
        </div>
      ))}
    </div>
  )
}
