# Proposal

## Why

A security review on 2026-12-10 found that the workflow that publishes the documentation site installs the project's packages in the same job that holds the right to publish. A package that ran code while it was being installed would run with that right. The same review found that three of the actions the workflows use are named by a tag, which its owner can move, and not by a commit.

## What Changes

- The documentation workflow is split in two jobs. The first builds the site and the demo with a token that can only read. The second publishes what the first built, and runs nothing from the repository or from a package.
- Every action in both workflows is named by its commit, with the version in a comment beside it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `repository`: adds a requirement that a workflow job holds only the rights its own steps need, and that actions are named by commit.

## Impact

- **Changed files**: `.github/workflows/docs.yml`, `.github/workflows/ci.yml`.
- **Behaviour**: none for a visitor or a contributor. The site is built and published as before.
- **Out of scope**: the open Dependabot alerts, which are for a change of their own, and automatic updates of the pinned actions.
