# What Orca ITG has that Orca does not

Orca ITG is upstream Orca plus the changes below. Release notes list only what changed since the
previous ITG release; this page is the full picture. Update it whenever a change lands in, or leaves,
the fork's `main` or a beta branch, and when an upstream PR moves.

Last reviewed: 2026-12-01 (Orca ITG v1.4.284-itg.0, beta v1.4.284-itg.0.beta.4).

## Proposed to upstream, waiting for review

Each feature lives on its own `toni03/*` branch, is opened as a PR to `stablyai/orca` and is merged
into the fork's `main` meanwhile. "Waiting since" is the last date we were waiting on a maintainer:
none of these PRs has had a maintainer review yet.

| Change                                                          | Upstream PR                                           | Issue                                                   | In Orca ITG since | Waiting since                          | Status                                                                                                             |
| --------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- | ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Quick tasks panel in the right sidebar for the active workspace | [#32875](https://github.com/stablyai/orca/pull/32875) | [#32870](https://github.com/stablyai/orca/issues/32870) | 2026-10-27        | Not requested: the PR is still a draft | Draft, last push 2026-11-03. Mark it ready for review to start the wait.                                           |
| Hide task sources that are not connected                        | [#32873](https://github.com/stablyai/orca/pull/32873) | [#32869](https://github.com/stablyai/orca/issues/32869) | 2026-11-03        | 2026-10-23                             | Open, no maintainer review. Bot review comments answered; last push 2026-11-04.                                    |
| Scan plain subfolders of an enclosing repo for nested repos     | [#32872](https://github.com/stablyai/orca/pull/32872) | [#32868](https://github.com/stablyai/orca/issues/32868) | 2026-10-27        | 2026-10-23                             | Open, no maintainer review. On the issue a maintainer said on 2026-10-25 they were looking into it; nothing since. |

Related fix only in Orca ITG: `fix(project-groups): let Git decide repo membership before scanning
plain subfolders` (03f95cbd389, 2026-11-06) follows up the nested-repo scan on `main` but is not on
the PR branch.

## In beta, not yet proposed upstream

Built on `feature/agent-team-bots` and shipped only in the `beta/agent-team-bots` prereleases
(latest v1.4.284-itg.0.beta.4). It has no upstream PR yet.

- **Agent teams.** A Team view where issues from several projects run through team steps (build,
  check) on seats, each a Claude or Codex session in its own worktree, coordinated by a Manager bot.
  It includes the `orca team` CLI, per-team settings, seat pause, project locking (shared, exclusive
  per team or per project), dependencies between issues, "Needs you" items for the user, and seats
  that keep their session across an issue's review rounds.

## Only in Orca ITG

These changes exist only for the fork's own build and are not meant for upstream.

| Change                                                                                                                                                                                                                                                                                                                | Since                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Fork release distribution: the app updates from this repository's releases, uses the Orca ITG name for shortcuts and installers, offers only the Stable channel and turns off the onorca.dev changelog and update nudges. See [itg-windows-release.md](./itg-windows-release.md#how-the-build-differs-from-upstream). | 2026-10-27                           |
| Beta prereleases of feature branches, listed in the Stable build picker (Settings → General → Updates, Alt+click) but never offered by the updater.                                                                                                                                                                   | 2026-11-08                           |
| ITG release workflow: Windows installer plus Linux x64 AppImage, deb and rpm in one release, with release notes that list the ITG changes.                                                                                                                                                                            | Windows 2026-10-27, Linux 2026-11-30 |
| Daily automations: upstream sync and release, and a read-only project status report.                                                                                                                                                                                                                                  | 2026-10-27                           |
| Development tooling: `check:changed` runs one heavy check at a time with `--maxWorkers`, and a script stops orphaned check processes.                                                                                                                                                                                 | 2026-10-30                           |
| A higher mobile web bundle budget (11.125 MiB) for the fork's extra code.                                                                                                                                                                                                                                             | 2026-11-26                           |

Fixes that only adapt ITG code to upstream module moves after a sync are left out.
