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
  it('takes only issues ready or escalated after their Check steps', () => {
    expect(() => requireMarkDone(issue('ready'))).not.toThrow()
    expect(() => requireMarkDone(issue('escalated'))).not.toThrow()
    expect(() => requireMarkDone(issue('blocked'))).toThrow('ready or escalated')
    expect(() => requireMarkDone(issue('question'))).toThrow('ready or escalated')
    expect(() => requireMarkDone(issue())).toThrow('working')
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
