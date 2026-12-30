// What a Manager leaves for its owner outside a turn: a notice in its Home Chat (`orca team tell`)
// and the summary the Team page shows (`orca team summary`).
import { randomUUID } from 'node:crypto'
import type { Bot } from '../../shared/bot-types'
import { activeManagerBots } from '../../shared/agent-team/agent-team-manager-bots'
import type { AgentTeamState } from '../../shared/agent-team/agent-team-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { writeStructuredAgentSessionOrcaNote } from '../native-chat/agent-session-wire/structured-agent-session-orca-note'
import { requireStructuredHost, runtimeBotChats } from '../bots/chats/bot-chat-session'
import type { AgentTeamStore } from './agent-team-store'

const MAX_NOTICES = 20

type NotesStore = Pick<AgentTeamStore, 'get' | 'update'>

/** The Manager `manager` names (bot id or name), else the calling chat's bot, else the only one. */
export function resolveManagerBot(
  state: AgentTeamState,
  bots: readonly Bot[],
  target: { manager?: string; callerBotId?: string }
): Bot {
  const managers = activeManagerBots(state).flatMap(({ botId }) => {
    const bot = bots.find((entry) => entry.id === botId)
    return bot ? [bot] : []
  })
  const names = managers.map((bot) => bot.name).join(', ')
  if (target.manager) {
    const wanted = target.manager.toLowerCase()
    const named = managers.find(
      (bot) => bot.id === target.manager || bot.name.toLowerCase() === wanted
    )
    if (!named) {
      throw new Error(`No Manager is called ${target.manager}. Managers: ${names || 'none'}.`)
    }
    return named
  }
  const caller = managers.find((bot) => bot.id === target.callerBotId)
  if (caller) {
    return caller
  }
  if (managers.length === 1) {
    return managers[0]
  }
  throw new Error(
    managers.length === 0
      ? 'No Manager bot is set up; create one in Settings › Team.'
      : `There are ${managers.length} Managers (${names}); name one with --manager.`
  )
}

/** Saves the Manager's summary for the Team page; an empty text clears it. */
export function setManagerSummary(
  store: NotesStore,
  botId: string,
  text: string,
  now = Date.now()
): AgentTeamState {
  return store.update((current) => {
    const { [botId]: _previous, ...others } = current.managerSummaries ?? {}
    const summary = text.trim()
    return {
      ...current,
      managerSummaries: summary ? { ...others, [botId]: { text: summary, at: now } } : others
    }
  })
}

/** A notice in the Manager's Home Chat without a turn, sent to paired phones and kept for the
 *  in-app toast; the bot reads it with the owner's next message. */
export async function tellManagerOwner(
  runtime: OrcaRuntimeService,
  store: NotesStore,
  bot: Bot,
  text: string,
  now = Date.now()
): Promise<void> {
  const id = randomUUID()
  const home = await runtimeBotChats(runtime).ensure(bot.id, 'owner')
  await writeStructuredAgentSessionOrcaNote(
    await requireStructuredHost(runtime),
    home,
    `agent-team-tell:${id}`,
    { kind: 'status', tone: 'notice', text }
  )
  store.update((current) => ({
    ...current,
    managerNotices: [...(current.managerNotices ?? []), { id, botId: bot.id, text, at: now }].slice(
      -MAX_NOTICES
    )
  }))
  runtime.parts.events.mobileNotifications.dispatch({
    type: 'notification',
    emittedAt: now,
    // Phones only know agent alerts; 'blocked' makes it count as needing the user.
    source: 'agent-task-complete',
    agentState: 'blocked',
    title: bot.name,
    body: text,
    attentionKey: `agent-team-tell:${id}`,
    notificationId: `agent-team-tell:${id}`
  })
}
