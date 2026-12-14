// `orca team tell` and `orca team summary`: what a Manager leaves for its owner outside a turn.
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { readTextFlag } from './team-config'

type SummaryView = { manager: string; summary: { text: string; at: number | null } }

/** --manager, plus the calling chat so a Manager's own chat needs no name. */
function managerTarget(flags: Map<string, string | boolean>): {
  manager?: string
  callerSessionId?: string
} {
  const manager = getOptionalStringFlag(flags, 'manager')
  const callerSessionId = readInjectedAgentSessionId()
  return {
    ...(manager ? { manager } : {}),
    ...(callerSessionId ? { callerSessionId } : {})
  }
}

function formatSummary({ manager, summary }: SummaryView): string {
  if (!summary.text) {
    return `${manager} has no summary on the Team page.`
  }
  const at = summary.at ? new Date(summary.at).toLocaleString() : ''
  return `${manager} summary (updated ${at}):\n${summary.text}`
}

export const TEAM_MANAGER_NOTES_HANDLERS: Record<string, CommandHandler> = {
  'team tell': async ({ flags, client, cwd, json }) => {
    const text = await readTextFlag(flags, 'text', cwd)
    if (!text?.trim()) {
      throw new Error('Pass --text or --text-file with what the user must know or decide.')
    }
    const response = await client.call<{ manager: string }>('team.tell', {
      ...managerTarget(flags),
      text
    })
    printResult(response, json, (result) => `Told the user in ${result.manager}'s Home Chat.`)
  },
  'team summary show': async ({ flags, client, json }) => {
    const response = await client.call<SummaryView>('team.summaryShow', managerTarget(flags))
    printResult(response, json, formatSummary)
  },
  'team summary set': async ({ flags, client, cwd, json }) => {
    const text = flags.get('clear') === true ? '' : await readTextFlag(flags, 'text', cwd)
    if (text === undefined) {
      throw new Error('Pass --text, --text-file or --clear.')
    }
    const response = await client.call<SummaryView>('team.summarySet', {
      ...managerTarget(flags),
      text
    })
    printResult(response, json, formatSummary)
  }
}
