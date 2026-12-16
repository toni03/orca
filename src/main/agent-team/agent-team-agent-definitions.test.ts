import { describe, expect, it } from 'vitest'
import { parseAgentDefinition } from './agent-team-agent-definitions'

describe('agent definition files', () => {
  it('reads a folded description and keeps only the instructions as the body', () => {
    const text = [
      '---',
      'name: developer',
      'description: >',
      '  Implements one issue',
      '  in its own branch.',
      'tools: Read, Edit',
      '---',
      '',
      '# Developer',
      'Follow the plan.'
    ].join('\r\n')
    expect(parseAgentDefinition(text)).toEqual({
      name: 'developer',
      description: 'Implements one issue in its own branch.',
      body: '# Developer\r\nFollow the plan.'
    })
  })

  it('takes a file without frontmatter whole', () => {
    expect(parseAgentDefinition('Review the diff.\n')).toEqual({
      name: null,
      description: null,
      body: 'Review the diff.'
    })
  })
})
