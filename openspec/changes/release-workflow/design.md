# Design

## Context

- Explore+ is deployed from a clone, so a version is a commit and there is nothing to build for a release.
- Every push to `main` publishes the site with the demo, so the demo already shows what the next version will be.

## Decisions

1. **A tag starts the release.** The owner chooses the commit that was tried, and pushing the tag is the decision to publish. Alternative considered: a button that tags the newest commit. Rejected because that commit may not be the one that was tried.
2. **No nightly versions.** The demo is the candidate. A nightly would be a second name for the same commit.
3. **The notes come from the changelog.** It is written for viewers and already has one entry per version. The site's icons are removed and links to pages become full addresses, because GitHub shows neither. Alternative considered: GitHub's generated notes. Rejected because they list pull requests, not what a viewer can do.
4. **Two jobs.** The one that runs a script from the repository can only read. The one that can publish runs nothing from the repository.
5. **The heading links to the release from the release pull request on.** The link leads nowhere between the merge and the tag. Alternative considered: a second pull request after each release. Rejected as work that would be forgotten.

## Risks / Trade-offs

- **The workflow cannot be tried without publishing.** Its commands were run by hand against real commits. The first real tag is its first full run.
- **A tag that is refused stays in the repository.** The owner deletes it before trying again, which is safe because nothing was published under it.
