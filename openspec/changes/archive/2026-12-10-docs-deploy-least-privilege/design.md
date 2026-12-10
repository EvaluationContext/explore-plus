# Design

## Context

- `docs.yml` has one job, `deploy`. It runs `pip install`, `zensical build`, `npm ci` and `npm run build:demo`, then uploads and publishes the site. The workflow gives that job `pages: write` and `id-token: write`.
- `ci.yml` already runs with `contents: read` only.
- `actions/upload-pages-artifact` and `actions/deploy-pages` are named by commit. `actions/checkout`, `actions/setup-node` and `actions/setup-python` are named by tag.

## Goals / Non-Goals

**Goals:**
- Code from a package or from the repository never runs in a job that can publish the site.
- The actions that run are the ones that were reviewed.

**Non-Goals:**
- Changing what is built or when.
- Keeping the pinned commits up to date automatically.

## Decisions

1. **Two jobs, `build` and `deploy`.** `build` checks out the repository, builds the site and the demo and uploads the Pages artifact. `deploy` needs `build` and only publishes that artifact. Alternative considered: keeping one job and passing `--ignore-scripts` to `npm ci`. Rejected because the builds themselves run code from packages, so the job would still hold the right while that code runs.

2. **The rights are given per job.** The workflow keeps `contents: read`. Only `deploy` is given `pages: write` and `id-token: write`, and only `deploy` names the `github-pages` environment.

3. **Actions are named by commit, with the version in a comment.** The commit is the one the tag points at on the day of the change. Alternative considered: leaving GitHub's own actions on tags. Rejected because a moved tag would run without anyone having looked.

## Risks / Trade-offs

- **A pinned action gets no fixes until someone moves the pin.** The comment beside each commit names the version, so an update is one line.
- **The split can only be proven on GitHub.** The workflow runs on a push to `main` that touches it, so the first push shows whether the site is still published.
