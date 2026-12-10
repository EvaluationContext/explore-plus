# Proposal

## Why

The documentation site says what Explore+ does page by page, but nowhere says what a version of it holds, or what changed between one version and the next. The repository is public and has no version number: `package.json` says `0.0.0`. Someone who deploys the app today cannot say which Explore+ they are running.

## What Changes

- The site gets a Changelog page, as its last tab. It has one entry per version, newest first. An entry is headed with the version and its month, says in a paragraph what the version is, and lists what it holds under a few headings, each item a short statement in bold with a link to the page that covers it.
- The first entry is `0.1.0`, the first public version. Everything built before the repository was published is folded into it.
- `package.json` carries that version.
- The version is not tagged or published as a GitHub release by this change. The owner does that. Until then the entry's heading is plain text and the entry says so.
- The README's list of the site's sections gains the Changelog.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `docs-site`: adds a requirement for the Changelog page, and adds the page to the sections the navigation shows.

## Impact

- **New files**: `docs/changelog.md`.
- **Changed files**: `zensical.toml` (navigation), `package.json` and `package-lock.json` (version), `README.md` (one link).
- **Out of scope**: tagging `0.1.0`, publishing a GitHub release, and any automation that writes entries.
