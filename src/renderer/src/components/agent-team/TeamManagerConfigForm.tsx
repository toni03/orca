import { useEffect, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  normalizeManagerConfig,
  type AgentTeamManagerConfig
} from '../../../../shared/agent-team/agent-team-manager-config'
import { TeamSkillsInput } from './TeamSkillsInput'

const EMPTY: AgentTeamManagerConfig = { skills: [] }

function sameConfig(a: AgentTeamManagerConfig, b: AgentTeamManagerConfig): boolean {
  return JSON.stringify(normalizeManagerConfig(a)) === JSON.stringify(normalizeManagerConfig(b))
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The user's Manager setup: kept in Orca, applied to every Manager bot and shared as a file. */
export function TeamManagerConfigForm({
  saved
}: {
  saved: AgentTeamManagerConfig | undefined
}): React.JSX.Element {
  const current = saved ?? EMPTY
  const [soul, setSoul] = useState(current.soul ?? '')
  const [skills, setSkills] = useState(current.skills)
  const [memorySeed, setMemorySeed] = useState(current.memorySeed ?? '')
  const [saving, setSaving] = useState(false)
  const savedKey = JSON.stringify(current)
  const load = (config: AgentTeamManagerConfig): void => {
    setSoul(config.soul ?? '')
    setSkills(config.skills)
    setMemorySeed(config.memorySeed ?? '')
  }
  useEffect(() => {
    load(JSON.parse(savedKey) as AgentTeamManagerConfig)
  }, [savedKey])
  const draft: AgentTeamManagerConfig = { soul, skills, memorySeed }
  const dirty = !sameConfig(draft, current)

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      await window.api.agentTeam.setManagerConfig(normalizeManagerConfig(draft))
      toast.success(
        translate(
          'auto.components.agentTeam.TeamManagerConfigForm.saved',
          'Manager setup saved and applied to your Manager bots.'
        )
      )
    } catch (error) {
      toast.error(errorText(error))
    } finally {
      setSaving(false)
    }
  }
  const exportFile = async (): Promise<void> => {
    try {
      await window.api.agentTeam.exportManagerConfig(normalizeManagerConfig(draft))
    } catch (error) {
      toast.error(errorText(error))
    }
  }
  const importFile = async (): Promise<void> => {
    try {
      const imported = await window.api.agentTeam.importManagerConfig()
      if (imported) {
        load(imported)
      }
    } catch (error) {
      toast.error(errorText(error))
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-md border border-border p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-sm font-medium">
            {translate('auto.components.agentTeam.TeamManagerConfigForm.title', 'Manager setup')}
          </span>
          <span className="text-xs text-muted-foreground">
            {translate(
              'auto.components.agentTeam.TeamManagerConfigForm.help',
              'Kept in Orca, not in the bot: every Manager you create starts with it, and saving rewrites the SOUL and skills of the Managers you have. Their memory is never changed. Export it to give colleagues the same setup.'
            )}
          </span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void importFile()}>
            <Upload />
            {translate('auto.components.agentTeam.TeamManagerConfigForm.import', 'Import')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void exportFile()}>
            <Download />
            {translate('auto.components.agentTeam.TeamManagerConfigForm.export', 'Export')}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="agent-team-manager-soul">
          {translate('auto.components.agentTeam.TeamManagerConfigForm.soul', 'SOUL')}
        </Label>
        <span className="text-xs text-muted-foreground">
          {translate(
            'auto.components.agentTeam.TeamManagerConfigForm.soulHint',
            "Who the Manager is and how it works, written to its SOUL.md. Empty keeps each bot's own."
          )}
        </span>
        <Textarea
          id="agent-team-manager-soul"
          rows={8}
          variant="code"
          value={soul}
          onChange={(event) => setSoul(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="agent-team-manager-skills">
          {translate('auto.components.agentTeam.TeamManagerConfigForm.skills', 'Skills')}
        </Label>
        <span className="text-xs text-muted-foreground">
          {translate(
            'auto.components.agentTeam.TeamManagerConfigForm.skillsHint',
            "Named in the Manager's orca-team skill, so plugin skills stay versioned in their plugin. Orca's template skills are copied into the bot."
          )}
        </span>
        <TeamSkillsInput id="agent-team-manager-skills" skills={skills} onChange={setSkills} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="agent-team-manager-memory">
          {translate('auto.components.agentTeam.TeamManagerConfigForm.memory', 'Starting memory')}
        </Label>
        <span className="text-xs text-muted-foreground">
          {translate(
            'auto.components.agentTeam.TeamManagerConfigForm.memoryHint',
            "Added to a new Manager's MEMORY.md, one line per fact. Existing Managers keep theirs."
          )}
        </span>
        <Textarea
          id="agent-team-manager-memory"
          rows={4}
          variant="code"
          value={memorySeed}
          onChange={(event) => setMemorySeed(event.target.value)}
        />
      </div>
      {dirty ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={saving} onClick={() => void save()}>
            {translate('auto.components.agentTeam.TeamManagerConfigForm.save', 'Save')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => load(current)}>
            {translate('auto.components.agentTeam.TeamManagerConfigForm.revert', 'Revert')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
