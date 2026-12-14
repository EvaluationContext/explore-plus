---
description: How the Explore+ repository is laid out, how a change is tested, and how this site and its demo are built
tags:
  - code
  - docs
---

# Contributing

How to run Explore+ on your machine, how it works, where things are in the repository, how a change is checked, and how this site is built.

## Run It

```bash
npm install
npm run dev
```

This starts the app in fixture mode, on made-up semantic models, with no Fabric tenant. You need Node.js 22 or later. [Local Development](../local-development.md) covers fixture mode and its switches.

## How It Works

Explore+ is a single-page app in React and TypeScript, built with Vite. The interface is [Fluent UI](https://react.fluentui.dev/), the editor is [Monaco](https://microsoft.github.io/monaco-editor/), charts are drawn with [Vega-Lite](https://vega.github.io/vega-lite/) and workbooks are written with [ExcelJS](https://github.com/exceljs/exceljs).

[Rayfin](https://rayfin.ai/docs) hosts it as a Fabric App and signs the viewer in. Each registered semantic model is a Rayfin `fabric-semanticmodel` connector, which runs a DAX query as the signed-in viewer through the [Execute Queries REST API](https://learn.microsoft.com/en-us/rest/api/power-bi/datasets/execute-queries). The app has no backend code of its own and no database: saved queries are kept in the browser ([storage](../using/saved-queries.md#storage)).

Every call to a semantic model goes through the `ModelClient` interface in `src/model/types.ts`. The deployed app uses the Rayfin implementation, and `npm run dev` uses fixture mode's ([fixture mode](../local-development.md#fixture-mode)).

## Code

Code is grouped by capability, matching the specs.

| Folder | Covers |
|---|---|
| `src/model` | Registered models, running queries, metadata, model view |
| `src/builder` | Query builder, DAX generation, query measures |
| `src/editor` | DAX editor |
| `src/results` | Result grid, the result visual and the visual's own query |
| `src/queries` | Saved queries, versions, recent runs, tabs |
| `src/excel` | Export to Excel and opening a query from Excel |
| `src/layout` | Shell, ribbon, panes, view switcher |
| `rayfin/` | The app's Fabric configuration. Every id comes from `rayfin/models.yml` and `rayfin/.env`, which git ignores. |

## Check a Change

```bash
npm test        # unit tests (Vitest)
npm run e2e     # browser tests (Playwright), run against fixture mode
npm run lint
```

All three run with no Fabric tenant ([local development](../local-development.md)). The browser tests use the Microsoft Edge already installed on your machine, so there is no browser download.

## Specs and Notes

| Read | For |
|---|---|
| [`openspec/specs/`](https://github.com/EvaluationContext/explore-plus/tree/main/openspec/specs) | What the app, the demo, the site and the repository do, as requirements with scenarios. |
| [`openspec/changes/archive/`](https://github.com/EvaluationContext/explore-plus/tree/main/openspec/changes/archive) | The changes those requirements came from, each with its design decisions and their reasons. |
| [`design/mockup.html`](https://github.com/EvaluationContext/explore-plus/blob/main/design/mockup.html) | The agreed design. |
| [`docs/feasibility.md`](https://github.com/EvaluationContext/explore-plus/blob/main/docs/feasibility.md) | What a Fabric App can and cannot do for this, and the spike results. |
| [`docs/saved-queries.md`](https://github.com/EvaluationContext/explore-plus/blob/main/docs/saved-queries.md) | What is stored for saved queries, and the order the store writes it in. |
| [`docs/scenario-checklist.md`](https://github.com/EvaluationContext/explore-plus/blob/main/docs/scenario-checklist.md) | What still needs checking in a deployed app. |

The last three are in the repository and not on this site.

## This Site

The site is built with [Zensical](https://zensical.org) from `docs/`. The demo on the [Try it](../try-it.md) page is built separately, afterwards, because the Zensical build empties `site/`.

```bash
pip install -r requirements-docs.txt
npm run docs:build     # the pages into site/, then the demo into site/demo
```

`zensical serve` previews the pages and empties `site/` when it starts, the demo with it. Run `npm run build:demo` once the preview is up to get the demo back; until then the Try it page says it has not been built. The demo is the app in fixture mode: it reads no env file and connects to nothing.

`npm run docs:screenshots` retakes every picture in `docs/assets/screenshots/`. It runs `scripts/docs-screenshots.mjs`, which starts the app set up as the demo is and drives it in the installed Edge.
Look at each picture before committing it.

| Path | What it is |
|---|---|
| `zensical.toml` | Navigation, theme and the address the site is published at. |
| `overrides/home.html`, `overrides/demo.html` | The home page and the Try it page. |
| `docs/assets/` | Styles, screenshots taken from the demo, and the link preview image. |
| `overrides/.icons/explore/` | The Explore+ mark. |
| `.github/workflows/docs.yml` | Builds both and publishes to GitHub Pages on a push to `main`. |

## Invariants

- Nothing tenant-specific is committed, in the code or on this site. `npm test` fails on a workspace or model id in a tracked file, or in a new file git does not ignore, and names the file and the line.
- The app only reads: it runs DAX queries as the signed-in viewer.
- Query text leaves Fabric in one place only, the Format command, after the viewer agrees.
