import { describe, expect, it } from 'vitest'
import { managerConfigFileText, parseManagerConfigFile } from './agent-team-manager-config'

describe('Manager setup file', () => {
  it('reads back what it exported, trimmed and without repeated skills', () => {
    const text = managerConfigFileText({
      soul: '  Terse coordinator.  ',
      skills: ['itg-agent-team:coordinator', ' issue-triage ', 'ITG-AGENT-TEAM:coordinator', ''],
      memorySeed: '- 2026-12-09 team works in Spanish\n'
    })
    expect(parseManagerConfigFile(text)).toEqual({
      soul: 'Terse coordinator.',
      skills: ['itg-agent-team:coordinator', 'issue-triage'],
      memorySeed: '- 2026-12-09 team works in Spanish'
    })
  })

  it('refuses a file that is not a Manager setup', () => {
    expect(() => parseManagerConfigFile('{"kind":"other","version":1}')).toThrow(
      'not an exported Team Manager configuration'
    )
    expect(() => parseManagerConfigFile('not json')).toThrow('not JSON')
  })
})
