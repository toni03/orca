import { describe, expect, it } from 'vitest'
import { createInitialAgentTeamState } from '../../shared/agent-team/agent-team-builtin-templates'
import type { AgentTeam, AgentTeamState } from '../../shared/agent-team/agent-team-types'
import type { Repo } from '../../shared/repository/repo-types'
import { resolveIssueTarget } from './agent-team-issue-target'

const repo = (id: string, displayName: string, remote?: string): Repo =>
  ({
    id,
    displayName,
    path: `/code/${displayName}`,
    ...(remote ? { gitRemoteIdentity: { canonicalKey: remote } } : {})
  }) as unknown as Repo

const repos = [
  repo('repo-plugins', 'agent-plugins', 'gitlab.example.com/tools/agent-plugins'),
  repo('repo-docs', 'docs-site', 'gitlab.example.com/tools/docs-site'),
  repo('repo-local', 'scratch')
]

const state: AgentTeamState = {
  ...createInitialAgentTeamState(0),
  teams: [{ id: 'team-docs', name: 'Documentation', steps: [] } as unknown as AgentTeam],
  projects: [
    {
      repoId: 'repo-plugins',
      specStorage: 'repository',
      tracker: { provider: 'gitlab', projectKey: 'tools/agent-plugins' }
    }
  ]
}

describe('orca team issue add target', () => {
  it('finds the project and team by name or id and keeps the chosen tracker', () => {
    const expected = {
      repoId: 'repo-plugins',
      teamId: 'team-docs',
      tracker: { provider: 'gitlab', key: '#1' }
    }
    expect(
      resolveIssueTarget(state, repos, {
        repo: 'Agent-Plugins',
        team: 'documentation',
        trackerKey: '#1'
      })
    ).toEqual(expected)
    expect(
      resolveIssueTarget(state, repos, {
        repo: 'repo-plugins',
        team: 'team-docs',
        trackerKey: '#1'
      })
    ).toEqual(expected)
  })

  it("records a key against the repo's own code host when no tracker was chosen", () => {
    expect(
      resolveIssueTarget(state, repos, {
        repo: 'docs-site',
        team: 'Documentation',
        trackerKey: '#7'
      })
    ).toEqual({
      repoId: 'repo-docs',
      teamId: 'team-docs',
      tracker: { provider: 'gitlab', key: '#7' }
    })
  })

  it('refuses a key for a project without a tracker, and unknown projects or teams', () => {
    expect(() =>
      resolveIssueTarget(state, repos, { repo: 'scratch', team: 'Documentation', trackerKey: '#1' })
    ).toThrow('Link a tracker')
    expect(() =>
      resolveIssueTarget(state, repos, { repo: 'missing', team: 'Documentation' })
    ).toThrow('No project missing')
    expect(() => resolveIssueTarget(state, repos, { repo: 'scratch', team: 'Design' })).toThrow(
      'No team Design'
    )
  })
})
