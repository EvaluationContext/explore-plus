# Explore+

A Fabric App for exploring Power BI semantic models with DAX: a query builder, a DAX editor, results and Excel export. React, TypeScript and Vite, hosted by Rayfin. It has no backend code and no database.

## Never

- **Commit anything that identifies a tenant.** No workspace, model, tenant or app ids, hosted addresses, or real workspace or model names, anywhere in the repository. It is public.
- **Commit a connector.** `connectors: []` in `rayfin/rayfin.yml` stays empty in every commit and release. The owner's checkout has local connectors there, for testing against a tenant. Leave them in place, and stage files by name, never with `git add .` or `git commit -a`.
- **Write to a semantic model.** The app only reads.
- **Send query text out of Fabric**, except in the Format command, after the viewer agrees.
- **Deploy without the owner's go-ahead**, or pass `--yes` to `rayfin up`.

## Commands

| Command | For |
|---|---|
| `npm run dev` | The app in fixture mode, on made-up data. No tenant needed |
| `npm test` | Unit tests. Add a path to run one file |
| `npm run e2e` | Browser tests, in the installed Microsoft Edge |
| `npm run lint` and `npx tsc -b` | Lint and types |
| `npm run docs:build` | The site and the demo. Needs `pip install -r requirements-docs.txt` |

## Read First

| Working on | Read |
|---|---|
| Any change in behaviour | The spec under `openspec/specs/` for that area, and `openspec/config.yaml`. A new piece of work gets its own change first |
| Where code lives, invariants, the site | `docs/contributing/index.md` |
| Running without a tenant, simulated failures | `docs/local-development.md` |
| What a Fabric App can and cannot do | `docs/feasibility.md`, `docs/reference/limits.md` |
| Saved queries and storage | `docs/saved-queries.md` |
| Models and connectors | `docs/get-started/models.md` |
| Look and layout | `design/mockup.html` |
| Pull requests, dependencies, releases | `CONTRIBUTING.md` |

## Before Calling It Done

- The task works in the running app, and `npm run e2e` passes. Fixture mode does not evaluate DAX, sign in or open Excel, so say when a change still needs checking in a deployed app. `docs/scenario-checklist.md` lists those checks.
- The spec, the docs page and the newest changelog entry still say what is true.
- Few tests: one per behaviour someone depends on.

## Rayfin

Rayfin docs are version-locked to the packages installed in this project.
Run `rayfin docs ...` from the project root so the CLI reads this project's `node_modules`.
If `rayfin` is not on `PATH`, use `npx -y @microsoft/rayfin-cli docs ...` from the project root.

Use `rayfin docs discover <topic>` when installed docs do not cover the task.

Generated sign-in code must catch errors from every sign-in call, both on page load and on button click, and display `error.message` to the user.
Never swallow sign-in errors with an empty `catch` or by only calling `setUser(null)`.
