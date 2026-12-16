import { useAppStore } from '@/store'
import { isManagerTeamChat } from '../../../../shared/agent-team/agent-team-manager-team-chats'

/** A settled turn in a Manager's Team chat: routine team traffic that raises no unread or alert. */
export function isRoutineTeamChatNews(news: { agentState: string }, sessionId: string): boolean {
  return (
    news.agentState === 'done' && isManagerTeamChat(useAppStore.getState().agentTeam, sessionId)
  )
}
