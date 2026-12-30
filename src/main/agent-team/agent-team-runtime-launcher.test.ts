import { describe, expect, it } from 'vitest'
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { createAgentTeamRuntimeLauncher } from './agent-team-runtime-launcher'

type CreateArgs = { branchIntent?: string; branchNameOverride?: string }

function launcherWith(localBranches: string[]) {
  const calls: CreateArgs[] = []
  const workspaceCreation = {
    async createManagedWorktree(args: CreateArgs) {
      calls.push(args)
      const reuse = args.branchNameOverride
      if (reuse && !localBranches.includes(reuse)) {
        throw new Error(
          `Branch "${reuse}" was not found locally. Select its remote branch again, or turn off Reuse branch.`
        )
      }
      return {
        worktree: { id: 'wt-new', path: '/wt/new', branch: `refs/heads/${reuse ?? 'fresh-132'}` }
      }
    }
  }
  const runtime = { parts: { workspaceCreation } } as unknown as OrcaRuntimeService
  const launcher = createAgentTeamRuntimeLauncher(runtime, {} as Store)
  return { launcher, calls }
}

const recreate = { repoId: 'r1', name: 'issue-132', title: 'Boceto · #132' }

describe('createLinkedWorktree on a saved issue branch', () => {
  it('reuses a branch that was saved as a full ref', async () => {
    const { launcher, calls } = launcherWith(['issue-132-branch'])
    const created = await launcher.createLinkedWorktree({
      ...recreate,
      branch: 'refs/heads/issue-132-branch'
    })
    expect(calls).toHaveLength(1)
    expect(calls[0].branchNameOverride).toBe('issue-132-branch')
    expect(created.branch).toBe('issue-132-branch')
  })

  it('starts a fresh branch when the saved one is gone', async () => {
    const { launcher, calls } = launcherWith([])
    const created = await launcher.createLinkedWorktree({
      ...recreate,
      branch: 'refs/heads/issue-132-branch'
    })
    expect(calls).toHaveLength(2)
    expect(calls[1].branchIntent).toBeUndefined()
    expect(created.branch).toBe('fresh-132')
  })
})
