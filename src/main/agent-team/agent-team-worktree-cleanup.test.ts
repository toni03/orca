import { describe, expect, it } from 'vitest'
import type { GitStatusEntry, GitStatusResult } from '../../shared/git/status/git-status-types'
import { finishedWorktreeRemoval } from './agent-team-worktree-cleanup'

function status(entries: GitStatusEntry[], ahead = 0): GitStatusResult {
  return {
    entries,
    conflictOperation: 'unknown',
    upstreamStatus: { hasUpstream: true, upstreamName: 'origin/32-fix', ahead, behind: 0 }
  }
}

const untracked = (path: string): GitStatusEntry => ({
  path,
  status: 'untracked',
  area: 'untracked'
})

function submodule(
  path: string,
  changes: Partial<NonNullable<GitStatusEntry['submodule']>>
): GitStatusEntry {
  return {
    path,
    status: 'modified',
    area: 'unstaged',
    submodule: { commitChanged: false, trackedChanges: false, untrackedChanges: false, ...changes }
  }
}

describe('finished agent team worktree removal', () => {
  it('forces past the files the seats left untracked and edits inside submodules', () => {
    expect(finishedWorktreeRemoval(status([untracked('findings.json')]))).toEqual({ force: true })
    expect(finishedWorktreeRemoval(status([]))).toEqual({ force: true })
    const rebuilt = submodule('web/src/@fuse', { trackedChanges: true, untrackedChanges: true })
    expect(finishedWorktreeRemoval(status([rebuilt]))).toEqual({ force: true })
  })

  it('keeps a worktree whose submodule points at a commit the parent did not record', () => {
    const moved = submodule('web/src/@fuse', { commitChanged: true })
    expect(finishedWorktreeRemoval(status([moved]))).toEqual({
      kept: 'uncommitted changes (web/src/@fuse (submodule commit))'
    })
  })

  it('keeps a worktree with uncommitted edits or unpushed commits', () => {
    const edited = status([
      untracked('findings.json'),
      { path: 'src/app.ts', status: 'modified', area: 'unstaged' }
    ])
    expect(finishedWorktreeRemoval(edited)).toEqual({ kept: 'uncommitted changes (src/app.ts)' })
    expect(finishedWorktreeRemoval(status([untracked('findings.json')], 2))).toEqual({
      kept: '2 commit(s) not pushed to origin/32-fix'
    })
  })

  it("leaves Orca's clean check in charge when the status cannot be read", () => {
    expect(finishedWorktreeRemoval(null)).toEqual({ force: false })
    expect(finishedWorktreeRemoval({ ...status([]), readError: 'boom' })).toEqual({ force: false })
  })
})
