import { useEffect } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { getAgentCatalog } from '@/lib/agent-catalog/agent-catalog'
import { isTuiAgentEnabled } from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { sortByLabel } from '../../../../shared/agent-team/agent-team-name-order'

/** Agent CLIs installed on this computer and switched on in Settings › Agents. */
export function useEnabledAgents(): {
  agents: ReturnType<typeof getAgentCatalog>
  preferred: TuiAgent | null
  detecting: boolean
} {
  const settings = useAppStoreKey('settings')
  const detectedIds = useAppStoreKey('detectedAgentIds')
  const ensureDetectedAgents = appStoreActions.ensureDetectedAgents
  useEffect(() => {
    void ensureDetectedAgents().catch(() => undefined)
  }, [ensureDetectedAgents])

  const agents = sortByLabel(getAgentCatalog(), (entry) => entry.label).filter(
    (entry) =>
      detectedIds?.includes(entry.id) === true &&
      isTuiAgentEnabled(entry.id, settings?.disabledTuiAgents)
  )
  const fallback = settings?.defaultTuiAgent
  const preferred =
    agents.find((entry) => entry.id === fallback)?.id ??
    agents.find((entry) => entry.id === 'claude')?.id ??
    agents[0]?.id ??
    null
  return { agents, preferred, detecting: detectedIds === null }
}
