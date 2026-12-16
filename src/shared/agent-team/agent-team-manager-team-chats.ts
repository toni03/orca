import type { AgentTeamState } from './agent-team-types'

export const MANAGER_TEAM_CHAT_TITLE = 'Team updates'

/** A settled turn in a Manager's Team chat is routine: it raises no notification or unread. */
export function isManagerTeamChat(
  state: Pick<AgentTeamState, 'managerTeamChats'> | null | undefined,
  sessionId: string
): boolean {
  return Object.values(state?.managerTeamChats ?? {}).includes(sessionId)
}
