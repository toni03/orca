import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useBots } from '@/lib/bot-catalog'
import { openBotHomeTab } from '@/lib/bot-home-open'
import type { AgentTeamState } from '../../../../shared/agent-team/agent-team-types'

/** In-app notice for what a Manager told the user with `orca team tell`; it is also in its Home Chat. */
export function useManagerNoticeToasts(state: AgentTeamState | null): void {
  const bots = useBots()
  const seen = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!state) {
      return
    }
    const notices = state.managerNotices ?? []
    // The first read only records what was already told; old notices are not news.
    if (seen.current === null) {
      seen.current = new Set(notices.map((notice) => notice.id))
      return
    }
    for (const notice of notices) {
      if (seen.current.has(notice.id)) {
        continue
      }
      seen.current.add(notice.id)
      const bot = bots.find((entry) => entry.id === notice.botId)
      toast(
        bot?.name ??
          translate('auto.components.agentTeam.useManagerNoticeToasts.manager', 'Manager'),
        {
          description: notice.text,
          ...(bot
            ? {
                action: {
                  label: translate(
                    'auto.components.agentTeam.useManagerNoticeToasts.open',
                    'Open chat'
                  ),
                  onClick: () => void openBotHomeTab(bot)
                }
              }
            : {})
        }
      )
    }
  }, [state, bots])
}
