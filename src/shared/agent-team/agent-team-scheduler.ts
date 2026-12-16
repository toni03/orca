import { openAssignment } from './agent-team-pipeline'
import { agentsOnLimitPause } from './agent-team-plan-limits'
import type { AgentTeamIssue, AgentTeamSeat, AgentTeamState } from './agent-team-types'

export type AgentTeamPlannedAssignment = {
  issueId: string
  seatId: string
  stepId: string
}

export type AgentTeamWaitReason =
  | { kind: 'paused' }
  | { kind: 'team-paused' }
  | { kind: 'dependency'; issueId: string }
  /** `team` when only the issue's own team is held; dependencies always cross teams. */
  | { kind: 'project-locked'; byIssueId: string; byTeamId: string; scope: 'team' | 'project' }
  | { kind: 'no-free-seat'; stepId: string }
  /** The seat that took this step in an earlier round is busy; its session keeps that context. */
  | { kind: 'seat-busy'; stepId: string; seatId: string }
  | { kind: 'seats-paused'; stepId: string }
  | { kind: 'plan-limit'; stepId: string }
  | { kind: 'no-seat'; stepId: string }
  | { kind: 'missing-team' }

export type AgentTeamSchedule = {
  assignments: AgentTeamPlannedAssignment[]
  waiting: Record<string, AgentTeamWaitReason>
}

/** Started issues hold their project until they finish, even while waiting for the user. */
function holdsProject(issue: AgentTeamIssue): boolean {
  return (
    (issue.status === 'working' || issue.status === 'needs-you') && issue.assignments.length > 0
  )
}

function byPriority(a: AgentTeamIssue, b: AgentTeamIssue): number {
  return a.priority - b.priority || a.createdAt - b.createdAt
}

/** Exclusive issues hold the whole project; team-exclusive ones only hold their own team's queue. */
function lockScope(holder: AgentTeamIssue, issue: AgentTeamIssue): 'team' | 'project' | null {
  if (holder.repoId !== issue.repoId || holder.id === issue.id) {
    return null
  }
  if (holder.scope === 'exclusive' || issue.scope === 'exclusive') {
    return 'project'
  }
  const teamExclusive = holder.scope === 'exclusive-team' || issue.scope === 'exclusive-team'
  return teamExclusive && holder.teamId === issue.teamId ? 'team' : null
}

function projectLock(
  issue: AgentTeamIssue,
  active: readonly AgentTeamIssue[]
): AgentTeamWaitReason | undefined {
  if (holdsProject(issue)) {
    return undefined
  }
  for (const holder of active) {
    const scope = lockScope(holder, issue)
    if (scope) {
      return { kind: 'project-locked', byIssueId: holder.id, byTeamId: holder.teamId, scope }
    }
  }
  return undefined
}

/**
 * The seat that took this step before keeps the issue, so its session carries the earlier rounds:
 * the issue waits while that seat is busy. Another seat takes it only when that one is paused,
 * retired, out of plan or no longer in the step.
 */
function pickSeat(
  issue: AgentTeamIssue,
  stepId: string,
  active: readonly AgentTeamSeat[],
  busySeatIds: ReadonlySet<string>
): AgentTeamSeat | AgentTeamWaitReason {
  const previous = issue.assignments.findLast((assignment) => assignment.stepId === stepId)
  const same = previous && active.find((seat) => seat.id === previous.seatId)
  if (same) {
    return busySeatIds.has(same.id) ? { kind: 'seat-busy', stepId, seatId: same.id } : same
  }
  return active.find((seat) => !busySeatIds.has(seat.id)) ?? { kind: 'no-free-seat', stepId }
}

/** Which free seat takes which issue next, plus why every other runnable issue waits. */
export function planAgentTeamAssignments(
  state: AgentTeamState,
  /** Agent CLIs out of plan: their seats take nothing new until the window resets. */
  limitedAgents: ReadonlySet<string> = agentsOnLimitPause(state)
): AgentTeamSchedule {
  const waiting: Record<string, AgentTeamWaitReason> = {}
  const runnable = state.issues
    .filter(
      (issue) => (issue.status === 'queued' || issue.status === 'working') && !openAssignment(issue)
    )
    .sort(byPriority)
  if (state.workflow.paused) {
    for (const issue of runnable) {
      waiting[issue.id] = { kind: 'paused' }
    }
    return { assignments: [], waiting }
  }

  const busySeatIds = new Set(
    state.issues.flatMap((issue) => {
      const open = openAssignment(issue)
      return open ? [open.seatId] : []
    })
  )
  const active = state.issues.filter(holdsProject)
  const issuesById = new Map(state.issues.map((issue) => [issue.id, issue]))
  const assignments: AgentTeamPlannedAssignment[] = []

  for (const issue of runnable) {
    const team = state.teams.find((candidate) => candidate.id === issue.teamId)
    const step = team?.steps[issue.stepIndex]
    if (!team || !step) {
      waiting[issue.id] = { kind: 'missing-team' }
      continue
    }
    if (team.paused) {
      waiting[issue.id] = { kind: 'team-paused' }
      continue
    }
    const blockingDependency = issue.dependsOn.find((id) => issuesById.get(id)?.status !== 'done')
    if (blockingDependency) {
      waiting[issue.id] = { kind: 'dependency', issueId: blockingDependency }
      continue
    }
    const locked = projectLock(issue, active)
    if (locked) {
      waiting[issue.id] = locked
      continue
    }
    const stepSeats = state.seats.filter(
      (seat) => step.seatIds.includes(seat.id) && seat.retiredAt === undefined
    )
    if (stepSeats.length === 0) {
      waiting[issue.id] = { kind: 'no-seat', stepId: step.id }
      continue
    }
    const unpaused = stepSeats.filter((candidate) => candidate.paused !== true)
    if (unpaused.length === 0) {
      waiting[issue.id] = { kind: 'seats-paused', stepId: step.id }
      continue
    }
    const activeSeats = unpaused.filter((candidate) => !limitedAgents.has(candidate.agent))
    if (activeSeats.length === 0) {
      waiting[issue.id] = { kind: 'plan-limit', stepId: step.id }
      continue
    }
    const seat = pickSeat(issue, step.id, activeSeats, busySeatIds)
    if ('kind' in seat) {
      waiting[issue.id] = seat
      continue
    }
    busySeatIds.add(seat.id)
    if (!holdsProject(issue)) {
      active.push(issue)
    }
    assignments.push({ issueId: issue.id, seatId: seat.id, stepId: step.id })
  }
  return { assignments, waiting }
}
