// A worker seat keeps its session across an issue's rounds: reporting leaves it to Orca's release,
// the next round continues it as a follow-up, and the issue's end stops it.
import type { Bot } from '../../shared/bot-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { AgentTeamLauncher } from './agent-team-launcher'
import {
  continueWorkerSeat,
  stopWorkerSeat,
  workerSeatDispatch,
  workerSeatHandle,
  type WorkerSeatWatch
} from './agent-team-worker-seats'

export function keptSessionMethods(deps: {
  runtime: OrcaRuntimeService
  workers: WorkerSeatWatch
  workerManager: (teamId: string, extraDirs: string[] | undefined) => Bot | null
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
      // Orca releases the worker after its worker_done; a follow-up reopens its conversation.
      workers.forget(dispatchId)
    },
    async closeKeptSession(terminalHandle) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      if (dispatchId) {
        workers.forget(dispatchId)
        await stopWorkerSeat(runtime, dispatchId)
      }
    },
    async continueSession({ teamId, terminalHandle, prompt, fullPrompt, title }) {
      const dispatchId = workerSeatDispatch(terminalHandle)
      const manager = dispatchId ? deps.workerManager(teamId, undefined) : null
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
