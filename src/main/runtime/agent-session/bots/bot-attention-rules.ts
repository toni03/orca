import type { BotSessionHooks } from '../../../bots/turns/bot-turn-ended'
import { isOwnerWorkSession } from '../../../bots/team-share/work-person'
import { sessionRepliesInSlack } from '../../../external-conversations/external-conversation-links'
import { physicalWorkspaceOf } from '#shared/workspace/identity/person-workspace-key'
import { isStructuredAttentionMuted } from '../lifecycle/structured-agent-session-mobile-attention'
import type { RuntimeBots, RuntimeBotsDeps } from '../runtime-bots-contract'
import type { BotWorkspaces } from './bot-workspaces'
import { isManagerTeamChat } from '#shared/agent-team/agent-team-manager-team-chats'
import { currentAgentTeamService } from '../../../agent-team/agent-team-service-registry'

/** Decides when a chat asks for its owner's attention on a phone. */
export function botAttentionRules(
  { host, catalog, events }: RuntimeBotsDeps,
  workspaces: BotWorkspaces,
  botSessions: () => BotSessionHooks
): ReturnType<RuntimeBots['botAttentionDeliveryDeps']> {
  return {
    isMuted: (scope, news, sessionId) =>
      isStructuredAttentionMuted(
        {
          isWorkspaceMuted: (id) => catalog.isWorkspaceNotificationMuted(id),
          bots: () => workspaces.homes.byHomeList(scope.workspaceId)
        },
        scope,
        news
      ) ||
      (news.agentState === 'done' &&
        isManagerTeamChat(currentAgentTeamService()?.getState(), sessionId)),
    readBotWorkspacePlace: (scope) => workspaces.placeOf(scope.workspaceId, scope.executionHostId),
    readBotGroupRoom: (sessionId) => botSessions().groupRoomOf(sessionId),
    isBotHome: (workspaceId) => workspaces.homes.byHome(physicalWorkspaceOf(workspaceId)) !== null,
    isOwnerSession: (sessionId) => isOwnerWorkSession(host.service, sessionId),
    repliesInSlack: (id) => !!host.store && sessionRepliesInSlack(host.store, id),
    reconcileQuestion: (scope, sessionId, questionId) =>
      events.mobileNotifications.reconcileStructuredQuestionAttention(scope, sessionId, questionId)
  }
}
