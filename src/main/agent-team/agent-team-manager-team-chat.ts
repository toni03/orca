// A Manager's Team chat: a tabless chat of its bot that takes team updates and worker mail, so the
// Home Chat keeps only the owner's conversation.
import type { Bot } from '../../shared/bot-types'
import { OWNER_ACTS_FOR } from '../../shared/bots/access/bot-acts-for'
import { MANAGER_TEAM_CHAT_TITLE } from '../../shared/agent-team/agent-team-manager-team-chats'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { botChatTakingMail } from '../runtime/rpc/methods/bots/chats/chat-reach'
import { runtimeBotChats, startBotSession } from '../bots/chats/bot-chat-session'
import type { AgentTeamStore } from './agent-team-store'

type TeamChatStore = Pick<AgentTeamStore, 'get' | 'update'>

const opening = new Map<string, Promise<string>>()

async function openTeamChat(
  runtime: OrcaRuntimeService,
  store: TeamChatStore,
  bot: Bot
): Promise<string> {
  const saved = store.get().managerTeamChats?.[bot.id]
  const live = saved ? await botChatTakingMail(runtime, bot, saved) : null
  if (live) {
    return live.sessionId
  }
  const sessionId = await startBotSession(runtime, bot, {
    background: true,
    actsFor: { actsFor: [...OWNER_ACTS_FOR] },
    userConversationName: MANAGER_TEAM_CHAT_TITLE
  })
  store.update((current) => ({
    ...current,
    managerTeamChats: { ...current.managerTeamChats, [bot.id]: sessionId }
  }))
  return sessionId
}

/** The Manager's Team chat session, started again when it was closed. */
export function managerTeamChat(
  runtime: OrcaRuntimeService,
  store: TeamChatStore,
  bot: Bot
): Promise<string> {
  const pending = opening.get(bot.id)
  if (pending) {
    return pending
  }
  const started = openTeamChat(runtime, store, bot).finally(() => opening.delete(bot.id))
  opening.set(bot.id, started)
  return started
}

/** Sends `text` to the Manager's Team chat as a message from Orca; it wakes the bot if it is idle. */
export async function messageManagerTeamChat(
  runtime: OrcaRuntimeService,
  store: TeamChatStore,
  botId: string,
  text: string
): Promise<void> {
  const bot = runtime.parts.bots.records.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new Error('The Manager bot no longer exists.')
  }
  const sessionId = await managerTeamChat(runtime, store, bot)
  await runtimeBotChats(runtime).sendToSession(botId, sessionId, text)
}
