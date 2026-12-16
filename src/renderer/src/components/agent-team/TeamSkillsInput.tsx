import { useState } from 'react'
import { X } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { MENU_SURFACE_CLASS } from '@/components/ui/menu-surface'
import { cn } from '@/lib/class-names'
import { TeamIconButton } from './TeamIconButton'
import { useTeamSkillSuggestions, type TeamSkillSuggestion } from './use-team-skill-suggestions'

/** Skill names as removable chips; Enter, comma or leaving the field adds what was typed, and installed
 *  or Orca skills are suggested while typing. Other name lists (agent definitions) pass their own
 *  suggestions and a `max`. */
export function TeamSkillsInput({
  id,
  skills,
  onChange,
  useSuggestions = useTeamSkillSuggestions,
  placeholder,
  max
}: {
  id: string
  skills: string[]
  onChange: (skills: string[]) => void
  /** A hook: it must stay the same function between renders. */
  useSuggestions?: (
    draft: string,
    chosen: readonly string[],
    enabled: boolean
  ) => TeamSkillSuggestion[]
  placeholder?: string
  max?: number
}): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const suggestions = useSuggestions(draft, skills, focused)
  const full = max !== undefined && skills.length >= max
  const open = focused && !full && suggestions.length > 0
  const pick = (name: string): void => {
    onChange([...skills, name])
    setDraft('')
    setHighlighted(0)
  }
  const commit = (): void => {
    const added = draft
      .split(',')
      .map((skill) => skill.trim())
      .filter((skill) => skill && !skills.includes(skill))
      .slice(0, max === undefined ? undefined : Math.max(0, max - skills.length))
    if (added.length > 0) {
      onChange([...skills, ...added])
    }
    setDraft('')
  }
  return (
    <div className="relative flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input px-1.5 py-1 focus-within:border-ring dark:bg-input/30">
      {skills.map((skill) => (
        <span
          key={skill}
          className="flex h-6 items-center gap-0.5 rounded-sm bg-muted pl-2 font-mono text-2xs"
        >
          {skill}
          <TeamIconButton
            className="size-5"
            label={translate(
              'auto.components.agentTeam.TeamSkillsInput.remove',
              'Remove {{skill}}',
              {
                skill
              }
            )}
            onClick={() => onChange(skills.filter((candidate) => candidate !== skill))}
          >
            <X />
          </TeamIconButton>
        </span>
      ))}
      {full ? null : (
        <input
          id={id}
          value={draft}
          placeholder={
            placeholder ?? translate('auto.components.agentTeam.TeamSkillsInput.add', 'Add skill…')
          }
          className="h-6 min-w-32 flex-1 bg-transparent px-1 font-mono text-xs outline-none placeholder:text-muted-foreground"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-suggestions`}
          aria-autocomplete="list"
          onChange={(event) => {
            setDraft(event.target.value)
            setFocused(true)
            setHighlighted(0)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            commit()
          }}
          onKeyDown={(event) => {
            if (isImeOwnedKeyboardEvent(event)) {
              return
            }
            if (open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault()
              const step = event.key === 'ArrowDown' ? 1 : -1
              setHighlighted((highlighted + step + suggestions.length) % suggestions.length)
            } else if (open && event.key === 'Enter' && draft.trim()) {
              event.preventDefault()
              pick(suggestions[Math.min(highlighted, suggestions.length - 1)].name)
            } else if (open && event.key === 'Escape') {
              event.preventDefault()
              setFocused(false)
            } else if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault()
              commit()
            } else if (event.key === 'Backspace' && !draft && skills.length > 0) {
              onChange(skills.slice(0, -1))
            }
          }}
        />
      )}
      {open ? (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          className={cn(MENU_SURFACE_CLASS, 'absolute top-full left-0 z-50 mt-1 w-full')}
        >
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.name}
              role="option"
              aria-selected={index === highlighted}
              className={cn(
                'flex cursor-default flex-col rounded-md px-2 py-1',
                index === highlighted && 'bg-accent text-accent-foreground'
              )}
              // Keeps focus in the field, so its blur does not add the half-typed draft.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setHighlighted(index)}
              onClick={() => pick(suggestion.name)}
            >
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs">{suggestion.name}</span>
                <span className="text-2xs text-muted-foreground">{suggestion.source}</span>
              </span>
              {suggestion.description ? (
                <span className="line-clamp-1 text-2xs text-muted-foreground">
                  {suggestion.description}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
