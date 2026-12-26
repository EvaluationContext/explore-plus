# Proposal

## Why

Versions 0.1.0 to 0.3.0 were tagged by hand and none was published as a GitHub release, so nobody watching the repository was told about them. Nothing checks that a tag matches the version in `package.json`, or that the checks passed on the tagged commit.

## What Changes

- A workflow publishes a GitHub release when the owner pushes a version tag. Its notes are the version's changelog entry.
- It publishes nothing when the commit is not on `main`, the checks have not passed on it, or the tag, `package.json`, the lockfile and the changelog do not agree.
- The unit tests fail when a connector is staged or committed in `rayfin/rayfin.yml`. A release needs them to have passed, so every version ships with none.
- The contributing guide says how to release, and what to do about a bad version.
- The changelog's rule changes: the pull request that makes a version may link its heading to the release, because the release follows the merge.
- The pull request template asks how the change was verified. `AGENTS.md` says what the project is, what never to do, the commands and what to read first, and Claude Code loads it through `CLAUDE.md`. It no longer names two Rayfin files that are not in the repository.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `repository`: adds a requirement for how a version is released.
- `model-connection`: the tests also catch a connector about to be committed.
- `docs-site`: changes when a changelog heading may link to a release.

## Impact

- **New files**: `.github/workflows/release.yml`, `scripts/release-notes.mjs` and its test, `CLAUDE.md`.
- **Changed files**: `scripts/no-tenant-ids.spec.mjs`, `CONTRIBUTING.md`, `AGENTS.md`, `.github/PULL_REQUEST_TEMPLATE.md`.
- **Out of scope**: releases for 0.1.0 to 0.3.0, nightly versions, and any change to the app.
