import { defineMethod } from '../../core'
import {
  AgentTeamIssueCreateParams,
  AgentTeamContextParams,
  AgentTeamIssueAnswerParams,
  AgentTeamIssueDecideParams,
  AgentTeamIssueDoneParams,
  AgentTeamIssueIdsParams,
  AgentTeamIssueListParams,
  AgentTeamIssueRequestChangesParams,
  AgentTeamIssueUpdateParams,
  AgentTeamReportParams,
  AgentTeamSeatPauseParams
} from '../../../../../shared/rpc-contract/agent-team-params'
import { planRequestChanges } from '../../../../../shared/agent-team/agent-team-pipeline'
import { requireMarkDone } from '../../../../../shared/agent-team/agent-team-mark-done'
import { describeWaiting } from '../../../../../shared/agent-team/agent-team-wait-reason'
import { requireAgentTeamService } from '../../../../agent-team/agent-team-service-registry'
import { isAgentTeamProjectRepo } from '../../../../agent-team/agent-team-context-build'
import { resolveIssueTarget } from '../../../../agent-team/agent-team-issue-target'
import { stepResult } from './agent-team-step-result'
import { resolveIssueId } from '../../../../agent-team/agent-team-issue-ref'

export const AGENT_TEAM_METHODS = [
  defineMethod({
    name: 'team.context',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamContextParams,
    handler: () => requireAgentTeamService().context()
  }),
  defineMethod({
    name: 'team.report',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamReportParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      service.execute({
        kind: 'assignment.report',
        assignmentId: params.assignmentId,
        result: stepResult(params)
      })
      return { reported: true }
    }
  }),
  defineMethod({
    name: 'team.issueAnswer',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueAnswerParams,
    handler: (params) => {
      requireAgentTeamService().execute({
        kind: 'issue.decide',
        issueId: resolveIssueId(requireAgentTeamService().getState(), params.issueId),
        decision: { kind: 'answer', note: params.text }
      })
      return { answered: true }
    }
  }),
  defineMethod({
    name: 'team.issueRequestChanges',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueRequestChangesParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const state = service.getState()
      const issueId = resolveIssueId(state, params.issueId)
      const issue = state.issues.find((candidate) => candidate.id === issueId)
      const team = state.teams.find((candidate) => candidate.id === issue?.teamId)
      if (!issue || !team) {
        throw new Error(`No issue ${params.issueId}.`)
      }
      const plan = planRequestChanges({
        issue,
        team,
        roles: state.roles,
        workflow: state.workflow,
        step: params.step
      })
      service.execute({
        kind: 'issue.decide',
        issueId,
        decision: { kind: 'request-changes', note: params.text, stepIndex: plan.stepIndex }
      })
      return {
        issueId,
        key: issue.tracker?.key ?? null,
        step: team.steps[plan.stepIndex]?.name ?? null,
        round: plan.round,
        roundsPerIssue: state.workflow.roundsPerIssue,
        overLimit: plan.overLimit
      }
    }
  }),
  defineMethod({
    name: 'team.issueDone',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueDoneParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const state = service.getState()
      const issueId = resolveIssueId(state, params.issueId)
      const issue = state.issues.find((candidate) => candidate.id === issueId)
      if (!issue) {
        throw new Error(`No issue ${params.issueId}.`)
      }
      requireMarkDone(issue, params.text)
      service.execute({
        kind: 'issue.decide',
        issueId,
        decision: { kind: 'done', ...(params.text ? { note: params.text } : {}) }
      })
      return { issueId, key: issue.tracker?.key ?? null }
    }
  }),
  defineMethod({
    name: 'team.issueDecide',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueDecideParams,
    handler: (params) => {
      requireAgentTeamService().execute({
        kind: 'issue.decide',
        issueId: resolveIssueId(requireAgentTeamService().getState(), params.issueId),
        decision: params.decision
      })
      return { decided: true }
    }
  }),
  defineMethod({
    name: 'team.seatPause',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamSeatPauseParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const requested = new Set(params.seatIds ?? [])
      const seats = service
        .getState()
        .seats.filter(
          (seat) =>
            seat.retiredAt === undefined &&
            (requested.has(seat.id) || (params.agent !== undefined && seat.agent === params.agent))
        )
      const unknown = [...requested].filter((id) => !seats.some((seat) => seat.id === id))
      if (unknown.length > 0) {
        throw new Error(
          `No active seat ${unknown.join(', ')}. Run orca team context to list seats.`
        )
      }
      service.execute({
        kind: 'seat.pause',
        seatIds: seats.map((seat) => seat.id),
        paused: params.paused
      })
      return { seats: seats.map((seat) => seat.name) }
    }
  }),
  defineMethod({
    name: 'team.issues',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueListParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const state = service.getState()
      const issues = state.issues.filter(
        (issue) => !params.status || issue.status === params.status
      )
      return {
        issues,
        waiting: describeWaiting(state, issues),
        teams: state.teams.map((team) => ({ id: team.id, name: team.name })),
        seats: state.seats.map((seat) => ({ id: seat.id, name: seat.name })),
        projects: service.projectLabels()
      }
    }
  }),
  defineMethod({
    name: 'team.issueApprove',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueIdsParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const issueIds = params.issueIds.map((ref) => resolveIssueId(service.getState(), ref))
      const state = service.execute({ kind: 'issue.approve', issueIds })
      return { issues: state.issues.filter((issue) => issueIds.includes(issue.id)) }
    }
  }),
  defineMethod({
    name: 'team.issueHold',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueIdsParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const issueIds = params.issueIds.map((ref) => resolveIssueId(service.getState(), ref))
      const state = service.execute({ kind: 'issue.hold', issueIds })
      return { issues: state.issues.filter((issue) => issueIds.includes(issue.id)) }
    }
  }),
  defineMethod({
    name: 'team.issueUpdate',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueUpdateParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const current = service.getState()
      const issueId = resolveIssueId(current, params.issueId)
      const state = service.execute({
        kind: 'issue.update',
        issueId,
        ...(params.title !== undefined ? { title: params.title } : {}),
        ...(params.body !== undefined ? { body: params.body } : {}),
        ...(params.criteria ? { criteria: params.criteria } : {}),
        ...(params.scope ? { scope: params.scope } : {}),
        ...(params.dependsOn
          ? { dependsOn: params.dependsOn.map((ref) => resolveIssueId(current, ref)) }
          : {})
      })
      return { issue: state.issues.find((issue) => issue.id === issueId) ?? null }
    }
  }),
  defineMethod({
    name: 'team.issueDiscard',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueIdsParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const issueIds = params.issueIds.map((ref) => resolveIssueId(service.getState(), ref))
      for (const issueId of issueIds) {
        service.execute({ kind: 'issue.decide', issueId, decision: { kind: 'discard' } })
      }
      return { discarded: issueIds }
    }
  }),
  defineMethod({
    name: 'team.issueCreate',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AgentTeamIssueCreateParams,
    handler: (params) => {
      const service = requireAgentTeamService()
      const current = service.getState()
      const before = new Set(current.issues.map((issue) => issue.id))
      const target = resolveIssueTarget(
        current,
        service.repoCatalog().repos.filter(isAgentTeamProjectRepo),
        {
          repo: params.repoId,
          team: params.teamId,
          trackerKey: params.trackerKey,
          trackerUrl: params.trackerUrl
        }
      )
      const state = service.execute({
        kind: 'issue.create',
        ...target,
        title: params.title,
        ...(params.body !== undefined ? { body: params.body } : {}),
        ...(params.criteria ? { criteria: params.criteria } : {}),
        ...(params.scope ? { scope: params.scope } : {}),
        ...(params.dependsOn ? { dependsOn: params.dependsOn } : {}),
        ...(params.approved ? { approved: true } : {})
      })
      return { issue: state.issues.find((issue) => !before.has(issue.id)) ?? null }
    }
  })
]
