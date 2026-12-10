# Design

## Context

- The site is built with Zensical from `docs/`, with its navigation in `zensical.toml`. The build runs with `--strict`, so a link to a page or heading that does not exist stops it.
- Explore+ is not published as a package. It is deployed from a clone of the repository, so a version is a state of `main`.
- The repository has no tags and no releases. Its history starts from one commit.

## Goals / Non-Goals

**Goals:**
- A reader can see what a version holds without reading every page.
- The page says nothing that is not true: no release is named that does not exist, and what has not been confirmed in a deployed app is not presented as confirmed.

**Non-Goals:**
- A release process, or entries written by a tool.
- A history of the work before the repository was public.

## Decisions

1. **One entry per version, in the owner's house format.** A heading with the version and the month, a line of links, a paragraph on what the version is, then a few headed lists. Each item starts with an icon and a statement in bold, says the rest in a sentence or two, and ends with a link to the page that covers it. Alternative considered: a list of commits. Rejected because a reader wants to know what the app does, not how it was built.

2. **The first entry is 0.1.0 and holds everything.** The work before publication is one entry, so the page says what Explore+ is. Later entries say what changed.

3. **A version is linked to its GitHub release only when the release exists.** The owner publishes releases. Until 0.1.0 is published its heading is plain text, and the entry says it has not been tagged.

4. **The Changelog is the last tab, and one page.** It has no section index, because there is nothing under it.

5. **The version lives in `package.json`.** It is the one place a clone can be asked which version it is.

## Risks / Trade-offs

- **The entry repeats, briefly, what other pages say.** The site's rule is that an explanation lives on one page. Each item is therefore one or two sentences and a link, and the detail stays where it was.
- **The entry can go stale.** A change to the app that a reader would notice has to add to the newest entry, or start a new one. The contributing guide's checks do not catch this.
