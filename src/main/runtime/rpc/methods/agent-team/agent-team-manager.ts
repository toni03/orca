import { defineMethod } from '../../core'
import {
  AgentTeamContextParams,
  AgentTeamManagerUpdateParams
} from '../../../../../shared/rpc-contract/agent-team-params'
import type { AgentTeamManagerConfig } from '../../../../../shared/agent-team/agent-team-manager-config'
import { requireAgentTeamService } from '../../../../agent-team/agent-team-service-registry'

/** The setup as the CLI shows it: instructions is the SOUL written to every Manager bot. */
function managerView(config: AgentTeamManagerConfig | undefined) {
  return {
    instructions: config?.soul ?? '',
    skills: config?.skills ?? [],
    memorySeed: config?.memorySeed ?? ''
  }
}

export const AGENT_TEAM_MANAGER_METHODS = [
  defineMethod({
    name: 'team.managerShow',
    permission: 'workspace',
    share: 'not-shared',
    params: AgentTeamContextParams,
    handler: () => ({ manager: managerView(requireAgentTeamService().getState().managerConfig) })
  }),
  defineMethod({
    name: 'team.managerUpdate',
    permission: 'workspace',
    share: 'not-shared',
    params: AgentTeamManagerUpdateParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const current = service.getState().managerConfig
      const state = service.setManagerConfig({
        soul: params.instructions ?? current?.soul,
        skills: params.skills ?? current?.skills ?? [],
        memorySeed: params.memorySeed ?? current?.memorySeed
      })
      return { manager: managerView(state.managerConfig) }
    }
  })
]
