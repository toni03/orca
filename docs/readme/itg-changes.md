# What Orca ITG has that Orca does not

The features Orca ITG adds over upstream Orca. Release notes list only what changed since the
previous ITG release; this page is the full picture. Update it whenever a feature lands in, or
leaves, the fork's `main` or a beta branch, and when an upstream PR moves.

Last reviewed: 2026-12-01 (Orca ITG v1.4.284-itg.0, beta v1.4.284-itg.0.beta.4).

## New features in Orca ITG

| Feature                                                                                                                                          | In Orca ITG since | Upstream PR                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ----------------------------------------------------- |
| Quick tasks panel in the right sidebar: the tasks of the active workspace, one click away.                                                       | 2026-10-27        | [#32875](https://github.com/stablyai/orca/pull/32875) |
| Task sources that are not connected are hidden from Tasks.                                                                                       | 2026-11-03        | [#32873](https://github.com/stablyai/orca/pull/32873) |
| Adding a plain folder inside a git repo registers the repos nested in it, not the enclosing repo.                                                | 2026-10-27        | [#32872](https://github.com/stablyai/orca/pull/32872) |
| Beta builds of feature branches can be installed from the build picker (Settings → General → Updates, Alt+click); the updater never offers them. | 2026-11-08        | Fork only                                             |

## In beta

Shipped only in the `beta/agent-team-bots` prereleases (latest v1.4.284-itg.0.beta.4), from
`feature/agent-team-bots`. Not yet proposed upstream.

- **Agent teams.** A Team view where issues from several projects run through team steps (build,
  check) on seats, each a Claude or Codex session in its own worktree, coordinated by a Manager bot.
  It includes the `orca team` CLI, per-team settings, seat pause, project locking (shared, exclusive
  per team or per project), dependencies between issues, "Needs you" items for the user, and seats
  that keep their session across an issue's review rounds. A project group can be worked as one
  project: each issue gets a worktree in every repo on one branch and a merge request in each repo it
  changes. Only the tracker repo's merge request closes the issue, the others relate to it, and the
  board shows each repo's merge request with its state; the issue counts as merged once all are.

## Requests to upstream

Open PRs first, then drafts. "Waiting since" is the date since which we have been waiting on a
maintainer; none of these PRs has had a maintainer review yet.

| Upstream PR                                           | Issue                                                   | Feature                                      | Waiting since | Status                                                                                                                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [#32872](https://github.com/stablyai/orca/pull/32872) | [#32868](https://github.com/stablyai/orca/issues/32868) | Nested repos inside a plain folder of a repo | 2026-10-23    | Open, no maintainer review. On the issue a maintainer said on 2026-10-25 they were looking into it; nothing since. Orca ITG also has a follow-up fix (03f95cbd389) that is not on the PR branch. |
| [#32873](https://github.com/stablyai/orca/pull/32873) | [#32869](https://github.com/stablyai/orca/issues/32869) | Hide task sources that are not connected     | 2026-10-23    | Open, no maintainer review. Bot review comments answered; last push 2026-11-04.                                                                                                                  |
| [#32875](https://github.com/stablyai/orca/pull/32875) | [#32870](https://github.com/stablyai/orca/issues/32870) | Quick tasks panel in the right sidebar       | Not requested | Draft, last push 2026-11-03. Mark it ready for review to start the wait.                                                                                                                         |
