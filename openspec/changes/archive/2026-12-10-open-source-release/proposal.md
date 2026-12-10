# Proposal

## Why

Explore+ is about to be pushed to a public GitHub repository for the first time. The history so far is a long run of working commits, some of which named a model before it was scrubbed, and the repository has nothing that tells a stranger how to contribute, how to report a security problem, or what is checked before a change is merged.

## What Changes

- The repository is tidied before it is published: every tracked file is searched for anything that identifies a tenant, the package says where the project lives, and all checks pass.
- The history is collapsed to one commit, `init`, on `main`, with the owner as its only author.
- Files for contributors are added: a contributing guide, a security policy, a pull request template, issue forms and a code owners file.
- A workflow checks every pull request: lint, the type check, the unit tests, the documentation build and the browser tests. It has no secrets and a read-only token, so a pull request from a fork is safe to run.
- The rules for `main` are written down as a ruleset file that GitHub can import: nobody but the owner changes `main` directly, everyone else opens a pull request, and a contributor who is not a collaborator can only do that from a fork.
- Pushing, the repository's settings and importing the ruleset wait for the owner. They are listed as tasks and not done here.

## Capabilities

### New Capabilities
- `repository`: how the repository is published and kept: what its history and tracked files may contain, how a contribution reaches `main`, what is checked on the way, and how a security problem is reported.

### Modified Capabilities

None. What the app and the documentation site do is specified in the `explore-plus-poc` and `docs-site` changes.

## Impact

- **New files**: `CONTRIBUTING.md`, `SECURITY.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/`, `.github/CODEOWNERS`, `.github/workflows/ci.yml`, `.github/rulesets/main.json`.
- **Changed files**: `package.json` (where the project lives), `README.md` (links to the two new guides).
- **History**: every earlier commit is replaced by one. The earlier branches stay on the owner's machine and are not pushed.
- **Out of scope**: a code of conduct, automatic dependency updates, releases and a changelog.
