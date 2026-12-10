# Tasks

Groups 1 to 12 need no tenant and run in fixture mode. Groups 13 to 15 need deployment to the target workspace and are held until deploying is agreed.

## 1. Project scaffold and tooling

- [x] 1.1 Scaffold a Rayfin React/Vite/TypeScript app at the repo root without disturbing `design/`, `docs/` or `openspec/`; verify `npm run dev` serves the template page locally
- [x] 1.2 Add dependencies (Fluent UI v9, Zustand, Monaco, TanStack Table and Virtual, Vega-Lite with vega-embed, ExcelJS, fflate, Vitest, Playwright); verify `npm install` and `npm run build` succeed
- [x] 1.3 Add `npm test` (Vitest) and `npm run e2e` (Playwright against fixture mode) with one trivial passing test each; verify both commands exit 0
- [x] 1.4 Create the capability folders under `src/` and an env flag that selects fixture mode by default in dev; verify the app logs which mode it started in
- [x] 1.5 Write `README.md` covering what Explore+ is, that it is a community project, and how to run it locally in fixture mode; verify the documented commands run as written

## 2. Model access in fixture mode (model-connection)

- [x] 2.1 Define the `ModelClient` types and `src/model/registry.ts` with four fixture models across two workspaces, one of them unavailable; verify a unit test lists them grouped by workspace
- [x] 2.2 Add fixture metadata for the Retail Sales model (Sales, Product, Date, Customer, Store with columns, measures with expressions and format strings, four relationships, one hidden column) and a smaller second model; verify the fixtures load and validate against the metadata type in a unit test
- [x] 2.3 Implement `FixtureModelClient.probe` and `runQuery` with recorded results, simulated latency, row limit enforcement and switchable failure kinds (DAX error, permission, too large, network); verify unit tests cover each kind and the row-limit flag
- [x] 2.4 Implement the run controller: run, cancel that stops waiting and discards a late result, five-minute timeout, duration measurement, and keeping the previous result on failure; verify with fake-timer unit tests for cancel, timeout and late arrival
- [x] 2.5 Document fixture mode and how to simulate each failure in `docs/local-development.md`; verify each documented switch produces the stated failure

## 3. Layout shell (workspace-layout, model picker)

- [x] 3.1 Create the Fluent theme and CSS tokens from `design/mockup.html`; verify a Playwright screenshot of the empty shell shows the teal brand colour on the Home tab underline and Run button
- [x] 3.2 Build the shell regions in the specified positions (ribbon, Queries pane, Data pane, canvas, results, query tabs, status bar) with placeholder content; verify a Playwright test asserts each region exists and nothing is docked right of the canvas
- [x] 3.3 Implement the view switcher as independent toggles with at least one on and side-by-side order Builder, DAX, Model; verify Playwright tests for two views side by side and for the last view refusing to turn off
- [x] 3.4 Implement independent collapse of the Queries pane, Data pane and results, with results re-expanding when a run completes; verify Playwright tests for each
- [x] 3.5 Implement `LocalQueryStore` user settings and persist views, collapsed panes and zoom; verify a Playwright test that reloads the page and finds the layout restored
- [x] 3.6 Build the model picker at the top of the Queries pane (grouped, searchable, unavailable models disabled with reason and retry) and scope the workspace to the selected model; verify Playwright tests for search, the unavailable model and switching models
- [x] 3.7 Build the status bar (model name, "Query n of m", read-only notice, zoom control); verify a Playwright test reads "Query 1 of 2" with two tabs open

## 4. Metadata and Data pane (model-metadata)

- [x] 4.1 Implement `FixtureModelClient.loadMetadata` and the per-model metadata cache with refresh, excluding hidden objects; verify unit tests for caching, refresh and the hidden column being absent
- [x] 4.2 Build the Data pane tree (tables, measures distinct from columns, search with matching tables expanded); verify Playwright tests for expand and search
- [x] 4.3 Add fixture switches for "definitions unreadable" and "metadata unavailable" and render both states (Define disabled with explanation; Data pane, builder and model view unavailable while the editor still runs); verify Playwright tests for both states
- [x] 4.4 Add the Refresh metadata command to the Data pane; verify a Playwright test that changes the fixture and sees the new field after refresh

## 5. Builder and DAX generation (query-builder)

- [x] 5.1 Define `BuilderState` and implement `generateDax` for columns, measures and sort; verify unit tests compare generated text with expected DAX for five shapes including the mockup's query
- [x] 5.2 Add filters to `generateDax` (In and Not in as value lists, Between for number and date only, the remaining operators per data type) including filters on columns not in the output; verify unit tests per operator and per data type
- [x] 5.3 Implement the DAX tokenizer and `parseBuilderDax` for the generated shape, with whitespace- and comment-insensitive normalisation; verify round-trip unit tests (`parse(generate(s))` equals `s`) and that five hand-written non-builder queries are rejected
- [x] 5.4 Build the builder UI (columns and measures with reorder, filters with type-aware operators, sort with direction and precedence) and wire Data pane ticking and unticking; verify Playwright tests for add, reorder, filter and sort
- [x] 5.5 Implement the attachment states: regenerate while in sync, detach on unrepresentable hand edit, re-attach when the text parses, regenerate-from-builder with confirmation, and the notice above the canvas; verify Playwright tests for detach, re-attach and regenerate
- [x] 5.6 Make the fixture client synthesise rows for any DAX that parses to the builder shape and return a clear error for other hand-written DAX; verify unit tests that results have the right columns, respect filters and are stable between runs
- [x] 5.7 Wire Run to execute the DAX shown, disabled when there is nothing to run; verify a Playwright test that a detached query runs its edited text

## 6. DAX editor (dax-editor)

- [x] 6.1 Embed Monaco with DAX highlighting, line numbers and folding, lazy-loaded; verify a Playwright test folds and unfolds a block and that a folded query still runs in full
- [x] 6.2 Implement completion and hover from metadata and a bundled function list, including table-scoped completion after `'Table'[` and functions-only completion when metadata is unavailable; verify Playwright tests for the three completion scenarios
- [x] 6.3 Confirm find and replace with regex, case, whole word, match count and capture groups, and wire the ribbon's Find and Replace buttons; verify a Playwright test performs the `\[Total (\w+)\]` to `[Net $1]` replacement
- [x] 6.4 Add keybindings: Ctrl+Up/Down move line, Ctrl+Shift+Up/Down add cursor, Ctrl+Enter run, Ctrl+S save, alongside Monaco's defaults; verify Playwright tests for line move and three-line multi-cursor typing on both key sets
- [x] 6.5 Implement editor zoom on Ctrl+Plus, Ctrl+Minus, Ctrl+0 only while the editor has focus, Ctrl+wheel, and the status bar control; verify Playwright tests that the font size changes, the slider follows, and the key is not intercepted when focus is elsewhere
- [x] 6.6 Implement drag from the Data pane into the editor inserting a correctly quoted reference; verify a Playwright test for a column and a measure with spaces in the name
- [x] 6.7 Implement `formatDax` with one-time consent, undoable replacement and unchanged text on failure, with the network call mocked in tests; verify unit tests for success and failure and a Playwright test for the consent prompt
- [x] 6.8 Document the keyboard shortcuts in `docs/shortcuts.md` and link it from the Help tab; verify every listed shortcut is covered by a test or checked by hand and ticked in the doc

## 7. Query measures (query-builder)

- [x] 7.1 Implement measure reference extraction and dependency resolution over metadata plus query measures; verify unit tests including references inside strings and comments being ignored
- [x] 7.2 Implement new query measures and overrides in `BuilderState`, `generateDax` and the builder UI, with overrides marked; verify unit tests for the `DEFINE` block and a Playwright test for the override badge
- [x] 7.3 Implement Define Measure and Define Dependent Measures (each referenced measure once, dependencies marked) from the ribbon menu and the Data pane; verify unit tests for a three-level chain and a Playwright test from the Data pane
- [x] 7.4 Implement Define and Expand Measure with inlined references wrapped in `CALCULATE` and an error for unresolved references; verify unit tests for nested expansion and the unresolved case

## 8. Results (query-results)

- [x] 8.1 Build the results grid with headers showing name and type, row numbers, row and column counts, the empty-result message and the row-limit notice; verify Playwright tests for a normal, an empty and a truncated result
- [x] 8.2 Implement value formatting by matching result columns to model measures and columns, with per-type defaults; verify unit tests for percentage, currency, thousands, date and unmatched columns
- [x] 8.3 Show the round-trip duration beside the counts and build the Messages view listing run outcomes, brought forward on failure; verify Playwright tests for a successful and a failed run
- [x] 8.4 Implement in-place sort and filter from column headers with clear, the remaining-rows count, the truncated-result warning and "Add to query" for attached queries; verify Playwright tests for sort, filter, and add-to-query updating the builder
- [x] 8.5 Implement the Table and Visual toggles and the clustered column, clustered bar and line charts from an axis/legend/values mapping, following the in-place sort and filter, lazy-loaded; verify Playwright tests for both shown, a filter reflected in the chart and the no-numeric-column message
- [x] 8.6 Implement the matrix visual and the default mapping with editable axis, legend and values; verify unit tests for the default mapping and a Playwright test changing the legend

## 9. Saved queries, versions, runs and tabs (saved-queries)

- [x] 9.1 Implement the `QueryStore` interface and `LocalQueryStore` for saved queries, versions and runs, with the save-over write order and pruning to five versions and fifty runs; verify unit tests for pruning and for an interrupted save leaving an extra version, not a lost one
- [x] 9.2 Implement query tabs with per-tab state, new tab, unsaved marker and the save/discard/cancel prompt on close, scoped per model; verify Playwright tests for switching tabs and closing an unsaved tab
- [x] 9.3 Implement Save and the Saved queries list for the selected model with builder or DAX-only indication, name required; verify Playwright tests for save, reopen with state restored and the missing-name case
- [x] 9.4 Implement the hover card and the row menu with Rename, Edit description, Duplicate and Delete with confirmation; verify Playwright tests for the card contents, rename not adding a version, and delete
- [x] 9.5 Implement version history with read-only preview in a tab and restore that keeps the replaced state; verify Playwright tests for preview and restore and a unit test for the sixth-version case
- [x] 9.6 Record each run and build the Recent runs list with success and failure rows, opening the exact DAX in a new tab; verify Playwright tests for both row kinds and reopening
- [x] 9.7 Document the saved-query data model and version behaviour in `docs/saved-queries.md`; verify it matches the store's entity definitions field for field

## 10. Model view (model-view)

- [x] 10.1 Implement automatic layout of table cards and relationship routing from metadata; verify a unit test that no two cards overlap for both fixture models
- [x] 10.2 Render cards and relationships with cardinality and direction markers and a distinct inactive style; verify a Playwright test against the Retail Sales fixture counts five cards and four lines with the right end markers
- [x] 10.3 Highlight tables, fields and relationships used by the current query, for builder and DAX-only queries; verify Playwright tests that highlight follows adding and removing a field
- [x] 10.4 Implement "Tables in query", Fit, card dragging and per-viewer per-model position persistence; verify Playwright tests for each and for positions surviving a reload

## 11. Excel exchange, local parts (excel-exchange)

- [x] 11.1 Implement Copy to clipboard as tab-separated text with headers, respecting in-place sort and filter, unavailable with no result; verify a unit test of the text and a Playwright test reading the clipboard
- [x] 11.2 Implement the Static `.xlsx` writer with typed cells and number formats; verify a unit test that reopens the generated file and checks cell types and formats
- [x] 11.3 Implement the Linked and PivotTable `.odc` writers from one template module, with the builder state in a leading comment; verify unit tests on the generated text for both, including a DAX-only query
- [x] 11.4 Implement Open from Excel for `.odc` and `.xlsx`, covering app-written files, foreign DAX connections, unregistered models and files without a query; verify unit tests with one fixture file per scenario and a Playwright test of the round trip from Linked export back into a tab
- [x] 11.5 Implement download capability detection and the withheld state for the three file exports; verify a Playwright test with downloads disabled shows them unavailable and Copy still enabled

## 12. Local integration check

- [x] 12.1 Walk every scenario in the nine specs in fixture mode and record pass, fail or not-testable-locally in `docs/scenario-checklist.md`; verify no scenario is left unmarked and every failure has a linked fix or note
- [x] 12.2 Compare the running app with `design/mockup.html` in the five states the mockup screenshots show and list differences in the checklist; verify each difference is either fixed or accepted with a reason

## 13. Deployment and spikes (needs the tenant)

- [x] 13.1 Register one semantic model from the target workspace in `rayfin/rayfin.yml` and the registry, add the registry consistency check, and deploy with `rayfin up`; verify the app opens inside the Fabric portal (two models are registered through `rayfin/.env`, and the app runs framed in the portal)
- [x] 13.2 Add Platform checks to the Help tab of the deployed app and run the seven spikes from `docs/feasibility.md` as a model writer; verify each spike's result is written into `docs/feasibility.md` with the date
- [x] 13.3 Update `design.md` risks and the affected specs' fallback notes with the spike outcomes; verify `openspec validate explore-plus-poc` still passes
- [ ] 13.4 Repeat Platform checks as a viewer with only Build permission, and open the app as a viewer without permission on one registered model; verify the results are written into `docs/feasibility.md` and the fallback for metadata that cannot be read is confirmed or adjusted

## 14. Real connector and adaptation

- [x] 14.1 Implement `RayfinModelClient` (probe, metadata through `INFO.VIEW`, run with error-kind mapping, abort-based cancel); verify the deployed app loads metadata. A database-backed query store was tried and dropped: saved queries stay in the browser by decision (design decision 11)
- [x] 14.2 Run each DAX shape the generator produces against the real model, including `DEFINE` overrides and each filter operator; verify every shape returns without a DAX error and fix the generator where it does not
- [x] 14.3 Apply each failed spike's fallback and adjust the exported workbooks to what Excel accepted; verify the Linked table loads and refreshes in Excel, or the export is withheld with the reason (nothing had to be withheld: downloads and Format work, Excel loads the workbooks, and the row limit the service ignores is applied by the client; the Build-only case is task 13.4)

## 15. Deployed end-to-end check

- [ ] 15.1 Repeat the scenario checklist on the deployed app for the scenarios that depend on the platform (access check, permission-dependent definitions, failures by kind, downloads, format, private queries); verify each is marked in `docs/scenario-checklist.md`
- [x] 15.2 Update `README.md` with deployment steps, required tenant settings and permissions, and what results reflect about the viewer's access; verify a clean clone deploys by following it (the README points to the docs site's Install in Fabric, Register semantic models and Permissions pages, and the Pro workspace deployment was made from a fresh checkout by those steps)

## 16. Feedback from the first deployed run

Tests in this group are few and chosen for signal: one test per behaviour a viewer depends on, at one level only.

- [x] 16.1 Call DAX Formatter at the address that answers a browser, and inline the editor's icon font so fold arrows render in the deployed app; verify Format returns formatted text for a constant query and the build emits no separate font file
- [x] 16.2 Builder filters: for "is one of" and "is not one of", load the column's values from the model on request and let the viewer pick them; verify the values come from a query against the selected model and picked values reach the generated DAX
- [x] 16.3 Fields can be dragged from the Data pane and from the model diagram into the builder's wells and into the DAX editor; verify a column dropped on the columns well, and on the filters well, lands there
- [x] 16.4 The query measure dialog's expression is edited with the DAX editor's completion; verify typing `[` in it lists the model's measures
- [x] 16.5 Builder tidy-up: no edit pencil on a model measure that the query does not define, and no grey secondary text on query measures; verify the pencil is absent for a plain model measure and present for a query measure
- [x] 16.6 Model view: the "···" and collapse controls on a table work, and a table's or field's description can be read; verify collapsing a table hides its fields and the description of a described field is shown
- [x] 16.7 The builder, DAX and model views can be resized against each other, and the sizes are remembered; verify dragging a divider changes the widths and they survive a reload
- [x] 16.8 The editor's find control can be closed while its tooltips show, and its tooltips are not cut off by the view header; verify the close button closes it after hovering
- [x] 16.9 Remove tests that give no signal and code, files and docs that nothing uses; verify `npm test`, `npm run e2e`, `npm run lint` and the build pass afterwards and the scenario checklist names only tests that exist
- Moved to the docs-site change.

## 17. Hardening from the security review

Behaviour that was built from the security review and from the first deployment, and had no task. Each is already in the app; the specs now state it.

- [x] 17.1 Copy to clipboard marks a text value or a header that starts like a formula as text, and leaves numbers, dates and numeric text alone; verify `=1+1` is copied as `'=1+1` and `-5` and `-12.50` are copied unchanged
- [x] 17.2 The Format consent says the whole query text is sent, including measure definitions and filter values written in it, and that results are not; verify the dialog's text says so
- [x] 17.3 A measure's name, description, format string and expression are shown as plain text and code in the editor's hover and suggestion details, with remote images and link detection off in the editor; verify a description holding a link, an image and HTML is shown as written and an expression holding three backticks stays one code block
- [x] 17.4 Open from Excel reads builder state entry by entry, drops keys the builder does not know, and opens the query from its DAX alone when any entry is not in the builder's shape; verify state with an empty or malformed entry is refused and state the builder wrote is read unchanged
- [x] 17.5 Open from Excel refuses a file over 50 MB before reading it, and a connection file or a workbook's connections entry over 1 MB before unpacking or searching it; verify a connections entry that declares a larger size is not unpacked
- [x] 17.6 A number format that asks for more than 20 decimal places falls back to the data type's default in the grid; verify a format with 21 decimals shows the default and one with 20 is honoured
- [x] 17.7 Define and Expand stops with a message when the expanded expression passes 200,000 characters; verify a chain of measures that each refer to the next one twice stops with "the expanded expression is too long"
- [x] 17.8 Format stops waiting for the service after 20 seconds; verify a request that never answers ends as a failure that says the service did not answer in time
- [x] 17.9 A syntax error from the formatting service is shortened to 160 characters, with its line and column kept; verify a longer message is shown cut
- [x] 17.10 A deployment can turn Format off, and then the ribbon button, the key and the command palette entry all do nothing; verify the button is disabled with the reason and the key sends nothing
- [x] 17.11 A Contains filter and the value list's search find `*`, `?` and `~` as typed; verify the generated DAX escapes them and reads back as the same filter
- [x] 17.12 Workspace and model ids, the names in the picker and the hosted origin come from the git-ignored `rayfin/.env`, with placeholders in `rayfin/rayfin.yml`; verify no committed file holds an id of a deployment and the registry check fails on a literal id in a connector
- [x] 17.13 Every env file at the root and the functions' local settings are ignored by git, and env values are read by name so that a value the app does not use is not built into it; verify `git check-ignore` matches `.env`, `.env.production` and `rayfin/functions/local.settings.json`
- [x] 17.14 The model list is checked against the connectors first in the deployment build, and the comparison is skipped where there is no `rayfin/.env`; verify `npm run check:registry` fails when an entry and its connector disagree and passes on a fresh clone
- [x] 17.15 A second connector, `model2`, ships beside `model1`, so models in two workspaces can be registered; verify both connectors answer a query from the command line as the developer
- [x] 17.16 Sign-in is accepted only from the deployed app's own origin, and the script that ran the development server against the deployed backend is removed; verify `rayfin/rayfin.yml` lists the hosted origin placeholder and no localhost origin
- [x] 17.17 The development server starts in fixture mode whatever connection details a deployment has left on the machine; verify the mode is fixture with the deployed backend's address present and the development flag set
- [x] 17.18 The deployed app opens after Fabric sign-in, shows a failed sign-in with its message, and says at the top of the screen that queries run as the signed-in viewer; verify the sign-in page shows the failure's message and the signed-in app shows the note
- [x] 17.19 The status bar states the query timeout; verify it reads "Timeout 5 min"
- [x] 17.20 Open from Excel does not open a query for a registered model that is unavailable to the viewer; verify nothing is opened and the message names the model
- [x] 17.21 Format does not apply formatted text to a query that changed while it was being formatted; verify the viewer's edit is kept and a message says why

## 18. Behaviour added during the build

Behaviour that was decided while groups 1 to 14 were built and was not in the specs or in the wording of a task. Each is already in the app; the specs now state it.

- [x] 18.1 The app opens on the model the viewer used last, or the first available one; verify the second of two models is selected again after a reload
- [x] 18.2 The model picker's foot says how many registered models are available to the viewer and that queries run as the viewer, and a search with no match says so; verify the count reads three of four with the fixture models
- [x] 18.3 Platform checks on the Help tab of the deployed app run read-only queries as the signed-in viewer and give a report that can be copied; verify the button is absent in fixture mode and the report lists each check with its outcome
- [x] 18.4 Metadata read from a real model leaves out each table's internal row-number column and any relationship to a hidden table; verify neither appears for a model that has them
- [x] 18.5 The row limit takes only a whole number of at least one, and closing a tab stops waiting for its running query; verify zero leaves the limit unchanged
- [x] 18.6 The builder keeps columns ahead of measures and moves an item only within its kind, by dragging or with its move buttons; verify a column added after a measure is listed above it
- [x] 18.7 Filters offer the operators built for each data type, take list values one per line, name entries that are not of the column's type, and leave a half-filled filter out of the DAX; verify an In filter with no values does not appear in the generated query
- [x] 18.8 Removing an output field removes the sort on it, and removing a measure that exists only in the query removes it from the output and the sort; verify the generated query has no ORDER BY for a removed field
- [x] 18.9 A new query measure needs a name the query and the model do not use, an expression and a table, and is added to the output unless unticked; verify the name of a model measure is refused with the advice to use Define measure
- [x] 18.10 The Define commands on the ribbon ask which measure in a second, searchable step, and Define on a measure in the Data pane acts on that measure; verify choosing a command and then a measure defines it
- [x] 18.11 The Define commands and New query measure write their definitions into the text of a hand-written query, after its DEFINE or in a new block above it, and skip a measure the text already defines; verify a query that starts with EVALUATE gains a DEFINE block
- [x] 18.12 The builder and the notice above the canvas tell a detached query, a query that was hand-written from the start and a read-only earlier version apart, and the builder's controls are off in all three; verify each state shows its own text
- [x] 18.13 The Data pane shows what a hand-written or read-only query refers to as ticks that cannot be changed, says why, and marks a closed table that has fields in the query; verify the ticks of a DAX-only query follow its text
- [x] 18.14 Each open query keeps its own undo history, cursor, scroll position and folds, and a change from the builder reaches the editor as one edit that can be undone; verify a fold survives switching tabs
- [x] 18.15 The code editor is loaded from the app itself, and a plain text box takes its place if it cannot be loaded; verify the query can still be edited and run in the plain box
- [x] 18.16 The ribbon has a Home tab with the editing commands, Define measure, Save, Export and Open from Excel, and a Help tab that lists the keyboard shortcuts; verify the editing buttons are off while DAX query view is off
- [x] 18.17 Editor text zooms in steps of 10% between 50% and 300%; verify the zoom control stops at both ends
- [x] 18.18 Result columns are headed with the field's own name, fill the grid when they are narrower than it and shrink towards their headers before the grid scrolls sideways; verify four columns fit beside the visual
- [x] 18.19 The in-place sort puts blanks last, the in-place filter lists displayed values with a search and a tick for all, shows at most 200 at a time, and both are cleared by a new successful result; verify a second run shows the result unsorted
- [x] 18.20 "Add to query" is offered from a column's menu on any attached query, writes a filter as Not in, puts an added sort first, and is not offered for a filter on a measure or on a date with a time of day; verify a filter is added as the values that were hidden
- [x] 18.21 One of Table and Visual always stays on, a matrix is cut at 200 columns and 20,000 cells with a note, a saved mapping that no longer fits falls back to the default, and a chart's value axis is shortened for large values and percentages; verify turning the last one off leaves it on
- [x] 18.22 Messages are kept per tab, oldest first, list a cancelled run apart from failures, and a failed run leaves the earlier result under a note that says so; verify the note appears after a failure that follows a success
- [x] 18.23 Save offers the tab's name unless it is a placeholder, is off when there is nothing to save, and reads the query back when the store reports a failure, so a query that was stored is not shown as unsaved; verify a save whose last write fails leaves the tab saved with a message
- [x] 18.24 Saved queries are listed by name, a query that is already open is brought to the front, the row menu opens with a right-click, F2 renames, and the two lists of the Queries pane fold away; verify opening an open query adds no tab
- [x] 18.25 Restore asks first and warns when it would replace unsaved changes, and a preview's tab is named after the version's time, is read-only and can be run; verify a restore updates the query's open tab
- [x] 18.26 The Queries pane lists the 20 most recent runs, and a cancelled run is not recorded; verify cancelling adds nothing to Recent runs
- [x] 18.27 A model always has a query open, new queries are numbered, tabs answer the arrow keys, Home, End, Delete and a middle click, and the strip scrolls with arrows while New query stays in view; verify the New query button is visible with more tabs than fit
- [x] 18.28 The Export menu says why each export cannot be used, names files after the query, confirms how many rows were copied, and copies the older way where the browser refuses direct access to the clipboard; verify Copy and Static say there is no result before the first run
- [x] 18.29 A linked file of a query detached from the builder carries no builder state, and a connection file holds no sign-in details; verify the file of a detached query records no builder state
- [x] 18.30 Open from Excel switches to the file's model, waits for its metadata and names the tab after the file; verify a builder query for another model opens attached to the builder
- [x] 18.31 The model diagram can be panned and zoomed between 10% and 300%, stays fitted until the viewer changes it, and Reset layout puts every card back; verify Reset layout clears the remembered arrangement
- [x] 18.32 A message that is not about a run is shown above the canvas and can be dismissed; verify a failed export shows there and a later success takes it away
- [x] 18.33 In the deployed app, saved queries, versions, runs and settings are kept in the browser's local storage, by decision, to keep capacity cost low; verify the specs say so and the documentation warns that clearing the browser's data deletes them

## 20. Feedback from the second deployed run

- [x] 20.1 Show that the model's data is being loaded: an animation in the Data pane, the builder and the model view while a model's metadata is read; verify it shows while loading and goes when the metadata arrives or fails
- [x] 20.2 Model diagram: list a table's relationship fields first, show hidden tables and fields greyed out, and keep the relationship fields visible on a collapsed table; verify a collapsed table still shows the fields its relationship lines end on, and a hidden field is drawn greyed
- [x] 20.3 Results grid: size columns to their content instead of spreading a few columns across the pane, and let a column be resized by dragging its edge; verify two narrow columns sit together at the left and a dragged column keeps its width
- [x] 20.4 Show that a query is running: the results are blurred or dimmed under an animation until the new result arrives; verify it shows during a run and clears on success, failure and cancel
- [x] 20.5 Model diagram: a model's tables start collapsed the first time its diagram is shown; verify a model with no stored layout opens collapsed and a stored choice is kept
- [x] 20.6 Model picker: show how many saved queries the viewer has for each model; verify the count follows a save and a delete without a reload
- [x] 20.7 Remove the zoom control from the status bar. It was tried as a zoom of the whole working area and the owner asked for it to go; the editor keeps its own keys for text size; verify the status bar has no zoom control and the editor's text size keys still work
- [x] 20.11 Model view: a toolbar button that collapses or expands every table, with tables collapsed to begin with; verify one press expands all tables and the next collapses them
- [x] 20.8 Excel refused the connection files (`.odc`) twice, so make the Linked table and PivotTable exports workbooks that hold the connection as Power BI's Analyze in Excel writes it, and drop the connection file writer; verify Excel opens both workbooks without repair and reads the query back unchanged (`scripts/excel-open-check.ps1`)
- [x] 20.9 Results grid: let cells be selected and copied; verify a selected range pastes as one cell per value
- [x] 20.10 Confirm the two workbooks in Excel against a model, signed in, and that Open from Excel reads the query back; verify by hand and record the outcome in the design note and in `docs/using/excel.md` (the owner exported from the deployed app and opened the query again on 2026-12-09, and reported that it works)

- [x] 20.12 Model view: clicking a table or a field in the diagram highlights it in the Data pane, opening its table there; verify a field of a table that is closed in the Data pane is shown and marked
- [x] 20.13 Take the result visual out for the time being, behind one switch, so results are shown as a table only until the visual-query change brings it back; verify no Visual switch is offered and a saved query that had the visual on opens showing the table (the visual-query change brought the visual back on 10 December 2026 and took the switch out)
- [x] 20.14 Ship one connector in the template, not two, and document adding and removing a connector for each further model; verify the registry check and the build pass with one model registered, and with a second added by the documented steps

## 21. Found by the first run of the checks on GitHub

- [x] 21.1 The measure dialog's expression lost and reordered what was typed when keys arrived faster than the dialog redrew, because the dialog's own earlier text was written back over it; leave text the editor reported alone when it comes back late; verify a browser test that types with the processor slowed keeps `[Total S]` in order, and fails without the fix
- [x] 21.2 The last tab could stop up to half a pixel short of fully in view when the tabs' total width was not a whole number of pixels, as with the runner's fonts; give the strip a pixel to spare; verify the last tab is clear of the strip's edge at thirteen total widths with different fractions

## 22. Security review of 2026-12-10

- [x] 22.1 Have the model apply the row limit to a query the builder wrote, by sending it with its summary wrapped in `TOPN` and ordered as the query is sorted, and leave the query the viewer sees, saves and exports as it is; verify a unit test of the generated form, a unit test that the model client sends that form for a builder query and the text as written for any other, and a live test that the limited form returns the row the whole result starts with (it does, against a model from the command line, sorted on a measure; not yet run in a deployed app)
- [x] 22.2 Tell the viewer how many rows the model returned when a hand-written query's result is cut at the limit, in Messages and in the note on the results; verify a unit test that the model client reports the count only for a query it sent as written
- [x] 22.3 Offer Platform checks only where a deployment turns them on with `RAYFIN_PUBLIC_PLATFORM_CHECKS=on`, and leave their code out of a build that has them off; verify a build without the setting holds no file with the checks in it, and a build with it does
- [x] 22.4 Keep saved queries, versions, runs and settings apart by signed-in viewer in the deployed app, and give what was saved before to the first viewer who signs in; verify a unit test of two viewers in one storage, and of the hand-over
- [x] 22.5 Record that every registered model's name and ids reach every viewer, and that the owner accepts it; verify design decision 21 says so and why
- [x] 22.6 Keep the steps the review followed in the repository, as the skill at `.claude/skills/fabric-app-security-review/SKILL.md`, so the same review can be run again; verify git tracks the file

## 23. Found while trying the visual in a deployed app

- [x] 23.1 Attach a query that was typed or pasted before the model's metadata arrived, once it arrives, together with the query a result on screen was run from; verify a unit test of a query pasted and run before the metadata, and a browser test with slow metadata

## Workflow follow-up

- Archive the change once the deployed checklist is complete and reviewed.
