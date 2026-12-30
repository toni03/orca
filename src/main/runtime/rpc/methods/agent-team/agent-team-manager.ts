import { defineMethod } from '../../core'
import {
  AgentTeamContextParams,
  AgentTeamManagerTargetParams,
  AgentTeamManagerUpdateParams,
  AgentTeamSummarySetParams,
  AgentTeamTellParams
} from '../../../../../shared/rpc-contract/agent-team-params'
import { botOfSession } from '../../../../bots/chats/bot-session-tabs'
import type { AgentTeamManagerConfig } from '../../../../../shared/agent-team/agent-team-manager-config'
import { requireAgentTeamService } from '../../../../agent-team/agent-team-service-registry'
import type { RpcContext } from '../../core'

/** The Manager a call means; a session id names a chat only on its own host. */
function targetManager(
  params: { manager?: string; callerSessionId?: string },
  context: Pick<RpcContext, 'runtime' | 'pairedDeviceId'>
) {
  const caller = context.pairedDeviceId === undefined ? params.callerSessionId : undefined
  const callerBot = caller ? botOfSession(context.runtime.parts.bots.records, caller) : null
  return requireAgentTeamService().managerBot({
    ...(params.manager ? { manager: params.manager } : {}),
    ...(callerBot ? { callerBotId: callerBot.id } : {})
  })
}

function summaryView(botId: string) {
  const summary = requireAgentTeamService().getState().managerSummaries?.[botId]
  return { text: summary?.text ?? '', at: summary?.at ?? null }
}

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
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamContextParams,
    handler: () => ({ manager: managerView(requireAgentTeamService().getState().managerConfig) })
  }),
  defineMethod({
    name: 'team.managerUpdate',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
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
  }),
  defineMethod({
    name: 'team.tell',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamTellParams,
    handler: async (params, context) => {
      const bot = targetManager(params, context)
      await requireAgentTeamService().tellOwner(bot, params.text)
      return { manager: bot.name }
    }
  }),
  defineMethod({
    name: 'team.summaryShow',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamManagerTargetParams,
    handler: (params, context) => {
      const bot = targetManager(params, context)
      return { manager: bot.name, summary: summaryView(bot.id) }
    }
  }),
  defineMethod({
    name: 'team.summarySet',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamSummarySetParams,
    handler: (params, context) => {
      const bot = targetManager(params, context)
      requireAgentTeamService().setManagerSummary(bot.id, params.text)
      return { manager: bot.name, summary: summaryView(bot.id) }
    }
  })
]
