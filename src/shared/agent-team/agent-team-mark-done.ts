import type { AgentTeamIssue } from './agent-team-types'

const MARK_DONE_REASONS = new Set(['ready', 'escalated'])

/** Throws unless the issue waits after its Check steps, ready or escalated, like Mark done in the board. */
export function requireMarkDone(issue: AgentTeamIssue): void {
  const reason = issue.needsYou?.reason
  if (issue.status !== 'needs-you' || !reason || !MARK_DONE_REASONS.has(reason)) {
    throw new Error(
      `Issue ${issue.id} is ${issue.status}${reason ? ` (${reason})` : ''}; only issues ready or escalated after their Check steps can be marked done.`
    )
  }
}

/** The issue description with the note given when it was marked done. */
export function bodyWithDoneNote(body: string, note: string | undefined): string {
  const text = note?.trim()
  return text ? `${body.trim()}\n\nMarked done:\n${text}` : body
}
