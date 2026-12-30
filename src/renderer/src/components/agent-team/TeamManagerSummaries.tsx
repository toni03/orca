import { useState } from 'react'
import { ChevronDown, ChevronRight, ClipboardList } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  activeManagerBots,
  type AgentTeamManagerCoverage
} from '../../../../shared/agent-team/agent-team-manager-bots'
import type { AgentTeamState } from '../../../../shared/agent-team/agent-team-types'
import type { ManagerEntry } from './TeamManagerButton'

/** Which teams or projects a Manager runs, so several summaries never read as one. */
function coverageLabel(
  state: AgentTeamState,
  covers: AgentTeamManagerCoverage,
  repoName: (repoId: string) => string
): string {
  if (covers.kind === 'all') {
    return translate('auto.components.agentTeam.TeamManagerSummaries.allTeams', 'All teams')
  }
  if (covers.kind === 'teams') {
    return covers.teamIds
      .map((id) => state.teams.find((team) => team.id === id)?.name ?? id)
      .join(', ')
  }
  const names = covers.repoIds.map(repoName)
  return covers.others
    ? translate(
        'auto.components.agentTeam.TeamManagerSummaries.otherProjects',
        'Projects without their own Manager'
      ) + (names.length > 0 ? `: ${names.join(', ')}` : '')
    : names.join(', ')
}

function SummaryCard({
  name,
  teams,
  text,
  at
}: {
  name: string
  teams: string
  text: string
  at: number
}): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <section className="rounded-lg border border-border bg-muted/30 px-3 py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 text-left text-sm"
      >
        <Chevron className="size-3.5 shrink-0 text-muted-foreground" />
        <ClipboardList className="size-4 shrink-0 text-muted-foreground" />
        <span className="font-medium">{name}</span>
        <span className="truncate text-xs text-muted-foreground">{teams}</span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {translate('auto.components.agentTeam.TeamManagerSummaries.updated', 'Updated {{time}}', {
            time: new Date(at).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })
          })}
        </span>
      </button>
      {open ? (
        <p className="mt-2 whitespace-pre-wrap pl-[3.25rem] text-sm text-foreground/90">{text}</p>
      ) : null}
    </section>
  )
}

/** The summary each Manager keeps with `orca team summary set`, one card per Manager. */
export function TeamManagerSummaries({
  state,
  managers
}: {
  state: AgentTeamState
  managers: readonly ManagerEntry[]
}): React.JSX.Element | null {
  const repos = useAppStoreKey('repos')
  const repoName = (repoId: string): string =>
    repos.find((repo) => repo.id === repoId)?.displayName ?? repoId
  const cards = activeManagerBots(state).flatMap(({ botId, covers }) => {
    const summary = state.managerSummaries?.[botId]
    const entry = managers.find((candidate) => candidate.bot.id === botId)
    return summary && entry
      ? [{ botId, name: entry.bot.name, teams: coverageLabel(state, covers, repoName), ...summary }]
      : []
  })
  if (cards.length === 0) {
    return null
  }
  return (
    <div className="mx-5 mt-3 flex flex-col gap-2">
      {cards.map(({ botId, ...card }) => (
        <SummaryCard key={botId} {...card} />
      ))}
    </div>
  )
}
