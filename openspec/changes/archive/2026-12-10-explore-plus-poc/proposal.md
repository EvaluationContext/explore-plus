# Proposal

## Why

Fabric's Explore item lets a user pick fields and see a matrix and a visual, but the query behind it cannot be seen, edited, saved with history, or sent to Excel and brought back. DAX Studio does most of that but is a desktop tool outside Fabric, which raises the third-party security concern Marco Russo pointed at in the comment that prompted this project. A Fabric App can run DAX as the signed-in user from inside Fabric, so Explore+ is a proof of concept that a query builder with an editable query, saved versions and an Excel round trip can live there.

The feasibility work (`docs/feasibility.md`) and the agreed design (`design/mockup.html`, wireframe notes 1 to 13) are done. This change turns them into the first working app.

## What Changes

- A new Fabric App, Explore+, built with the Rayfin SDK. Nothing exists yet, so everything here is new.
- A model picker over the semantic models the app owner has registered as connectors, with models the viewer cannot query shown as unavailable.
- Model metadata (tables, columns, measures, relationships) loaded through DAX `INFO.VIEW` functions, shown in a Data pane and a Power BI-style model view.
- A query builder shaped like DAX Studio's (columns and measures, filters, query measures, sort) that generates the DAX and stays in sync with it until the DAX is edited by hand.
- Define Measure, Define Dependent Measures and Define and Expand Measure.
- A Monaco DAX editor with completion, folding, find and regex replace, multi-cursor, line moves, text zoom and Format Query.
- Results as a grid with model format strings, sort and filter in place, the round-trip duration, and an optional visual (column, bar, line). The visual is specified in the `visual-query` change.
- Saved queries with rename, description, the five versions before the current one, and a list of recent runs, all per user.
- Export to clipboard, a static workbook, a workbook with a linked table and a workbook with a PivotTable on the model, plus opening a query back from Excel.
- A layout matched to Power BI and Fabric: Queries and Data panes on the left, ribbon on top, query tabs and a view switcher along the bottom.
- A local fixture mode so the app can be built and tested without a tenant. The work is local first: everything that can be built on fixtures is built before anything is deployed, then the platform spikes run against the deployed app and the features that depend on them are adjusted.

Out of scope for this change: choosing arbitrary models at runtime (pending the Fabric IQ spike), server timings and query plans, repeat-run benchmarking, query parameters, Performance Analyzer import, swap delimiters, shared or team queries, and saving a result as a Power BI report.

## Capabilities

### New Capabilities

- `model-connection`: choosing a registered semantic model, checking the viewer can query it, and running DAX against it with a row limit, a timeout and categorised errors.
- `model-metadata`: loading a model's tables, columns, measures and relationships, presenting them in the Data pane, and degrading when the viewer's permission hides them.
- `model-view`: the diagram of tables and relationships, with the objects the current query uses highlighted.
- `query-builder`: building a query from fields, filters, query-scoped measures and sort; generating DAX; and the in-sync, detached and re-attached states between builder and DAX.
- `dax-editor`: the code editor, covering completion, folding, find and replace, editing keys, text zoom and formatting.
- `query-results`: the result grid, value formatting, in-place sort and filter, and duration. The result visual has its own spec, `result-visual`, in the `visual-query` change.
- `saved-queries`: saving, renaming and describing queries, version history, recent runs, and open-query tabs.
- `excel-exchange`: sending a result or a query to Excel and reading a query back from an Excel file.
- `workspace-layout`: the panes, ribbon, view switcher and their collapse and split behaviour.

### Modified Capabilities

None. There are no existing specs.

## Impact

- **New code**: the whole app. A Rayfin project (React, Vite, TypeScript) at the repo root, alongside the existing `design/` and `docs/` folders.
- **Fabric**: one Fabric App item in the target workspace, an app database for saved queries, and one `fabric-semanticmodel` connector per registered model. Requires the tenant settings "Fabric Apps" and "Semantic Model Execute Queries REST API". No Rayfin Functions and no file storage, so a Pro workspace is enough.
- **Viewers**: need Read and Build on each model they query. Measure definitions are only readable with write permission on the model.
- **Third-party call**: Format Query sends query text to daxformatter.com. It is the only place query text leaves Fabric.
- **Dependencies**: Rayfin SDK packages, Monaco, a charting library and a workbook writer. Each is chosen in `design.md`.
- **Unproven platform behaviour**: seven spikes listed in `docs/feasibility.md`. Their outcomes can remove or reshape the model view, Data pane, Format Query and file exports. Building locally first means some of that work may need changing once the spikes run; the specs already define the fallback behaviour for each (metadata unavailable, definitions unreadable, exports withheld, formatting failed), so a bad spike result switches a feature to its fallback rather than leaving it undefined.
