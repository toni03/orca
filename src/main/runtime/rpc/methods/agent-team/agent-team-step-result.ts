import type { AgentTeamStepResult } from '../../../../../shared/agent-team/agent-team-types'

/** The step result a role reports through orca team report. */
export function stepResult(params: {
  result: 'done' | 'blocked' | 'pass' | 'changes'
  summary: string
  questions?: string[]
  options?: string[]
  mergeRequestUrl?: string
  mergeRequestUrls?: string[]
  findings?: Extract<AgentTeamStepResult, { kind: 'changes' }>['findings']
}): AgentTeamStepResult {
  switch (params.result) {
    case 'done':
      return {
        kind: 'done',
        summary: params.summary,
        ...(params.mergeRequestUrl ? { mergeRequestUrl: params.mergeRequestUrl } : {}),
        ...(params.mergeRequestUrls && params.mergeRequestUrls.length > 1
          ? { mergeRequestUrls: params.mergeRequestUrls }
          : {})
      }
    case 'blocked':
      return {
        kind: 'blocked',
        summary: params.summary,
        questions: params.questions ?? [],
        ...(params.options && params.options.length > 0 ? { options: params.options } : {})
      }
    case 'pass':
      return { kind: 'pass', summary: params.summary, findings: params.findings ?? [] }
    case 'changes':
      return { kind: 'changes', summary: params.summary, findings: params.findings ?? [] }
  }
}
