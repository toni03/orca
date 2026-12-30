import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { WORKSPACE_SELECTOR_NOT_FOUND } from '../runtime/workspaces/catalog/workspace-selector-candidates'
import type { AgentTeamLauncher } from './agent-team-launcher'
import { finishedWorktreeRemoval } from './agent-team-worktree-cleanup'

/** The launcher's reads and removals of issue worktrees through the runtime. */
export function runtimeWorktreeMethods(
  runtime: OrcaRuntimeService
): Pick<AgentTeamLauncher, 'worktreeExists' | 'worktreeHead' | 'removeWorktree'> {
  return {
    async worktreeExists(worktreeId) {
      return runtime.parts.catalog.showManagedWorktree(`id:${worktreeId}`).then(
        () => true,
        (error: unknown) =>
          !(error instanceof Error && error.message === WORKSPACE_SELECTOR_NOT_FOUND)
      )
    },
    async worktreeHead(worktreeId) {
      const worktree = await runtime.parts.catalog
        .showManagedWorktree(`id:${worktreeId}`)
        .catch(() => null)
      return worktree?.head || null
    },
    async removeWorktree(worktreeId) {
      const selector = `id:${worktreeId}`
      const status = await runtime.getRuntimeGitStatus(selector).catch(() => null)
      const removal = finishedWorktreeRemoval(status)
      if ('kept' in removal) {
        return removal.kept
      }
      try {
        await runtime.parts.workspaces.removeManagedWorktree(selector, { force: removal.force })
        return null
      } catch (error) {
        // Already removed by hand: nothing was kept.
        return error instanceof Error && error.message === WORKSPACE_SELECTOR_NOT_FOUND
          ? null
          : String(error instanceof Error ? error.message : error)
      }
    }
  }
}
