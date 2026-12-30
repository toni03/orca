import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { AgentTeamEngine } from './agent-team-engine'
import type { AgentTeamLauncher } from './agent-team-launcher'

/** A seat runs `orca team report` before its turn ends; give that call time to land. */
const UNREPORTED_TURN_GRACE_MS = 20_000

/** Turns agent hook transitions of terminal seats, and Orca's turn-stop reports of worker seats,
 *  into Needs you items. */
export function watchAgentTeamSessions(
  runtime: OrcaRuntimeService,
  launcher: AgentTeamLauncher,
  engine: AgentTeamEngine
): () => void {
  const pendingChecks = new Map<string, ReturnType<typeof setTimeout>>()

  const onTransition = (handle: string, transition: string): void => {
    const assignment = engine.assignmentForTerminal(handle)
    if (!assignment) {
      return
    }
    if (transition === 'prompt-submitted') {
      clearTimeout(pendingChecks.get(assignment.id))
      pendingChecks.delete(assignment.id)
      engine.resumeAssignment(assignment.id)
      return
    }
    if (transition === 'needs-input') {
      engine.stopAssignment(assignment.id, 'needs-input', 'The session is waiting for your input.')
      return
    }
    if (transition !== 'turn-finished' && transition !== 'errored') {
      return
    }
    clearTimeout(pendingChecks.get(assignment.id))
    const timer = setTimeout(() => {
      pendingChecks.delete(assignment.id)
      if (engine.assignmentForTerminal(handle)?.id === assignment.id) {
        void engine.stopUnreported(
          assignment.id,
          'needs-input',
          transition === 'errored'
            ? 'The session stopped with an error before reporting a result.'
            : 'The session finished its turn without reporting a result.'
        )
      }
    }, UNREPORTED_TURN_GRACE_MS)
    timer.unref?.()
    pendingChecks.set(assignment.id, timer)
  }

  const unsubscribe = runtime.parts.agents.agentTransitions.subscribe((change) => {
    if (change.kind !== 'moved' || !change.transition) {
      return
    }
    const handle = runtime.parts.records.getTerminalHandleForPaneKey(change.paneKey)
    if (handle) {
      onTransition(handle, change.transition)
    }
  })
  // Orca words a worker's stop as its reason; a finished turn is the hooks' turn-finished.
  const unsubscribeWorkers = launcher.watchTurnStops((handle, reason) =>
    onTransition(handle, reason === 'finished' ? 'turn-finished' : reason)
  )
  return () => {
    unsubscribe()
    unsubscribeWorkers()
    for (const timer of pendingChecks.values()) {
      clearTimeout(timer)
    }
  }
}
