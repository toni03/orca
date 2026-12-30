import { replaceAgentTeamIssue } from '../../shared/agent-team/agent-team-pipeline'
import { linkedRepoIds } from '../../shared/agent-team/agent-team-project-groups'
import type {
  AgentTeam,
  AgentTeamAssignment,
  AgentTeamIssue,
  AgentTeamLinkedWorktree,
  AgentTeamProject,
  AgentTeamRole,
  AgentTeamSeat,
  AgentTeamState
} from '../../shared/agent-team/agent-team-types'
import {
  agentTeamFollowUpPrompt,
  agentTeamStepPrompt,
  agentTeamWorktreeName,
  type AgentTeamLauncher
} from './agent-team-launcher'
import type { AgentTeamStore } from './agent-team-store'

/**
 * A grouped issue's first Build: a worktree in every other repo of the group on the issue's branch.
 * Each one is saved on the issue as soon as it exists, so a failed launch still cleans it up.
 */
async function createLinkedWorktrees(
  store: AgentTeamStore,
  launcher: AgentTeamLauncher,
  state: AgentTeamState,
  issue: AgentTeamIssue,
  baseBranch: string | undefined
): Promise<AgentTeamLinkedWorktree[]> {
  const linked = [...(issue.linkedWorktrees ?? [])]
  for (const repoId of linkedRepoIds(state, issue.repoId)) {
    if (linked.some((entry) => entry.repoId === repoId)) {
      continue
    }
    const created = await launcher.createLinkedWorktree({
      repoId,
      name: agentTeamWorktreeName(issue),
      ...(baseBranch ? { baseBranch } : {}),
      title: `${issue.tracker?.key ?? issue.title} · ${launcher.repoName(repoId)}`
    })
    linked.push({ repoId, ...created })
    store.update((current) => {
      const latest = current.issues.find((candidate) => candidate.id === issue.id)
      return latest
        ? replaceAgentTeamIssue(current, { ...latest, linkedWorktrees: [...linked] })
        : current
    })
  }
  return linked
}

/**
 * A later turn of a seat that already reported on this step goes to that seat's session, which
 * keeps its earlier rounds; null when there is none to continue.
 */
async function continueSeatSession(
  launcher: AgentTeamLauncher,
  args: {
    issue: AgentTeamIssue
    team: AgentTeam
    seat: AgentTeamSeat
    role: AgentTeamRole
    assignment: AgentTeamAssignment
    project: AgentTeamProject | undefined
    title: string
    prompt: string
  }
): Promise<{ terminalHandle: string; continued: boolean } | null> {
  const { issue, assignment } = args
  const previous = issue.assignments.findLast(
    (candidate) => candidate.id !== assignment.id && candidate.stepId === assignment.stepId
  )
  if (!previous?.terminalHandle || !previous.result || previous.seatId !== args.seat.id) {
    return null
  }
  return launcher
    .continueSession({
      teamId: args.team.id,
      repoId: issue.repoId,
      terminalHandle: previous.terminalHandle,
      prompt: agentTeamFollowUpPrompt(launcher, { ...args, previous }),
      fullPrompt: args.prompt,
      title: args.title
    })
    .catch(() => null)
}

/** A git issue whose worktree was removed gets a new one on its branch, or on the base branch
 *  when the branch is gone too; null when the worktree is still there. */
async function recreateMissingWorktree(
  launcher: AgentTeamLauncher,
  issue: AgentTeamIssue,
  title: string,
  baseBranch: string | undefined
): Promise<Pick<AgentTeamIssue, 'worktreeId' | 'branch'> | null> {
  if (
    !issue.worktreeId ||
    launcher.isFolderProject(issue.repoId) ||
    (await launcher.worktreeExists(issue.worktreeId))
  ) {
    return null
  }
  const created = await launcher.createLinkedWorktree({
    repoId: issue.repoId,
    name: agentTeamWorktreeName(issue),
    ...(baseBranch ? { baseBranch } : {}),
    title,
    ...(issue.branch ? { branch: issue.branch } : {})
  })
  return { worktreeId: created.worktreeId, ...(created.branch ? { branch: created.branch } : {}) }
}

/** Starts one step's session: in the issue's worktree, or for a first Build in new worktrees. */
export async function launchAgentTeamStep(
  store: AgentTeamStore,
  launcher: AgentTeamLauncher,
  args: {
    state: AgentTeamState
    issue: AgentTeamIssue
    team: AgentTeam
    seat: AgentTeamSeat
    role: AgentTeamRole
    assignment: AgentTeamAssignment
  }
): Promise<{
  terminalHandle: string
  issuePatch: Partial<AgentTeamIssue>
  /** The seat's session from its previous turn on this step took the step. */
  continued?: boolean
}> {
  const { state, issue, team, seat, role, assignment } = args
  const project = state.projects.find((candidate) => candidate.repoId === issue.repoId)
  const title = `${seat.name} · ${issue.tracker?.key ?? issue.title}`
  const baseBranch = project?.baseBranch?.trim() || undefined
  const linkedWorktrees =
    issue.worktreeId || role.stepType !== 'build'
      ? (issue.linkedWorktrees ?? [])
      : await createLinkedWorktrees(store, launcher, state, issue, baseBranch)
  const extraDirs = linkedWorktrees.map((linked) => linked.path)
  const prompt = await agentTeamStepPrompt(launcher, {
    role,
    seat,
    issue: { ...issue, linkedWorktrees },
    assignment,
    project
  })
  if (issue.worktreeId) {
    const recreated = await recreateMissingWorktree(launcher, issue, title, baseBranch)
    const kept = recreated
      ? null
      : await continueSeatSession(launcher, { ...args, project, title, prompt })
    if (kept) {
      return { terminalHandle: kept.terminalHandle, issuePatch: {}, continued: kept.continued }
    }
    const launched = await launcher.launchInWorktree({
      teamId: team.id,
      repoId: issue.repoId,
      worktreeId: recreated?.worktreeId ?? issue.worktreeId,
      seat,
      prompt,
      title,
      extraDirs
    })
    return { terminalHandle: launched.terminalHandle, issuePatch: recreated ?? {} }
  }
  if (role.stepType !== 'build') {
    const step = team.steps[issue.stepIndex]
    throw new Error(`Step "${step?.name}" checks a worktree, but no Build step has created one.`)
  }
  const launched = await launcher.launchInNewWorktree({
    teamId: team.id,
    repoId: issue.repoId,
    name: agentTeamWorktreeName(issue),
    ...(baseBranch ? { baseBranch } : {}),
    seat,
    prompt,
    title,
    extraDirs
  })
  return {
    terminalHandle: launched.terminalHandle,
    issuePatch: {
      worktreeId: launched.worktreeId,
      ...(launched.branch ? { branch: launched.branch } : {})
    }
  }
}
