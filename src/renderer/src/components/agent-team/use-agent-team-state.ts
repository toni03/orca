import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import type { AgentTeamCommand } from '../../../../shared/agent-team/agent-team-commands'
import type { AgentTeamState } from '../../../../shared/agent-team/agent-team-types'

/** Loads the team state once and follows main-process changes while the Team page is open. */
export function useAgentTeamState(): { state: AgentTeamState | null; loadError: string | null } {
  const state = useAppStoreKey('agentTeam')
  const loadError = useAppStoreKey('agentTeamLoadError')
  const loadAgentTeam = appStoreActions.loadAgentTeam
  const setAgentTeam = appStoreActions.setAgentTeam
  useEffect(() => {
    void loadAgentTeam()
    return window.api.agentTeam.onChanged(setAgentTeam)
  }, [loadAgentTeam, setAgentTeam])
  return { state, loadError }
}

/** Runs a command and reports a refusal as a toast; resolves null when it failed. */
export function useAgentTeamCommand(): (
  command: AgentTeamCommand
) => Promise<AgentTeamState | null> {
  const runAgentTeamCommand = appStoreActions.runAgentTeamCommand
  return useCallback(
    async (command) => {
      try {
        return await runAgentTeamCommand(command)
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
            : String(error)
        )
        return null
      }
    },
    [runAgentTeamCommand]
  )
}
