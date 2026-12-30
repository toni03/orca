// Seats as Orca orchestration workers, coordinated by the team's Manager bot chat: Orca places the
// agent (a chat where the agent supports one), watches it and mails the Manager when its turn stops.
import { randomUUID } from 'node:crypto'
import type { Bot } from '../../shared/bot-types'
import type { AgentTeamSeat } from '../../shared/agent-team/agent-team-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { normalizeLocalBranchRef } from '../git/worktrees/worktree-operation-options'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { OrchestrationSessionCaller } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import {
  mailboxAddressOf,
  runCoordinatorKey
} from '../runtime/orchestration/addressing/orchestration-caller-identity'
import { resolveOrcaSessionParty } from '../runtime/orchestration/addressing/orchestration-party'
import { readActingSessionRecord } from '../runtime/rpc/orchestration/callers/orchestration-session-caller'
import { startWorker } from '../runtime/rpc/methods/orchestration/worker/worker-start-method'
import { stopWorkerAndHelpers } from '../runtime/rpc/methods/orchestration/worker/worker-stop'
import { inspectWorkerTerminal } from '../runtime/rpc/methods/orchestration/worker/observation/worker-observation'
import {
  planWorkerFollowUp,
  startWorkerFollowUp
} from '../runtime/rpc/methods/orchestration/messaging/worker-follow-up'

const WORKER_HANDLE_PREFIX = 'worker:'
const SETTLED = new Set(['completed', 'failed', 'circuit_broken'])

/** The session handle the engine keeps for a worker seat: its Dispatch. */
export function workerSeatHandle(dispatchId: string): string {
  return `${WORKER_HANDLE_PREFIX}${dispatchId}`
}

/** The Dispatch behind a worker seat's handle; null for a terminal seat. */
export function workerSeatDispatch(handle: string): string | null {
  return handle.startsWith(WORKER_HANDLE_PREFIX) ? handle.slice(WORKER_HANDLE_PREFIX.length) : null
}

/** The Manager bot that coordinates worker seats, and the chat of it that takes their mail. */
export type WorkerSeatManager = Bot & { coordinatorChat: () => Promise<string> }

export type WorkerSeatPlacement =
  | { kind: 'new-worktree'; repoId: string; name: string; baseBranch?: string }
  | { kind: 'worktree'; worktreeId: string }

type WorkerEffect = { kind?: string; action?: string; id?: string }
type WorkerStartReceipt = {
  dispatchId?: string
  state?: string
  lastError?: string
  failedStage?: string
  effects?: WorkerEffect[]
}

async function managerCaller(
  runtime: OrcaRuntimeService,
  manager: WorkerSeatManager
): Promise<OrchestrationSessionCaller> {
  const { sessionId, record } = await readActingSessionRecord(
    runtime,
    await manager.coordinatorChat(),
    'orchestration.workerStart'
  )
  return Object.freeze({
    ...resolveOrcaSessionParty(sessionId, runtime.parts.orchestration.getOrchestrationDb()),
    sessionId,
    workspaceId: record.location.workspaceId
  })
}

/** Starts a seat's step as a worker of the Manager's chat; the prompt is the worker's task. */
export async function startWorkerSeat(
  runtime: OrcaRuntimeService,
  manager: WorkerSeatManager,
  args: { placement: WorkerSeatPlacement; seat: AgentTeamSeat; prompt: string; title: string }
): Promise<{ dispatchId: string; worktreeId?: string; branch?: string }> {
  const caller = await managerCaller(runtime, manager)
  const { placement, seat } = args
  const where =
    placement.kind === 'worktree'
      ? { worktree: `id:${placement.worktreeId}` }
      : {
          worktree: 'new-top-level',
          repo: `id:${placement.repoId}`,
          name: placement.name,
          ...(placement.baseBranch ? { baseBranch: placement.baseBranch } : {}),
          displayName: args.title,
          setup: 'run' as const
        }
  const receipt = (await startWorker(
    {
      spec: args.prompt,
      taskTitle: args.title,
      from: caller.address,
      agent: seat.agent,
      ...(seat.model ? { model: seat.model } : {}),
      ...(seat.effort ? { effort: seat.effort } : {}),
      ...where
    },
    { runtime, orchestrationCaller: caller }
  )) as WorkerStartReceipt
  if (!receipt.dispatchId || receipt.state === 'failed') {
    throw new Error(
      receipt.lastError ?? `The worker did not start (${receipt.failedStage ?? receipt.state}).`
    )
  }
  const worktreeId =
    placement.kind === 'worktree'
      ? placement.worktreeId
      : receipt.effects?.find((effect) => effect.kind === 'worktree' && effect.id)?.id
  const branch =
    placement.kind === 'new-worktree' && worktreeId
      ? (await runtime.parts.catalog.showManagedWorktree(`id:${worktreeId}`).catch(() => null))
          ?.branch
      : undefined
  return {
    dispatchId: receipt.dispatchId,
    ...(worktreeId ? { worktreeId } : {}),
    ...(branch ? { branch: normalizeLocalBranchRef(branch) } : {})
  }
}

/**
 * A later round in the worker's own conversation: Orca's follow-up reopens a worker that finished
 * in its saved conversation, and mails one still running. An agent that keeps no conversation
 * starts fresh and gets `fullPrompt` as well; null when the worker cannot take a follow-up.
 */
export async function continueWorkerSeat(
  runtime: OrcaRuntimeService,
  manager: WorkerSeatManager,
  args: { dispatchId: string; prompt: string; fullPrompt: string; title: string }
): Promise<{ dispatchId: string; continued: boolean } | null> {
  const db = runtime.parts.orchestration.getOrchestrationDb()
  const plan = planWorkerFollowUp(db, args.dispatchId, 'dispatch')
  if (!plan) {
    return null
  }
  if (plan.kind === 'steer') {
    sendToWorkerSeat(runtime, plan.dispatchId, args.prompt, args.title)
    return { dispatchId: plan.dispatchId, continued: true }
  }
  const caller = await managerCaller(runtime, manager)
  const outcome = await startWorkerFollowUp({
    ctx: { runtime, orchestrationCaller: caller },
    db,
    plan,
    from: caller.address,
    message: { subject: args.title, body: args.prompt }
  })
  if (outcome.kind === 'steer') {
    sendToWorkerSeat(runtime, outcome.dispatchId, args.prompt, args.title)
    return { dispatchId: outcome.dispatchId, continued: true }
  }
  const receipt = outcome.receipt as WorkerStartReceipt & { delivery?: string }
  if (!receipt.dispatchId || receipt.state === 'failed') {
    return null
  }
  if (receipt.delivery === 'started_fresh') {
    sendToWorkerSeat(runtime, receipt.dispatchId, args.fullPrompt, 'Your full task')
    return { dispatchId: receipt.dispatchId, continued: false }
  }
  return { dispatchId: receipt.dispatchId, continued: true }
}

/** Mails text to a worker seat as its coordinator, which wakes an idle chat. */
export function sendToWorkerSeat(
  runtime: OrcaRuntimeService,
  dispatchId: string,
  text: string,
  subject = 'Answer from the user'
): void {
  const db = runtime.parts.orchestration.getOrchestrationDb()
  const dispatch = db.dispatches.getDispatchContextById(dispatchId)
  const run = dispatch ? db.runs.getRun(dispatch.run_id) : undefined
  const from = run ? mailboxAddressOf(runCoordinatorKey(run)) : null
  if (!dispatch?.assignee_handle || !from) {
    throw new Error('The worker of this step is no longer reachable.')
  }
  db.messages.insertMessage({
    id: randomUUID(),
    from,
    to: dispatch.assignee_handle,
    type: 'status',
    subject,
    body: text,
    runId: dispatch.run_id
  })
  runtime.parts.mail.notifyMessageArrived(dispatch.assignee_handle, 'status')
}

export async function stopWorkerSeat(
  runtime: OrcaRuntimeService,
  dispatchId: string
): Promise<void> {
  await stopWorkerAndHelpers(runtime, dispatchId, undefined)
}

/** Worker seats whose agent still runs, or can be woken by mail. */
export async function liveWorkerSeats(
  runtime: OrcaRuntimeService,
  dispatchIds: string[]
): Promise<Set<string>> {
  const db = runtime.parts.orchestration.getOrchestrationDb()
  const live = new Set<string>()
  for (const dispatchId of dispatchIds) {
    const status = db.dispatches.getDispatchContextById(dispatchId)?.status
    if (!status || SETTLED.has(status)) {
      continue
    }
    const inspected = await inspectWorkerTerminal(runtime, db, dispatchId).catch(() => null)
    if (inspected && (inspected.status === 'live' || inspected.addressable)) {
      live.add(dispatchId)
    }
  }
  return live
}

export type WorkerSeatTurnStop = { handle: string; reason: string }

/** Follows worker seats: their Dispatch settling, and the turn-stop mail Orca sends their coordinator. */
export class WorkerSeatWatch {
  private readonly exits = new Map<string, () => void>()
  /** Coordinator mailbox → the last mail sequence read there. */
  private readonly seen = new Map<string, number>()
  private db: OrchestrationDb | null = null
  private unsubscribe: (() => void) | null = null
  private scheduled = false

  constructor(
    private readonly runtime: OrcaRuntimeService,
    private readonly onTurnStop: (stop: WorkerSeatTurnStop) => void
  ) {}

  watch(dispatchId: string, onExit: () => void): void {
    const db = this.subscribe()
    this.exits.set(dispatchId, onExit)
    const coordinator = this.coordinatorOf(db, dispatchId)
    if (coordinator && !this.seen.has(coordinator)) {
      this.seen.set(coordinator, db.inbox.getAllMessagesForHandle(coordinator, 1)[0]?.sequence ?? 0)
    }
    this.schedule()
  }

  /** The step is over: its worker stopping is no longer news. */
  forget(dispatchId: string): void {
    this.exits.delete(dispatchId)
  }

  dispose(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    this.exits.clear()
  }

  private subscribe(): OrchestrationDb {
    const db = this.runtime.parts.orchestration.getOrchestrationDb()
    if (db !== this.db) {
      this.unsubscribe?.()
      this.db = db
      this.unsubscribe = db.crewChanges.subscribe(() => this.schedule())
    }
    return db
  }

  // Invalidation fires inside the write; read once it has committed.
  private schedule(): void {
    if (this.scheduled) {
      return
    }
    this.scheduled = true
    setImmediate(() => {
      this.scheduled = false
      this.check()
    })
  }

  private coordinatorOf(db: OrchestrationDb, dispatchId: string): string | null {
    const runId = db.dispatches.getDispatchContextById(dispatchId)?.run_id
    const run = runId ? db.runs.getRun(runId) : undefined
    return run ? mailboxAddressOf(runCoordinatorKey(run)) : null
  }

  private check(): void {
    const db = this.subscribe()
    for (const [coordinator, after] of this.seen) {
      const mail = db.inbox
        .getAllMessagesForHandle(coordinator, 50)
        .filter((message) => message.sequence > after)
      if (mail.length > 0) {
        this.seen.set(coordinator, Math.max(...mail.map((message) => message.sequence)))
      }
      for (const message of mail.toReversed()) {
        const stop = turnStopOf(message.payload)
        if (stop && this.exits.has(stop.dispatchId)) {
          this.onTurnStop({ handle: workerSeatHandle(stop.dispatchId), reason: stop.reason })
        }
      }
    }
    for (const [dispatchId, onExit] of this.exits) {
      const status = db.dispatches.getDispatchContextById(dispatchId)?.status
      if (!status || SETTLED.has(status)) {
        this.exits.delete(dispatchId)
        onExit()
      }
    }
  }
}

function turnStopOf(payload: string | null): { dispatchId: string; reason: string } | null {
  if (!payload) {
    return null
  }
  try {
    const parsed = JSON.parse(payload) as { dispatchId?: unknown; stopReason?: unknown }
    return typeof parsed.dispatchId === 'string' && typeof parsed.stopReason === 'string'
      ? { dispatchId: parsed.dispatchId, reason: parsed.stopReason }
      : null
  } catch {
    return null
  }
}
