// A worker seat keeps its session across an issue's rounds: reporting keeps its worker open, the
// next round continues it as a follow-up, and the issue's end stops it.
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { AgentTeamLauncher } from './agent-team-launcher'
import {
  continueWorkerSeat,
  stopWorkerSeat,
  workerSeatDispatch,
  workerSeatHandle,
  type WorkerSeatManager,
  type WorkerSeatWatch
} from './agent-team-worker-seats'

export function keptSessionMethods(deps: {
  runtime: OrcaRuntimeService
  workers: WorkerSeatWatch
  workerManager: (
    work: { teamId: string; repoId: string },
    extraDirs: string[] | undefined
  ) => WorkerSeatManager | null
  closeSession: (terminalHandle: string) => Promise<void>
}): Pick<AgentTeamLauncher, 'endStepSession' | 'closeKeptSession' | 'continueSession'> {
  const { runtime, workers } = deps
  return {
    async endStepSession(terminalHandle) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      if (!dispatchId) {
        await deps.closeSession(terminalHandle)
        return
      }
      workers.forget(dispatchId)
      // Why: Orca releases a finished worker, and reopening a released Claude chat is refused as
      // "may still be running"; a live chat takes the next round as a follow-up instead.
      try {
        runtime.parts.orchestration
          .getOrchestrationDb()
          .terminalArchives.retainWorkerTerminalResource(dispatchId)
      } catch {
        // Not retainable (already released or gone): the next round reopens or starts fresh.
      }
    },
    async closeKeptSession(terminalHandle) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      if (dispatchId) {
        workers.forget(dispatchId)
        await stopWorkerSeat(runtime, dispatchId)
      }
    },
    async continueSession({ teamId, repoId, terminalHandle, prompt, fullPrompt, title }) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      const manager = dispatchId ? deps.workerManager({ teamId, repoId }, undefined) : null
      if (!dispatchId || !manager) {
        return null
      }
      const next = await continueWorkerSeat(runtime, manager, {
        dispatchId,
        prompt,
        fullPrompt,
        title
      })
      return (
        next && { terminalHandle: workerSeatHandle(next.dispatchId), continued: next.continued }
      )
    }
  }
}
