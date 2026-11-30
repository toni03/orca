import type { AgentTeamSeat } from '../../shared/agent-team/agent-team-types'
import type { AgentLaunchPreferences } from '../../shared/agent-session/lifecycle/operations/agent-session-host-authority'
import { quoteStartupArg } from '../../shared/agent-launch/startup/tui-agent-startup-shell'
import type { TuiAgent } from '../../shared/agent-launch/catalog/tui-agent'

export function seatLaunchPreferences(seat: AgentTeamSeat): AgentLaunchPreferences | undefined {
  return seat.model || seat.effort
    ? {
        ...(seat.model ? { model: seat.model } : {}),
        ...(seat.effort ? { effort: seat.effort } : {})
      }
    : undefined
}

/** Claude edits outside its cwd only for added dirs; other agents get the linked paths in the prompt. */
export function extraDirArgs(
  agent: TuiAgent,
  dirs: readonly string[] | undefined
): string | undefined {
  if (agent !== 'claude' || !dirs?.length) {
    return undefined
  }
  return dirs.map((dir) => `--add-dir ${quoteStartupArg(dir, 'posix')}`).join(' ')
}
