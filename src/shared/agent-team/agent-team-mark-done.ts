import type { AgentTeamIssue } from './agent-team-types'

const MARK_DONE_REASONS = new Set(['ready', 'escalated', 'failed'])

/**
 * Throws unless the issue waits ready or escalated after its Check steps, like Mark done in the
 * board, or failed, when its work was finished outside the team and a note says why.
 */
export function requireMarkDone(issue: AgentTeamIssue, note: string | undefined): void {
  const reason = issue.needsYou?.reason
  if (issue.status !== 'needs-you' || !reason || !MARK_DONE_REASONS.has(reason)) {
    throw new Error(
      `Issue ${issue.id} is ${issue.status}${reason ? ` (${reason})` : ''}; only issues ready, escalated or failed can be marked done.`
    )
  }
  if (reason === 'failed' && !note?.trim()) {
    throw new Error(
      `Issue ${issue.id} failed before passing its steps; pass --text with why it is done anyway.`
    )
  }
}

/** The issue description with the note given when it was marked done. */
export function bodyWithDoneNote(body: string, note: string | undefined): string {
  const text = note?.trim()
  return text ? `${body.trim()}\n\nMarked done:\n${text}` : body
}
