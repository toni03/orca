# Orca ITG releases (Windows and Linux)

Orca ITG is this fork's build of Orca for the ITG team: upstream Orca plus the ITG changes merged into
the fork's `main`. It installs over the official Orca (same app identity and user data) and then
updates itself from this repository's GitHub Releases instead of `stablyai/orca`.

## Versions

Each release is `v<upstream>-itg.<n>`: `v1.4.242-itg.0` is the first ITG build over upstream 1.4.242,
`v1.4.242-itg.1` the next one. The updater parses tags as semver, so a fourth numeric component such
as `v1.4.242.0` is not usable.

## Cutting a release

1. Bring `main` up to date with upstream and merge the ITG branches into it.
2. Run **Actions → ITG Release → Run workflow** (file `itg-release-windows.yml`; the name stays
   because the sync automation dispatches it by file). The defaults build `main`, take the latest
   upstream stable release as the base, and pick the next free `-itg.<n>`.
3. The workflow creates a draft, then builds Windows and Linux x64 in parallel into it:
   - Windows: `orca-itg-windows-setup.exe`, its blockmap and `latest.yml`.
   - Linux: `orca-linux.AppImage` with `latest-linux.yml` (the AppImage updates itself), plus
     `orca-ide_<version>_amd64.deb` and `orca-ide-<version>.x86_64.rpm`, installed by hand.

   It checks every file and both manifests, then publishes the release as Latest. If either platform
   fails, the release stays a draft.

The release notes come from `config/scripts/itg-release-notes.sh`: a link to the upstream release
notes of the base version, then the ITG changes on `main` that upstream does not have and that came
after the previous ITG release (the first release lists them all; a release with none is just the
upstream upgrade). Feature branches are listed by their upstream PR; ITG-only branches by their
commit subjects, leaving out `ci`, `build` and `chore` commits. The full list of what Orca ITG has
over Orca, with the state of each upstream PR, is in [itg-changes.md](./itg-changes.md).

### Daily upstream sync

An Orca automation (Automations in the sidebar, "ITG upstream sync") runs every day at 06:00
Europe/Madrid. Its precheck runs `config/scripts/itg-upstream-release-pending.mjs` from the local
`main` branch (`git show main:<script> | node --input-type=module - toni03/orca`, so it works whatever
the main checkout has open) and skips the run unless `stablyai/orca` has a stable release newer than the base of the fork's latest release.
When there is one, a Claude session follows [`itg-upstream-sync-prompt.md`](./itg-upstream-sync-prompt.md):
it merges upstream `main` into the fork's `main` on the worktree's `auto/itg-upstream-sync` branch,
runs `pnpm check:changed`, pushes, runs the release workflow and checks the published release. It
stops without pushing when a conflict or a check failure needs a person. Orca must be running on the
machine that owns the automation; missed runs start when Orca opens within the grace window.

Both automations run `check:changed` with `--maxWorkers=1`, which on the fork runs one heavy check
(typecheck, tests, type-aware quality) at a time. Upstream PR branches lack that change, so the PR
review runs them through `config/scripts/itg-check-changed-sequential.mjs`, which patches it into a
git-ignored copy of the branch's script. Before and after each `check:changed`, both automations run
`config/scripts/itg-stale-check-processes.mjs --kill`.
Windows does not stop a process's children with it, so a check whose agent shell ended (session
closed, or stopped for low memory) keeps its `bun`, `tsgolint` and `tsc` workers running. The script
stops only those trees whose launching shell is gone; agent TypeScript servers with a live session
are left alone. As their last command, both automations run it with `--session --kill`, which stops
the heavy workers of their own session (its TypeScript server and any check still running), so a
finished run leaves nothing behind.

Only the `itg-*` workflows run in the fork. The upstream ones fail here (they need upstream secrets
and runners) and burn Actions minutes, so they are disabled, and each sync disables any that a merge
adds.

### Daily project status

A second automation, "ITG project status", runs every day at 07:30 Europe/Madrid with no precheck.
A Claude session follows [`itg-project-status-prompt.md`](./itg-project-status-prompt.md) and
reports, read-only, the open `stablyai/orca` PRs by `toni03` (review, checks, conflicts, unresolved
threads, commits missing from Orca ITG), the open feature branches and the repository's worktrees.
Each item is classified into a fixed list of scenarios with the action it needs and whether a
person or an on-demand session should do it (Automations → ITG project status → run history). Each
run first resets its own worktree to a clean `auto/itg-pr-review` on `fork/main` (reporting what it
discarded); beyond that it only fetches and never merges, pushes, comments or runs checks.

Download links for the team: `https://github.com/<owner>/<repo>/releases/latest/download/orca-itg-windows-setup.exe`
and `https://github.com/<owner>/<repo>/releases/latest/download/orca-linux.AppImage`.

## How the build differs from upstream

The workflow sets three variables read by `config/release-distribution.cjs`:

- `ORCA_RELEASE_REPOSITORY` (`owner/repo`): the publish target and the updater feed baked into the app.
- `ORCA_RELEASE_DISPLAY_NAME` (`Orca ITG`): shortcut, uninstaller and installer file names.
- `ORCA_RELEASE_VERSION_TAG` (`itg`): the app treats `<upstream>-itg.<n>` as a stable release, so
  update checks and the build picker (Settings → General → Updates, Alt+click) use this repository's
  releases.

In a fork build the release channel picker offers only Stable (the RC and dev channels live in
upstream repositories), and the onorca.dev changelog and update nudges are off. Agent state rules
still come from `stablyai/orca`.

With a repository other than `stablyai/orca` the installer is unsigned (no SignPath), so Windows
SmartScreen warns on first install and the updater skips the publisher check. macOS and Linux builds
are not produced.
