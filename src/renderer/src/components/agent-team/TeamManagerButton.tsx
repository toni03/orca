import { Bot as BotIcon, MessagesSquare } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { useBots } from '@/lib/bot-catalog'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { Bot } from '../../../../shared/bot-types'
import { activeManagerBots } from '../../../../shared/agent-team/agent-team-manager-bots'
import type { AgentTeamState } from '../../../../shared/agent-team/agent-team-types'

export type ManagerEntry = { bot: Bot; label: string }

/** The Manager bots in use, labelled by the team or project they run alone. */
export function useManagerEntries(state: AgentTeamState | null): ManagerEntry[] {
  const bots = useBots()
  const repos = useAppStoreKey('repos')
  if (!state) {
    return []
  }
  return activeManagerBots(state).flatMap(({ botId, covers }) => {
    const bot = bots.find((entry) => entry.id === botId)
    if (!bot) {
      return []
    }
    if (covers.kind === 'teams') {
      const team = state.teams.find((entry) => entry.id === covers.teamIds[0])
      return [{ bot, label: team?.name ?? bot.name }]
    }
    if (covers.kind === 'projects') {
      const label = covers.others
        ? translate('auto.components.agentTeam.TeamManagerButton.otherProjects', 'Other projects')
        : (repos.find((repo) => repo.id === covers.repoIds[0])?.displayName ?? bot.name)
      return [{ bot, label }]
    }
    return [{ bot, label: bot.name }]
  })
}

/** Shows or hides the Manager chat; sends to Settings › Team when no Manager was set up yet. */
export function TeamManagerButton({
  hasManager,
  open,
  onToggle,
  onOpenSettings
}: {
  hasManager: boolean
  open: boolean
  onToggle: () => void
  onOpenSettings: () => void
}): React.JSX.Element {
  if (!hasManager) {
    return (
      <Button size="sm" variant="outline" onClick={onOpenSettings}>
        <BotIcon />
        {translate('auto.components.agentTeam.TeamManagerButton.setUp', 'Set up the Manager')}
      </Button>
    )
  }
  return (
    <Button
      size="sm"
      variant={open ? 'secondary' : 'default'}
      aria-pressed={open}
      onClick={onToggle}
    >
      <MessagesSquare />
      {translate('auto.components.agentTeam.TeamPage.manager', 'Manager')}
    </Button>
  )
}
