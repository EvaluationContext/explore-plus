# Design

## Context

See `proposal.md` for motivation. When this design was first written the repo held no code: `design/mockup.html` is the agreed layout and behaviour (wireframe notes 1 to 13), and `docs/feasibility.md` records what the Rayfin and Power BI docs allow, what is unproven, and which DAX Studio features carry over.

Constraints that shape the approach:

- A semantic model reaches the app only as a `fabric-semanticmodel` connector bound in `rayfin/rayfin.yml`. The single operation is `executeQuery({ query, resultSetRowCountLimit })`, run as the viewer. There is no metadata API, no cancel, no timings, and no model ID at call time.
- Rayfin Functions run as the app owner and are unsupported in Pro workspaces, so nothing may depend on them.
- Local development cannot reproduce the deployed connector: `rayfin-local` sends queries as the developer through the JSON `executeQueries` API, which rejects `INFO` functions and returns no column types, and the docs disagree on whether `rayfin dev` wires connectors at all.
- The instruction for now is to do as much as possible locally. Deployment target, when it comes, is the workspace named in `rayfin/.env`.
- Seven platform behaviours were unproven when the work started (the spikes in `docs/feasibility.md`). Decision 19 records which of them are settled and which are still open.

## Goals / Non-Goals

**Goals:**

- Every capability can be built, run and tested on a laptop with no tenant, against fixtures.
- Swapping fixtures for the real connector is a change of one implementation behind an interface, not a rewrite.
- Each spike outcome maps to a fallback the specs already define, so a failed spike turns a feature off cleanly.
- The pure logic (DAX generation, parsing, measure expansion, format matching, file formats) is unit-testable without a browser.

**Non-Goals:**

- A general DAX parser. Only the builder's own output shape is parsed.
- Evaluating DAX locally. Fixture mode returns recorded or synthesised rows.
- Pixel-matching Power BI. The mockup's tokens and layout are the target.
- Multi-user features, sharing, or anything needing a server-side component.

## Decisions

### 1. Project layout: a Rayfin React/Vite/TypeScript app at the repo root

The app is scaffolded from the Rayfin CLI's React template into the repo root, beside `design/`, `docs/` and `openspec/`. Source is organised by capability (`src/model`, `src/builder`, `src/editor`, `src/results`, `src/queries`, `src/excel`, `src/layout`), mirroring the specs.

*Alternative*: an `app/` subfolder. Rejected: the repo is one app, and Rayfin expects `rayfin/` at the project root.

### 2. All model access goes through a `ModelClient` interface with two implementations

```
ModelClient
  listModels()            -> registered models with display name, workspace name, ids
  probe(model)            -> available | unavailable(reason)
  loadMetadata(model)     -> tables, columns, measures, relationships (or failure)
  runQuery(model, dax, rowLimit, signal) -> columns + rows + duration | categorised error
```

- `FixtureModelClient` (fixture mode): metadata from JSON fixture files; `runQuery` returns a recorded result when the DAX matches a recording, otherwise synthesises rows when the DAX parses to the builder shape (cross-joining fixture column values and generating stable pseudo-random measure values), otherwise returns a `query` error saying fixture mode cannot evaluate hand-written DAX. It also simulates latency, the row limit, and on demand each error category, a no-Build model and a model that hides measure expressions.
- `RayfinModelClient` (deployed): maps each registered model to its connector, runs `INFO.VIEW.*` queries for metadata, and maps `QueryError.category` to the spec's failure kinds. Cancel is an `AbortSignal` that stops waiting.

What the deployed client does that fixture mode only imitates:

- The access check is a query that returns one row, run against each registered model when the app opens. A refusal counts as missing permission when the answer carries a 401 or 403 or its text speaks of permission or authorisation; anything else is an error the viewer can retry.
- The connector's categories map to the failure kinds one to one: `query` is a DAX error, `overflow` is a result too large, `network` is a network error, and `api` and anything unknown are a service error. The message shown is the connector's own. The advice to narrow the query is written by the fixture client only (see Open Questions).
- The row limit is sent with every query, and the client cuts the result at the limit itself. It has to: from the command line the connector cuts the result at the limit, but on the deployed route the service returned every row (a query sent with a limit of 2 returned 150). Either way the query succeeds, so "more rows may exist" is inferred from the row count reaching the limit. The limit therefore bounds what the viewer is shown, not what is fetched, and lowering it does not make a result that is too large any smaller.
- The run controller is shared by both modes: it measures the duration, ends a run after five minutes, and on cancel settles at once and ignores what arrives later. A cancelled run is not written to the run history.

The development server is fixture mode unless the mode is set explicitly. A deployment leaves the deployed backend's details on the machine, and they must not make `npm run dev` start talking to the tenant; a production build is the deployed mode when those details are present. The development server cannot be run against a deployed backend at all, because sign-in is accepted only from the deployed app's own origin (decision 16). A real model is checked from the command line instead, as the developer.

*Alternative*: develop against a real model through `rayfin-local`. Rejected as the default because it cannot run `INFO` functions and returns no types, so the metadata path would go untested; it can still be added later as a third implementation.

### 3. A model registry read from the environment, checked against `rayfin.yml`

The browser never sees connector IDs, but the picker needs display and workspace names and the Excel exports need the model ID. The workspace ID in the registry is used by the consistency check only: the exported connections name the model, not its workspace. Nothing that identifies a tenant is committed. `rayfin/rayfin.yml` holds `${...}` placeholders for each connector's workspace and model IDs and for the hosted origin, and the registry is one value in the git-ignored `rayfin/.env`: one entry per model with its connector name, display name, workspace name, workspace ID and model ID, in a form without quotes so that it survives every env parser. It reaches the app at build time. The made-up fixture models stay in `src/model/registry.ts`.

A check that runs first in the deployment build fails if the registry and `rayfin/rayfin.yml` disagree, if an entry is malformed, or if a committed connector holds a literal ID or is not delegated. Without `rayfin/.env` (a fresh clone, CI) there is nothing to compare, so the comparison is skipped and the checks on the committed file still run.

The repository ships one connector with a neutral name, `model1`. It shipped two for a while, so that models in two workspaces could be registered at once, but a deployment with one model then had to delete the second before it would pass the registry check; one connector is the template, and the docs say how to add each further one with the CLI and how to remove one. A deployment with more models carries its extra connectors in its own checkout. Env values are read in the code by name, never by handing the env object over whole, because the bundler then writes every value into the bundle, including ones nothing reads, such as the tenant ID.

The mockup's Certified and Promoted badges are dropped: endorsement is not available through the connector, and hard-coding it in the registry would go stale.

### 4. Metadata comes from four `INFO.VIEW` queries, held in memory per model

`loadMetadata` runs `INFO.VIEW.TABLES`, `COLUMNS`, `MEASURES` and `RELATIONSHIPS`, keeps each object's `IsHidden` as a flag, and builds one in-memory model object keyed by table name. Hidden objects stay in it so that the model view can draw them and a query that names one is still understood; everything a viewer picks from (the Data pane, the builder's pickers, the list of measures to define, editor completion) reads one filtered view of it that leaves them out. It is cached for the session per model and reloaded on Refresh. A blank `[Expression]` on every measure that is not hidden sets `definitionsReadable = false`, which is what disables the Define commands; a model with no such measure at all counts as readable, and the Define commands then say the model has no measures. Any failure sets `metadata = unavailable(reason)`, which the Data pane, builder and model view render.

Three things came from running against a real model. `INFO.VIEW.COLUMNS` lists each table's internal row-number column, which is left out. It reports data types under their Power BI names (Integer, Text, Number, Date, True/False), which are mapped to the app's types. A relationship usually joins a hidden key, and often a hidden table, so relationships are kept whatever is hidden: the model view draws the hidden table greyed and the line to it.

### 5. Builder state is the source of truth; DAX is derived by a pure generator and recovered by a narrow parser

- `BuilderState` is a plain JSON object: output items (column or measure, in order), filters (column, operator, values), query measures (name, table, expression, kind: new | override | dependency), sort.
- `generateDax(state, metadata)` is a pure function producing: optional `DEFINE` with `MEASURE` lines, `EVALUATE SUMMARIZECOLUMNS(...)` with group-by columns, one filter argument per filter, then name/expression pairs, and optional `ORDER BY`. Filters become `TREATAS` for In, and `KEEPFILTERS(FILTER(ALL(col), predicate))` for the other operators, the form DAX Studio's builder generates.
- `parseBuilderDax(text)` is a hand-written tokenizer plus recursive-descent parser that recognises only that shape. If it succeeds and `generateDax(parse(text))` equals the normalised text, the query is attached; otherwise it is detached. Normalisation ignores whitespace and comments so Format Query does not detach.
- The same tokenizer extracts `[Measure]` references (skipping strings and comments) for dependency resolution.

*Alternative*: a full DAX grammar. Rejected for the POC: large, and nothing else needs it.

Filter operators beyond In, Not in and Between were an assumption (DAX Studio's list was only in a screenshot). As built: In, Not in, Is, Is not, Contains, Starts with, Is blank and Is not blank for text; In, Not in, Is, Is not, the four comparisons, Between, Is blank and Is not blank for numbers and dates; Is, Is not, Is blank and Is not blank for true/false. Every one of them ran against a real model without a DAX error, except on a fixed decimal column, which the model used did not have.

Decisions made while building, each of which the viewer can see:

- The output keeps columns ahead of measures, because that is the order `SUMMARIZECOLUMNS` returns them in. An item changes places only with another of its kind.
- A filter that does not yet have the values its operator needs is left out of the DAX, so a half-filled filter never breaks the query. Filter values are typed one per line, not as chips.
- Table names in `MEASURE` lines are always quoted, because an unquoted name that is a reserved word, such as Date, is not valid.
- A definition whose expression equals the model's is a dependency, not an override. The kind is decided the same way when the DAX is read back, so a query keeps its kinds through the editor.
- The Define commands on the ribbon are two steps, command then measure, because the ribbon has no selected measure to act on. On a hand-written query they write `MEASURE` lines into the text, after its `DEFINE` or in a new `DEFINE` block above it, and skip a measure the text already defines.

### 6. Measure expansion wraps inlined references in `CALCULATE`

Define and Expand replaces each `[Measure]` reference with `CALCULATE ( <that measure's expression> )`, recursively. A bare measure reference performs context transition; writing its expression inline without `CALCULATE` would change results inside iterators. Expansion stops with an error message if a reference cannot be resolved to a model or query measure, if a measure refers back to itself, or once the expanded text passes 200,000 characters: measures that each refer to the next one twice double the text at every level, so a model can describe an expansion that would hang the tab.

### 7. Editor: Monaco with its built-in DAX tokenizer and a custom completion provider

Monaco's `msdax` language gives highlighting. Folding uses Monaco's indentation fallback. Find, regex replace, multi-cursor, line moves, comment toggle and the command palette are built in. Added on top: a completion and hover provider fed by metadata and a bundled function list; keybindings for the two Ctrl aliases (Ctrl+Up/Down move line, Ctrl+Shift+Up/Down add cursor), Ctrl+Enter run, Ctrl+S save; and Ctrl+Plus/Minus/0 while the editor has focus, with Ctrl and the wheel over the editor, which change the size of the editor text and nothing else. The size is kept with the layout. The status bar once had a zoom control for the same value. The owner found it confusing and it was removed: the text size is an editor setting, changed from the editor, and the model diagram has its own zoom.

Hovers and suggestion details are rendered by Monaco as Markdown, and the text in them comes from the model. A measure's name and description, and a column's or a table's description, are escaped, and a measure's format string and expression go into code spans and fences longer than any run of backticks inside them, so model text cannot add a link, an image or formatting or close its own code block. Remote images and link detection are turned off in the editor as a second line.

Monaco is loaded on demand from the app's own bundle, never from a CDN, so the app makes no outside script load inside Fabric. If it fails to load, a plain text box takes its place and the query can still be edited and run. Each open query has its own Monaco model, which is what keeps undo, cursor, scroll and folding per tab; a change that comes from the store, such as the builder regenerating the DAX, is applied as a minimal edit so the cursor stays and the change can be undone. The shortcut list is data, shared by the Help tab and the docs.

Monaco's icon font is inlined into its stylesheet at build time. In the deployed app every asset is served only with the viewer's session, and the font, requested as a file of its own, did not load, which left the fold arrows and the find control's buttons as empty boxes. Monaco places a find button's tooltip against the window while adding it to the editor's container, so the tooltips are positioned against the window and never take the pointer.

### 8. UI kit: Fluent UI React v9 with the mockup's tokens

Fluent v9 supplies accessible menus, trees, dialogs, tooltips and tabs. A theme carries the mockup's colours (Fabric teal brand, neutral greys) and sizes. The ribbon, panes, bottom tabs and view switcher are composed from it to match `design/mockup.html`.

*Alternative*: hand-rolled CSS as in the mockup. Rejected: menus, focus handling and keyboard support would all need writing.

### 9. State: one Zustand store, one slice per open tab

Per-tab state (builder, DAX text, attachment, results, in-place sort and filter, visual mapping, messages) lives in a tab slice so switching tabs restores everything. Global slices hold the selected model, metadata cache and layout.

Tabs are kept per model and in memory only. A model always has at least one tab, and the tabs of a model survive a switch to another model and back, but not a reload of the page: only saved queries, the layout and the last selected model are stored. Text that was never saved is lost on reload, and nothing warns about it (see Open Questions).

### 10. Results: a virtualised grid and Vega-Lite

The grid is the app's own, with TanStack Virtual for row virtualisation; in-place sort and filter are view state over the returned rows. Values are formatted by matching the result column name to a measure or `'Table'[Column]` and applying its format string through a small formatter covering numeric, percentage, currency and date patterns, with a per-type default otherwise. A number format that asks for more than 20 decimal places is treated as not understood: the format string comes from the model, and the number formatter throws above 100 decimals, which would take the grid down. Charts are Vega-Lite specs built from the axis/legend/values mapping, which is itself the small JSON saved with the query. The matrix is a pivot drawn as a plain table, not with the grid component, so it is cut at 200 columns and 20,000 cells with a note, where the grid virtualises its rows.

Column widths are worked out once per result, by measuring each header and the distinct values of the first thousand rows, because a table that sized itself would jump as the virtualised rows scroll. A column is as wide as that content, between 64 and 420 pixels, and the columns sit together at the left. When they are a little too wide for the pane, the columns give up the room of the data type in their headers to fit, so four columns still fit beside the visual; when that would not be enough they keep their content widths and the pane scrolls sideways. A width the viewer sets by dragging a header's edge is view state held by the results panel for each tab, with the set of columns it was set on: it outlasts a sort, a filter, a look at Messages and a new run with the same columns, and is dropped for a result with other columns. It is not saved with the query and is gone on reload.

A selection in the grid is a pair of row and column positions over the rows as shown, not the cells on screen, so a range can run past the rows that are drawn. It is cleared when those rows change. Ctrl+C is answered in the browser's copy event, which carries its own clipboard and so works in a frame that is refused the Clipboard API; the text is built with the same helpers as Copy to clipboard.

While a query runs, the result of the run before it stays mounted where it is, dimmed, blurred and made inert, under a note laid over it. Nothing is removed or moved when the run starts or ends, so there is no layout shift.

A real model names a result column `Table[Column]` for a column and `[Measure]` for a measure, and sends dates as text in year, month, day order. The format matching, the default visual mapping (a numeric column that is not a measure is an axis, not a value) and "Add to query" all read the name that way. The in-place filter compares displayed text, so values that display the same are one entry; the in-place sort compares the values themselves with blanks last. "Add to query" writes a filter as Not in of the values behind the hidden entries, and is not offered where the builder has no literal for a value, such as a date with a time of day.

*Alternative*: ECharts. Vega-Lite was chosen because the mapping is declarative, small to persist, and the author already works in Vega.

### 11. Persistence behind a `QueryStore` interface

```
QueryStore: saved queries, versions, runs, user settings
```

- `LocalQueryStore`: the interface over the browser's `localStorage`, used in fixture mode and in the deployed app.

**Decided: the app has no database.** Saved queries, versions, runs and settings are kept in the browser they were made in, so that saving uses no capacity and so that the app can be deployed to a Power BI Pro workspace, which has none. The cost is that they are lost when the browser's data for the app is cleared and do not follow the viewer to another browser or device; the documentation warns of this and points to the Linked table export as the way to keep a copy.

What was tried first: a store on the Rayfin data service, with a row policy restricting each row to its owner. Fabric SQL on a capacity workspace was ruled out on cost. PostgreSQL, which the Rayfin docs say a Pro workspace requires, was refused by the service for a Pro workspace ("Unsupported dialect 'postgresql'. Supported: mssql"). The store that was written for it was removed again and is in the repository's history. The `QueryStore` interface stays, so a store can be added if a cheap database becomes available.

Save-over order is: insert the current state as a `QueryVersion`, update the `SavedQuery`, then delete versions beyond five. There is no transaction, so the order is chosen so that a failure leaves an extra version, never a lost one. Restore is the same sequence with a chosen version as the new state. Runs are pruned to the most recent 50 per model on write, and the Queries pane lists the 20 most recent.

Because a save or a restore can report failure after the write that matters, the app reads the query back before it tells the viewer: if the new content is stored, the tab is shown as saved and the message says the store reported a problem and that saving again is safe.

### 12. Excel formats

- Clipboard: tab-separated text with a header row. A text value or a header that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading apostrophe, because Excel runs such text as a formula on paste and a model's data and names can hold it. Numbers, dates and numeric text are left alone so they still paste as numbers.
- Static: ExcelJS writes one sheet with typed cells and number formats derived from the same format strings as the grid.
- Linked and PivotTable: workbooks written part by part and zipped with fflate, with the model's ID from the registry. Each holds one connection, written exactly as Power BI's Analyze in Excel writes it. The PivotTable workbook has the same parts as the workbook that button gives: an empty PivotTable on a connection to the model's cube. The Linked workbook holds a table bound to a connection whose command is the DAX, with command type Default, which hands the text to the model unchanged; the table has one placeholder column until Excel has run the query. Both load when the workbook is opened. They hold no sign-in details and no rows: Excel signs its own user in. A query detached from the builder is exported without builder state, because that state no longer describes its DAX. The Linked command is the DAX prefixed by a single-line comment `// explore+: <base64 of builder state JSON>`.
- Open from Excel: `.odc` is parsed as text; `.xlsx` is unzipped with fflate and `xl/connections.xml` read for the command text. The leading comment, if present, restores the builder. A file can come from anyone, so it is treated as untrusted: a file over 50 MB is refused before it is read, a connection file or a workbook's connections entry over 1 MB is refused before it is searched or unpacked (the size is the one the archive declares), and the builder state is read entry by entry, dropping keys the builder does not know and falling back to DAX only when any entry is not in the shape the builder writes. Accepting any state whose four lists were lists let a malformed entry crash the builder while it rendered, which discarded every open tab.
- Download capability is detected once at start-up and stored; when absent the three file exports render as unavailable.

What Excel accepts for a Fabric workspace was a spike, and everything it has to accept is in one module so it can change without touching callers. What Excel has shown:

- The exports were connection files (`.odc`) at first. With an identity provider of two parts Excel refused both ("The Power BI identity provider property is not formatted properly"); the connections Power BI writes itself have three, the third being the id of the application Excel signs in as, which is the same in every tenant.
- With that corrected it refused them again, declared as a database connection and then as a cube connection, with "The database driver does not include necessary capabilities and cannot be used with Excel". The owner asked for the format of Power BI's Analyze in Excel instead, which is a workbook, and supplied one. The connection files were dropped.
- The workbook from Analyze in Excel names the model by its id alone as the catalog, where the connection files had a prefix before it, and gives the provider with no version. The app's connection is now that one, property for property.
- Excel refuses a workbook whose query table has no hidden defined name over the table's range. With it, Excel opens both workbooks without repairing them and reads the query back unchanged, with its line breaks, tabs and quotes. `scripts/excel-workbooks.mts` writes the two workbooks and `scripts/excel-open-check.ps1` has Excel open them; this needs Excel, so it is run by hand and not with the tests.
- A table is told to load on opening on its query table, a PivotTable on its connection: Excel ignores the connection's setting for a table.
- Confirmed by the owner on 2026-12-09, from the deployed app: the exports work in a signed-in Excel, and Open from Excel reads the query back. Excel driven by a script could not sign in, so this could only be checked by hand.

### 13. Format Query

A single `formatDax(text)` module posts to DAX Formatter's public API and returns the formatted text or an error. The outbound-call spike is settled: the service is reachable from the deployed app at `api.daxformatter.com`. The older `www.daxformatter.com` address answers with a redirect to it, and a browser drops the body of a redirected POST, so the new address is called directly. The request is abandoned after 20 seconds, so a service that never answers does not leave Format busy, and a syntax error's message, which lists every token the parser would accept, is cut to 160 characters.

A one-time consent flag is stored in user settings. The consent says what is sent: the whole query text, which can hold measure definitions added by the Define commands and filter values, and not the results.

A deployment turns Format off with one value in `rayfin/.env`, read at build time. The module's `available` flag is then false: the ribbon button is disabled with the reason, and the key and the command palette entry do nothing. Nothing else changes.

### 14. Testing

- Vitest unit tests for the pure modules: generator, parser round trip, reference extraction, dependency resolution and expansion, value formatting, version pruning order, the clipboard and workbook writers, the `.xlsx` connection reader.
- Playwright tests run the app in fixture mode and walk the scenarios in each spec that need a browser (view switcher, folding, find and replace, tabs, hover card, version restore, in-place filter, visual toggles).
- Spikes are a Platform checks report on the Help tab of the deployed app, so they run in the real deployed frame as the signed-in viewer; the results are written to `docs/feasibility.md` by hand. It is not a separate `/spikes` page and it is not limited to the owner: every viewer of a deployed app sees it (see Open Questions).
- A live test, outside `npm test`, runs every DAX shape the generator produces against a real model through the Rayfin CLI. It and the script that runs DAX from the command line start the installed CLI directly with no shell, and refuse a connector name that is not letters, digits, `-` or `_`, so that a missing install cannot fetch a stranger's package and a name cannot reach the command line unquoted.

### 15. Order of work: local first, then deploy, spike and adapt

Groups 1 to 10 of the tasks need no tenant. Deployment, the spikes and the real connector come after. This is the reverse of the usual "spikes first" order and is a direct instruction; decision 2 and the fallback requirements in the specs are what keep the cost of a failed spike small.

### 16. Sign-in only from the deployed app's own origin

`rayfin.yml` allows one origin to receive a signed-in session: the address the deployed app is served from, read from `rayfin/.env`. Until the first deployment has printed that address, a placeholder stands in that no page can be served from. No localhost origin is listed. A page on a local port could otherwise start the Fabric sign-in against the deployed backend and query as whoever had it open.

*Alternative*: keep the localhost origins and a script that runs the development server against the deployed backend. Rejected, and the script removed: it is a convenience for one developer, paid for with a session any local page could borrow.

### 17. Round-trip duration only; no server timings, no cache clearing

The app shows the time from sending a query to receiving its result, measured in the browser. Server timings and query plans are not available from a Fabric App: the result carries no timing, and the trace events that hold them need a route the app does not have. This is a decision, not a gap waiting for a spike. Clearing the model's cache, which a cold-run benchmark needs, is deliberately not offered either: the registered models are production ones, and clearing a cache would slow everyone else who uses the model.

### 18. Model text, opened files and copied values are untrusted

A model author, or the sender of a file, is not the viewer. Text from the model is rendered as plain text or code wherever it is shown (decision 7, and the description cards); a format string or a chain of measures the app cannot handle falls back or stops with a message instead of failing (decisions 6 and 10); a file opened from Excel is size-checked and its builder state read entry by entry (decision 12); and text that would run as a formula is marked as text on copy (decision 12). These came out of the security review.

### 19. What the spikes have settled

Settled, against a real model as the developer through the Rayfin CLI, or from the deployed app (Platform checks and the owner's use, 2026-12-09):

- The four `INFO.VIEW` functions return rows for a viewer with write permission on the model, from the command line and from the deployed app, and measures come back with their expressions. The metadata-unavailable fallback stays in the specs for the case still open below.
- A query can override a model measure with `DEFINE MEASURE`, and the model is unchanged.
- The row limit never fails a query as too large. From the command line it cuts the result; from the deployed app the service ignores it and the client does the cutting (see Model access).
- Every DAX shape the builder generates is accepted, and Define, Define Dependent and Define and Expand leave the result unchanged.
- A query with two `EVALUATE` statements returns only the first table. The app shows that table; it has no way to show a second.
- A DAX error comes back with the engine's own message, which is what Messages shows.
- DAX Formatter is reachable from the deployed app (decision 13), so the "disable Format" fallback is now a choice of the deployment, not a consequence of the platform.
- Assets of the deployed app need the viewer's session (decision 7).
- Two connectors to models in two workspaces both answer queries, from the deployed app too.
- Files download from the app inside the Fabric portal's frame, and the clipboard can be written.
- Excel loads the Linked table and PivotTable workbooks (decision 12).

Still open: whether a viewer with only Build permission gets the metadata; whether the builder state survives a workbook being saved by Excel; row-level security as the viewer; and the Fabric IQ connector, which is not registered. Platform checks on the Help tab of the deployed app is how the first is tested.

### 20. Departures from the mockup that were kept

The comparison in `docs/scenario-checklist.md` lists every difference from `design/mockup.html` and what was done. The ones that are decisions: builder rows have move and remove buttons, so reordering works without dragging; the model view has its own row of controls with Reset layout and zoom; the builder-state notice cannot be dismissed, because the specs say the state is always visible; the status bar says what read only means and shows the timeout; a saved query that is already open is brought to the front, not opened twice; and the model picker shows no endorsement badges and no counts per model, since both would need a query against every listed model.

### 21. What the security review of 2026-12-10 changed, and what it left

The review found nothing critical or high. Four of its findings were acted on, three here and one in the `docs-deploy-least-privilege` change. One was accepted as it is. The review followed the steps in `.claude/skills/fabric-app-security-review/SKILL.md`, which is kept in the repository so the same review can be run again.

- **The model applies the row limit to a builder query.** The deployed service ignores the limit it is sent, so the whole result used to reach the browser before it was cut. For a query the builder wrote, the model client now sends the same query with its summary wrapped in `TOPN`, ordered as the query is sorted, and the model stops at the limit. The rewrite is the builder's own, handed to the client, because only the builder knows the shape of what it writes. The text the viewer sees, saves and exports is unchanged: a limit inside an exported query would cut the workbook too. `TOPN` keeps rows that tie with the last one, so the client still cuts at the limit. Alternative considered: writing `TOPN` into the query the builder shows. Rejected because the limit is a setting of the run, not part of the query. A hand-written query is sent as written, and the app says how many rows came back, so the viewer knows the limit did not spare the model.
- **Platform checks is off unless a deployment turns it on**, with `RAYFIN_PUBLIC_PLATFORM_CHECKS=on` in `rayfin/.env`. It is a tool for the person deploying the app: it queries every registered model and calls DAX Formatter once without asking. A build with it off holds none of its code. This settles the open question of whether every viewer should be offered it.
- **Saved queries are kept apart by signed-in viewer.** The keys in the browser's storage carry a short name worked out from the viewer's id. What was saved before goes to the first viewer who signs in. This keeps two people who share a browser profile out of each other's queries in the app. It does not hide anything from someone who reads the profile's storage directly.
- **Accepted: every registered model's name, workspace name and ids reach every viewer.** They are in the files of the deployed app, which are served only to signed-in viewers, and the picker lists every registered model by name, available or not. A viewer with no permission on a model therefore learns that it exists and what it is called. The owner accepted this on 2026-12-10: the ids are not secrets, the model id is needed for the Excel exports, and nothing in the platform lets the app look a model up as the viewer. Where a model's existence is itself sensitive, it belongs in a deployment of its own.

## Risks / Trade-offs

- [`INFO.VIEW.*` may be refused for Build-only viewers] → The specs define the metadata-unavailable state; the app degrades to editor, run, results and saved queries. Builder, Data pane and model view would then need write permission, which is recorded in the README.
- [Building on fixtures before the spikes can mean rework] → The interface boundary limits it to `RayfinModelClient`, the Excel workbooks and `formatDax`. Accepted in exchange for local progress.
- [Fixture results are synthetic, so a wrong DAX generator could look right locally] → Generator output is unit-tested against expected DAX text, and the first deployed task runs each generated shape against a real model.
- [The narrow parser can misjudge hand edits] → The round-trip equality check means it can only fail towards "detached", which loses no work.
- [Save-over is not transactional] → Write order leaves at worst an extra version; pruning runs on every save.
- [Format Query sends query text to a third party] → One-time consent that says the whole query text is sent, stated in the UI and README; the feature is self-contained, and a deployment can turn it off with one setting, which covers the button, the key and the command palette.
- [Assets of the deployed app are served only with the viewer's session] → An asset requested outside that session does not load, which is what left the editor's icons as empty boxes. The icon font is inlined into its stylesheet; an asset added later has to be bundled or inlined the same way.
- [Model metadata, opened files and result values can be crafted by someone other than the viewer] → Decision 18. What is still open is listed under Open Questions.
- [Sign-in from a local page could borrow a viewer's session] → Decision 16. The cost is that the development server cannot be run against a deployed backend.
- [Row-level security is assumed, not documented, to apply as the viewer] → Queries run under delegated auth; the README says results reflect the viewer's access and does not claim more until verified on a model with RLS.
- [Monaco and Vega add bundle weight] → Both are lazy-loaded; Vega only when Visual is first turned on.
- [The name Explore+ may be read as a Microsoft feature] → README states it is a community project.

## Migration Plan

Nothing to migrate. First deployment is `rayfin up` to the target workspace with one or more registered models, whose IDs are in `rayfin/.env`. The address it prints for the deployed app is then recorded in `rayfin/.env` and the app deployed once more, so that sign-in is accepted from that address. Rollback is deleting the Fabric App item. Saved queries are kept in each viewer's browser by decision (decision 11), so they do not go with the item: deleting or moving the app does not touch them, and a new deployment at a new address starts with none.

## Open Questions

- Whether the Fabric IQ spike justifies a second, discovery-based picker. That would be a follow-up change, not part of this one.
- The advice to narrow the query when a result is too large is shown in fixture mode only. The deployed app shows the connector's own message under "Result too large". Whether the app should add the advice itself is open. Lowering the row limit is not part of the advice: it helps a builder query, which the model now cuts at the limit, and not a hand-written one.
- Open tabs are not restored when the page is reloaded, and nothing warns before unsaved text is lost that way. Whether to store open tabs, or to warn, is open.
- Running the Platform checks replaces what the viewer had on the clipboard with a test text. Whether that check should ask first is open.
