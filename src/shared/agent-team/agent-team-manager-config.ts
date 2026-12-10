// The user's own Manager setup, kept in the team state so it outlives any Manager bot and can be shared
// as a file: the bot's SOUL, the skills it uses and what a new Manager starts remembering.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export type AgentTeamManagerConfig = {
  /** Replaces the Manager's SOUL.md; absent keeps the bot's own. */
  soul?: string
  /** Skills by name: installed ones (`plugin:skill` too) or Orca's template skills. */
  skills: string[]
  /** Added to a new Manager's MEMORY.md; never written to an existing one. */
  memorySeed?: string
}

export const AGENT_TEAM_MANAGER_CONFIG_FILE_KIND = 'orca.agent-team.manager-config'
export const AGENT_TEAM_MANAGER_CONFIG_FILE_NAME = 'orca-team-manager.json'

const TEXT_MAX = 20_000
const SKILLS_MAX = 64

const ManagerConfigFile = lazyZodSchema(() =>
  z.object({
    kind: z.literal(AGENT_TEAM_MANAGER_CONFIG_FILE_KIND),
    version: z.literal(1),
    soul: z.string().max(TEXT_MAX).optional(),
    skills: z.array(z.string().trim().min(1).max(200)).max(SKILLS_MAX).default([]),
    memorySeed: z.string().max(TEXT_MAX).optional()
  })
)

/** Trims each part and drops empty ones and repeated skills, so an unchanged form saves nothing new. */
export function normalizeManagerConfig(config: AgentTeamManagerConfig): AgentTeamManagerConfig {
  const soul = config.soul?.trim()
  const memorySeed = config.memorySeed?.trim()
  const seen = new Set<string>()
  const skills = config.skills
    .map((skill) => skill.trim())
    .filter((skill) => {
      const key = skill.toLowerCase()
      if (!skill || seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
    .slice(0, SKILLS_MAX)
  return {
    ...(soul ? { soul: soul.slice(0, TEXT_MAX) } : {}),
    skills,
    ...(memorySeed ? { memorySeed: memorySeed.slice(0, TEXT_MAX) } : {})
  }
}

export function isEmptyManagerConfig(config: AgentTeamManagerConfig | undefined): boolean {
  return !config || (!config.soul && !config.memorySeed && config.skills.length === 0)
}

export function managerConfigFileText(config: AgentTeamManagerConfig): string {
  const file = {
    kind: AGENT_TEAM_MANAGER_CONFIG_FILE_KIND,
    version: 1,
    ...normalizeManagerConfig(config)
  }
  return `${JSON.stringify(file, null, 2)}\n`
}

/** Reads an exported Manager configuration; throws a readable error for anything else. */
export function parseManagerConfigFile(text: string): AgentTeamManagerConfig {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('The file is not JSON.')
  }
  const parsed = ManagerConfigFile.safeParse(value)
  if (!parsed.success) {
    throw new Error('The file is not an exported Team Manager configuration.')
  }
  const { soul, skills, memorySeed } = parsed.data
  return normalizeManagerConfig({ soul, skills, memorySeed })
}

/** The section of the Manager's orca-team skill that names the skills the user chose. */
export function managerSkillsSection(skills: readonly string[]): string[] {
  if (skills.length === 0) {
    return []
  }
  return [
    '## Skills the user chose',
    '',
    ...skills.map((skill) => `- \`${skill}\``),
    '',
    'Use each when its job comes up. They win over issue-triage and status-brief, and the project spec wins over them.',
    ''
  ]
}
