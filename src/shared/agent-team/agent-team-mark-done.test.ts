import { describe, expect, it } from 'vitest'
import { requireMarkDone } from './agent-team-mark-done'
import { applyAgentTeamUserDecision } from './agent-team-pipeline'
import type { AgentTeam, AgentTeamIssue, AgentTeamNeedsYouReason } from './agent-team-types'

const issue = (reason?: AgentTeamNeedsYouReason): AgentTeamIssue => ({
  id: 'issue-1',
  repoId: 'repo-1',
  teamId: 'team-1',
  title: 'Paginate the list',
  body: 'Add pagination.',
  criteria: [],
  status: reason ? 'needs-you' : 'working',
  ...(reason ? { needsYou: { reason, detail: '', at: 0 } } : {}),
  priority: 1,
  scope: 'shared',
  dependsOn: [],
  stepIndex: 2,
  round: 1,
  assignments: [],
  createdAt: 0,
  updatedAt: 0
})

describe('marking an issue done', () => {
  it('takes issues ready or escalated, and failed ones only with a note', () => {
    expect(() => requireMarkDone(issue('ready'), undefined)).not.toThrow()
    expect(() => requireMarkDone(issue('escalated'), undefined)).not.toThrow()
    expect(() => requireMarkDone(issue('failed'), 'Merged by hand')).not.toThrow()
    expect(() => requireMarkDone(issue('failed'), ' ')).toThrow('pass --text')
    expect(() => requireMarkDone(issue('blocked'), 'note')).toThrow('ready, escalated or failed')
    expect(() => requireMarkDone(issue('question'), 'note')).toThrow('ready, escalated or failed')
    expect(() => requireMarkDone(issue(), 'note')).toThrow('working')
  })

  it('closes the issue and keeps the note in its description', () => {
    const done = applyAgentTeamUserDecision({
      issue: issue('ready'),
      team: { id: 'team-1', name: 'Development', steps: [] } as unknown as AgentTeam,
      roles: [],
      decision: { kind: 'done', note: 'Merged after the OK' },
      now: 5
    })
    expect(done.status).toBe('done')
    expect(done.needsYou).toBeUndefined()
    expect(done.body).toBe('Add pagination.\n\nMarked done:\nMerged after the OK')
  })
})
