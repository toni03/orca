// Claude Code agent definitions (enabled plugins' `agents/` and `~/.claude/agents`), named as Claude
// names them: `<plugin>:<agent>` or `<agent>`. Their text heads a role's prompt for any agent CLI.
import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { discoverClaudePluginSkillInstalls } from '../skills/discovery/claude-plugin-skill-sources'
import type { AgentTeamAgentDefinition } from '../../shared/agent-team/agent-team-ipc'

type DefinitionFile = AgentTeamAgentDefinition & { path: string }

/** Frontmatter `name` and `description`, and the text after it. */
export function parseAgentDefinition(text: string): {
  name: string | null
  description: string | null
  body: string
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  if (!match) {
    return { name: null, description: null, body: text.trim() }
  }
  const lines = match[1].split(/\r?\n/)
  const field = (key: string): string | null => {
    const at = lines.findIndex((line) => line.startsWith(`${key}:`))
    const value = at === -1 ? '' : lines[at].slice(key.length + 1).trim()
    if (/^[>|][+-]?$/.test(value)) {
      // A block scalar: the indented lines that follow.
      const block: string[] = []
      for (const line of lines.slice(at + 1)) {
        if (line.trim() && !/^\s/.test(line)) {
          break
        }
        block.push(line.trim())
      }
      return block.join(' ').trim() || null
    }
    return value ? value.replace(/^(['"])(.*)\1$/, '$2') : null
  }
  return {
    name: field('name'),
    description: field('description'),
    body: text.slice(match[0].length).trim()
  }
}

async function definitionsIn(
  dir: string,
  prefix: string | null,
  source: string
): Promise<DefinitionFile[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  const files = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
  return Promise.all(
    files.map(async (entry) => {
      const path = join(dir, entry.name)
      const parsed = parseAgentDefinition(await readFile(path, 'utf8').catch(() => ''))
      const name = parsed.name ?? basename(entry.name, '.md')
      return {
        name: prefix ? `${prefix}:${name}` : name,
        description: parsed.description,
        source,
        path
      }
    })
  )
}

async function definitionFiles(): Promise<DefinitionFile[]> {
  const home = homedir()
  const installs = await discoverClaudePluginSkillInstalls({
    claudeConfigDir: join(home, '.claude'),
    cwd: home
  }).catch(() => [])
  const found = await Promise.all([
    definitionsIn(join(home, '.claude', 'agents'), null, 'Claude'),
    ...installs.map(({ root, installPath }) => {
      const plugin = root.pluginName ?? basename(installPath)
      return definitionsIn(join(installPath, 'agents'), plugin, plugin)
    })
  ])
  const byName = new Map<string, DefinitionFile>()
  for (const definition of found.flat()) {
    if (!byName.has(definition.name)) {
      byName.set(definition.name, definition)
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export async function listAgentDefinitions(): Promise<AgentTeamAgentDefinition[]> {
  return (await definitionFiles()).map(({ name, description, source }) => ({
    name,
    description,
    source
  }))
}

/** The definition's instructions without its frontmatter, or null when it is not installed here. */
export async function readAgentDefinition(name: string): Promise<string | null> {
  const definition = (await definitionFiles()).find((candidate) => candidate.name === name)
  if (!definition) {
    return null
  }
  const body = parseAgentDefinition(await readFile(definition.path, 'utf8').catch(() => '')).body
  return body || null
}
