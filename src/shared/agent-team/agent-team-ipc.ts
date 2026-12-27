import type { CheckStatus, PRReviewDecision } from '../github/pull-requests/pull-request-types'
import type {
  HostedReviewProvider,
  HostedReviewState
} from '../source-control/hosted-review/hosted-review-contracts'

export const AGENT_TEAM_CHANNELS = {
  getState: 'agentTeam:getState',
  execute: 'agentTeam:execute',
  readProjectSpec: 'agentTeam:readProjectSpec',
  writeProjectSpec: 'agentTeam:writeProjectSpec',
  createManagerBot: 'agentTeam:createManagerBot',
  setManagerScope: 'agentTeam:setManagerScope',
  setManagerConfig: 'agentTeam:setManagerConfig',
  exportManagerConfig: 'agentTeam:exportManagerConfig',
  importManagerConfig: 'agentTeam:importManagerConfig',
  issueLiveStatus: 'agentTeam:issueLiveStatus',
  listAgentDefinitions: 'agentTeam:listAgentDefinitions',
  changed: 'agentTeam:changed'
} as const

/** An installed agent definition a role can start its seats with. */
export type AgentTeamAgentDefinition = {
  name: string
  description: string | null
  source: string
}

/** The tracker issue and the branch's pull request as their services report them now. */
export type AgentTeamIssueLiveStatus = {
  tracker: { state: string; open: boolean; labels: string[] } | null
  review: {
    provider: HostedReviewProvider
    number: number
    url: string
    state: HostedReviewState
    checks: CheckStatus
    reviewDecision?: PRReviewDecision
    /** The host reports conflicts with the base branch. */
    conflicting?: boolean
  } | null
  /** Reviews of a grouped issue's other repos, one per linked worktree that has one. */
  linkedReviews?: {
    repoId: string
    review: NonNullable<AgentTeamIssueLiveStatus['review']>
  }[]
}
