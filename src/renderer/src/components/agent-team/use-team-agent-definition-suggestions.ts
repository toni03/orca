import { useEffect, useMemo, useState } from 'react'
import type { AgentTeamAgentDefinition } from '../../../../shared/agent-team/agent-team-ipc'
import type { TeamSkillSuggestion } from './use-team-skill-suggestions'

const MAX_SUGGESTIONS = 8

/** Installed Claude Code agent definitions matching what was typed, read once the field is used. */
export function useTeamAgentDefinitionSuggestions(
  draft: string,
  chosen: readonly string[],
  enabled: boolean
): TeamSkillSuggestion[] {
  const [definitions, setDefinitions] = useState<AgentTeamAgentDefinition[] | null>(null)
  useEffect(() => {
    if (!enabled || definitions) {
      return
    }
    let cancelled = false
    void window.api.agentTeam
      .listAgentDefinitions()
      .catch(() => [])
      .then((found) => {
        if (!cancelled) {
          setDefinitions(found)
        }
      })
    return () => {
      cancelled = true
    }
  }, [enabled, definitions])
  return useMemo(() => {
    const query = draft.trim().toLowerCase()
    return (definitions ?? [])
      .filter((d) => !chosen.includes(d.name) && d.name.toLowerCase().includes(query))
      .slice(0, MAX_SUGGESTIONS)
      .map((d) => ({ name: d.name, source: d.source, description: d.description }))
  }, [definitions, chosen, draft])
}
