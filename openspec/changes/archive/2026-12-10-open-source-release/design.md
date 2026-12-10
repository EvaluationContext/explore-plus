# Design

## Context

- The GitHub repository `EvaluationContext/explore-plus` exists, is public and is empty. It belongs to a user account, not an organisation.
- The work so far is on the branch `explore-plus-poc`. A second branch, `pro-workspace`, lives in its own worktree and carries one commit for the owner's own deployment.
- The documentation workflow deploys to GitHub Pages on a push to `main`.
- Tenant ids were scrubbed from the history once already. Collapsing the history removes what that pass left: a model's name in old commit messages.

## Goals / Non-Goals

**Goals:**
- A first public commit that holds the project as it is and nothing about how it got there.
- A stranger can find out how to contribute and can only do so in a way the owner reviews.
- Code from a fork never runs with a token that can write to the repository.

**Non-Goals:**
- Changing the repository's settings or pushing. Both wait for the owner.
- A code of conduct, automatic dependency updates or a release process.

## Decisions

1. **One commit on a new `main`, made from the working tree.** `main` is created with no parent and one commit, `init`, authored by the owner, with no trailer. The earlier branches are not pushed. They were left on the owner's machine as a way back, and once `main` was public the owner had them deleted; a bundle of both, inside `.git`, is the way back now. Alternative considered: rewriting the existing branch. Rejected because a new branch leaves the old one untouched until the owner deletes it.

2. **Only the owner changes `main` directly.** A ruleset on the default branch requires a pull request and a passing check, and blocks force pushes and deletion. The repository admin role bypasses it, which on a user-owned repository is the owner. Someone who is not a collaborator cannot push a branch to the repository at all, so their only route is a pull request from a fork. No collaborators are added.

3. **The ruleset is a file in the repository.** `.github/rulesets/main.json` is in the form GitHub imports and exports, so the rule is reviewed like code and applied by the owner in one step. Alternative considered: a script of API calls. Rejected because a script that changes settings is a thing to maintain and to trust.

4. **Pull requests are checked by a workflow with no secrets.** `ci.yml` runs on `pull_request`, never `pull_request_target`, with a read-only token. It runs lint, the type check, the unit tests, the documentation build with the demo, and the browser tests. Only `docs.yml` can deploy, and only from `main`.

5. **The browser tests became a required check once they had passed on a runner.** They use the Edge installed on the runner. The `check` job was required from the start. The first run of the browser tests there failed three of them, which found two faults in the app that a faster machine and its fonts had hidden; with those fixed the tests passed on a runner and `e2e` was added to the required checks.

6. **The type check stands in for the app build.** The deployed app's build reads a deployment's env file, which a runner does not have. The workflow runs `tsc -b`, and builds the demo, which reads no env file.

7. **Security problems go through GitHub's private reporting.** `SECURITY.md` points to it, so no email address is published. It has to be turned on in the repository's settings.

## Risks / Trade-offs

- **The `pro-workspace` branch no longer shares history with `main`.** Its one commit of its own has to be brought across by hand, for example with a cherry-pick onto a branch made from the new `main`.
- **The first push triggers the documentation workflow.** It fails unless the repository's Pages source is already "GitHub Actions". It can be run again by hand afterwards.
- **The ruleset is not active until the owner imports it.** Until then nothing but GitHub's defaults protects `main`. On a repository with no collaborators that is still only the owner.
- **The commit's author is the address in the owner's git settings.** It becomes public with the push and can be changed before it. It was pushed under a work address first and re-authored the next day under the account's GitHub no-reply address; the first commit can still be fetched from GitHub by its id until GitHub clears it.
