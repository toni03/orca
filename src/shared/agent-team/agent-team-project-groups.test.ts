import { describe, expect, it } from 'vitest'
import { adoptOrphanProjectGroups, setProjectGroup } from './agent-team-project-groups'
import type { AgentTeamIssue, AgentTeamState } from './agent-team-types'

const issue = (id: string, status: AgentTeamIssue['status']): AgentTeamIssue => ({
  id,
  repoId: 'api',
  teamId: 'team-1',
  title: id,
  body: '',
  criteria: [],
  status,
  priority: 1,
  scope: 'shared',
  dependsOn: [],
  stepIndex: 0,
  round: 1,
  assignments: [],
  createdAt: 0,
  updatedAt: 0
})

const state = {
  issues: [issue('waiting', 'registered'), issue('running', 'working')],
  projects: [{ repoId: 'api', tracker: { provider: 'gitlab', projectKey: 'g/api' } }],
  groups: [{ groupId: 'g1', trackerRepoId: 'api', repoIds: ['api', 'web'] }]
} as unknown as AgentTeamState

describe('team setup of a deleted project group', () => {
  it('moves to the new group over the same repos and keeps issues and tracker', () => {
    const g2 = { groupId: 'g2', trackerRepoId: 'api', repoIds: ['api', 'web'] }
    expect(() => setProjectGroup(state, g2)).toThrow('only one team project group')

    const next = setProjectGroup(adoptOrphanProjectGroups(state, g2, new Set(['g2'])), g2)

    expect(next.groups).toEqual([g2])
    expect(next.issues).toEqual(state.issues)
    expect(next.projects).toEqual(state.projects)
  })

  it('keeps the setup of a group that still exists', () => {
    const g2 = { groupId: 'g2', trackerRepoId: 'api', repoIds: ['api'] }
    expect(adoptOrphanProjectGroups(state, g2, new Set(['g1', 'g2']))).toBe(state)
  })

  it('still refuses a new tracker repo while group issues are in progress', () => {
    const g2 = { groupId: 'g2', trackerRepoId: 'web', repoIds: ['api', 'web'] }
    expect(() => setProjectGroup(adoptOrphanProjectGroups(state, g2, new Set(['g2'])), g2)).toThrow(
      'before changing its tracker repo'
    )
  })
})
