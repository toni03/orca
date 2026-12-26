import { useMemo } from 'react'
import { useInstalledAgentSkillNames } from '@/hooks/skills/discovery/useInstalledAgentSkills'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { BOT_TEMPLATE_SKILLS } from '../../../../shared/bots/create/bot-templates'
import { BOT_TEMPLATE_SKILL_LINES } from '../../../../shared/bots/create/bot-template-view'

export type TeamSkillSuggestion = { name: string; source: string; description: string | null }

const NO_NAMES: readonly string[] = []
const MAX_SUGGESTIONS = 8

/** Installed skills first, then Orca's template skills; an installed skill hides Orca's of the same name. */
export function useTeamSkillSuggestions(
  draft: string,
  chosen: readonly string[],
  enabled: boolean
): TeamSkillSuggestion[] {
  // Plugin skills are only listed for a workspace, so scan from a local project.
  const cwd = useAppStoreKey(
    'repos',
    (repos) =>
      repos.find((repo) => !repo.connectionId && (repo.executionHostId ?? 'local') === 'local')
        ?.path
  )
  const discoveryTarget = useMemo(() => (cwd ? { cwd } : undefined), [cwd])
  const { skills } = useInstalledAgentSkillNames(NO_NAMES, { enabled, discoveryTarget })
  const all = useMemo(() => {
    const byName = new Map<string, TeamSkillSuggestion>()
    for (const skill of skills) {
      // A plugin skill goes by `plugin:skill`; the scanned project's own skills are not the team's.
      const name = skill.pluginName ? `${skill.pluginName}:${skill.name}` : skill.name
      if (skill.installed && skill.sourceKind !== 'repo' && !byName.has(name.toLowerCase())) {
        byName.set(name.toLowerCase(), {
          name,
          source: skill.pluginName ?? skill.sourceLabel,
          description: skill.description
        })
      }
    }
    for (const name of BOT_TEMPLATE_SKILLS) {
      if (!byName.has(name)) {
        byName.set(name, { name, source: 'Orca', description: BOT_TEMPLATE_SKILL_LINES[name] })
      }
    }
    return [...byName.values()]
  }, [skills])
  return useMemo(() => {
    const query = draft.trim().toLowerCase()
    const taken = new Set(chosen.map((name) => name.toLowerCase()))
    return all
      .filter((s) => !taken.has(s.name.toLowerCase()) && s.name.toLowerCase().includes(query))
      .sort((a, b) => rank(a, query) - rank(b, query) || a.name.localeCompare(b.name))
      .slice(0, MAX_SUGGESTIONS)
  }, [all, chosen, draft])
}

function rank(suggestion: TeamSkillSuggestion, query: string): number {
  return suggestion.name.toLowerCase().startsWith(query) ? 0 : 1
}
