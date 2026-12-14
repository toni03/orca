import type { CommandHandler } from '../dispatch/dispatch'
import { getRepeatedStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { readTextFlag } from './team-config'

type ManagerView = { instructions: string; skills: string[]; memorySeed: string }

function formatManager(manager: ManagerView): string {
  return [
    `Skills: ${manager.skills.join(', ') || 'none'}`,
    '',
    'Instructions (SOUL of every Manager bot):',
    manager.instructions || '(empty: each Manager keeps its own SOUL.md)',
    '',
    'Starting memory (new Managers only):',
    manager.memorySeed || '(empty)'
  ].join('\n')
}

/** --skill repeats and also takes a comma list; --no-skills clears them. */
function skillsFlag(flags: Map<string, string | boolean>): { skills?: string[] } {
  const skills = getRepeatedStringFlag(flags, 'skill')
    .flatMap((value) => value.split(','))
    .map((skill) => skill.trim())
    .filter(Boolean)
  const clear = flags.get('no-skills') === true
  if (clear && skills.length > 0) {
    throw new Error('Pass --skill or --no-skills, not both.')
  }
  return clear ? { skills: [] } : skills.length > 0 ? { skills } : {}
}

/** The Manager setup of Settings › Team, from the CLI. */
export const TEAM_MANAGER_HANDLERS: Record<string, CommandHandler> = {
  'team manager show': async ({ client, json }) => {
    const response = await client.call<{ manager: ManagerView }>('team.managerShow', {})
    printResult(response, json, (result) => formatManager(result.manager))
  },
  'team manager update': async ({ flags, client, cwd, json }) => {
    const instructions = await readTextFlag(flags, 'instructions', cwd)
    const memorySeed = await readTextFlag(flags, 'memory', cwd)
    const patch = {
      ...(instructions !== undefined ? { instructions } : {}),
      ...skillsFlag(flags),
      ...(memorySeed !== undefined ? { memorySeed } : {})
    }
    if (Object.keys(patch).length === 0) {
      throw new Error('Pass --instructions, --skill, --no-skills or --memory.')
    }
    const response = await client.call<{ manager: ManagerView }>('team.managerUpdate', patch)
    printResult(
      response,
      json,
      (result) => `Updated and applied to the Manager bots.\n${formatManager(result.manager)}`
    )
  }
}
