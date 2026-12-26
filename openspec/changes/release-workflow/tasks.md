# Tasks

## 1. The release

- [x] 1.1 Write `scripts/release-notes.mjs`; verify with one unit test, and by running it for 0.3.0 and opening each link in what it prints
- [x] 1.2 Write `.github/workflows/release.yml`; verify it with a workflow linter, and run its commands against a commit that passed the checks and one that is not on `main`
- [x] 1.3 Say how to release in `CONTRIBUTING.md`; verify each step against the workflows
- [x] 1.4 Fail the unit tests on a staged or committed connector; verify they pass with connectors only on disk and fail when the file is staged
- [ ] 1.5 Release the next version with it; verify the release is on GitHub with the right notes and commit

## 2. Working on the repository

- [x] 2.1 Rewrite `AGENTS.md`, import it from `CLAUDE.md` and add the question to the pull request template; verify every file and command they name exists
