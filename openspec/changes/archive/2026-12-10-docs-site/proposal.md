# Proposal

## Why

Explore+ is meant to be picked up, forked and deployed by other people, and today the only way to learn what it does is to read the README or deploy it to a Fabric tenant. A documentation site with a version of the app that runs in the browser lets someone see how it works before they have a workspace, a model or a deployment.

## What Changes

- A documentation site for Explore+, built with Zensical from `docs/` and published to GitHub Pages under `evaluationcontext.com`.
- The site is designed, not default: a designed home page, navigation in tabs and sections with index pages, a logo, favicon and social card, light and dark palettes, and consistent page openings.
- The text is minimal and simple: each page says what a reader needs to do the thing, and no more. There is no "Why" page.
- An interactive demo of the app is part of the site. It runs on made-up models and data in the browser, keeps saved queries in the browser, and connects to nothing: not to Fabric, not to a semantic model, not to DAX Formatter.
- A demo build of the app (`npm run build:demo`) that reads no env file, so nothing from a deployment can be in it, and that the site's workflow builds after the pages.
- Nothing tenant-specific appears on the site: no ids, no hosted app address, no real workspace or model names.

## Capabilities

### New Capabilities
- `docs-site`: the documentation site: what it contains, how it is structured and written, and how it is built and published.
- `app-demo`: the interactive demo of the app that the site embeds: what it runs on, what it must not connect to, and how it is built.

### Modified Capabilities

None. The app's own behaviour is specified in the `explore-plus-poc` change, which is still open. The switch that turns Format off for a build is specified there, under `dax-editor`; this change only requires that the demo is built with it off.

## Impact

- **New files**: `zensical.toml`, `overrides/`, `requirements-docs.txt`, `.github/workflows/docs.yml`, pages and assets under `docs/`.
- **Changed files**: `vite.config.ts` and `package.json` (the demo build), `README.md` (a link to the site), `.gitignore` (the built site).
- **Existing docs**: the deployment guide becomes the Get started section (`docs/get-started/`: installing in Fabric and registering semantic models). `docs/local-development.md`, `docs/shortcuts.md`, `docs/saved-queries.md` and `docs/feasibility.md` are moved, shortened or left out of the site to fit its structure. `docs/scenario-checklist.md` is not part of the site.
- **Hosting**: the site is served at `https://evaluationcontext.com/<repository name>/`. The repository is `EvaluationContext/explore-plus`; it has not been pushed to GitHub yet.
- **Out of scope**: a changelog (there is no release yet), versioned docs, analytics, and any change to what the app does when deployed.
