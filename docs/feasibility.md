# Feasibility: what a Fabric App can and cannot do for a DAX query builder

Researched 2026-12-08 from Microsoft Learn (`learn.microsoft.com/fabric/apps`) and the Rayfin docs (`rayfin.ai/docs`). Nothing here has been run yet. Each item is marked:

- **Documented**: the docs say it works this way.
- **Spike**: the docs are silent or contradict each other; needs a throwaway test in a deployed app.
- **Not available**: the docs say no, or there is no surface for it.

## Summary

A Fabric App can run arbitrary DAX against a semantic model as the signed-in viewer. It cannot pick an arbitrary model at runtime: every model is a connector declared in `rayfin/rayfin.yml` and deployed with `rayfin up`. So the model picker is a list the app owner registers, filtered per viewer by what they have Build on. One lead (the Fabric IQ connector) might lift that restriction and is worth a spike.

The design needs no Rayfin Functions, which keeps it deployable to a Power BI Pro workspace.

## Model selection

| Question | Answer | Status |
|---|---|---|
| Whose identity runs the query? | The signed-in viewer, via an on-behalf-of exchange. `auth.type: delegated` is the only value allowed for `fabric-semanticmodel`. | Documented |
| What does the viewer need? | Read and Build on the model, plus the tenant setting "Semantic Model Execute Queries REST API". Sharing the app does not grant access to the model. | Documented |
| Can `executeQuery` take a workspace or model ID at call time? | No. "The workspace and item IDs belong under the connector's `config:` entry in `rayfin/rayfin.yml`; the app never sends them from the browser." | Documented |
| Can one app declare several semantic model connectors, in different workspaces? | `connectors` is an array and each entry has its own `workspaceId`, so it should. No example shows two semantic model connectors, and no maximum is stated. | Spike |
| Can the app list the models a viewer can reach? | No runtime API. Discovery exists only in the CLI (`rayfin connector search`), under the developer's identity. | Not available |
| Can a Function call the Fabric or Power BI REST API as the viewer? | No. "`services.functions.auth.type` accepts only `application`, so a function cannot call an external resource as the caller." Functions run as the app owner. | Not available |
| Can the browser get the viewer's Entra token and call the REST API directly? | Not documented. Sessions are opaque and the data app template tells agents not to add direct Execute Queries calls. | Not available (as documented) |
| Fabric IQ connector (`fabriciqmcp`) | Itemless, delegated only. Its wrapper has `ask(artifactId, messages)`, `listTools()` and `callTool(name, args)`, with the artifact chosen per call. Only the `AskPowerBI` tool is named in the docs. If the endpoint also exposes discovery, schema and DAX tools, the picker could cover any model the viewer can reach. Availability depends on the tenant ("authoring support does not guarantee that the Fabric IQ backend adapter is enabled"). | Spike |

**Design consequence.** The picker lists registered connectors. On load the app probes each with a one-row query and disables the ones that fail with a permission error. Adding a model is a config change and a redeploy by the app owner.

## Query execution

| Item | Detail | Status |
|---|---|---|
| Call | `client.connectors.<name>.executeQuery({ query, resultSetRowCountLimit? }, { timeoutMs })` | Documented |
| Result | `{ status: 'success', table: { columns: [{name, dataType}], rows: unknown[][] }, requestId }` or `{ status: 'error', error: { category, message, code?, details?, recoveryHint? }, requestId }` | Documented |
| Error categories | `network`, `api` (auth, permissions, throttling), `query` (DAX error), `overflow`, `unknown` | Documented |
| Row limit | No default on the connector. The app must send `resultSetRowCountLimit`. Too-large results, and Int64 or Decimal values outside the JavaScript safe range, return `overflow`. | Documented |
| Timeout | 5 minutes, enforced by the backend. `timeoutMs` can only shorten it. | Documented |
| Rate limit | Underlying API: 120 query requests per minute per user, 40 on Pro and PPU. | Documented |
| `DEFINE MEASURE`, multiple `EVALUATE` | The deployed path uses the Power BI `executeDaxQueries` API, which takes any DAX query ("the query can have multiple evaluate statements"). The connector docs do not mention `DEFINE`. | Spike (expected to work) |
| Cancel a running query | No cancel call is documented. The app can stop waiting, not stop the query. | Not available |
| Local dev | `rayfin-local` sends queries as the developer through the JSON `executeQueries` API: no column types, capped at 100,000 rows, and that API does not support INFO functions. Metadata features may only work once deployed. | Documented |

## Model metadata (model view, data pane, completion)

There is no metadata API. Category B connectors have no schema discovery and the generated `schema.ts` holds no tables or measures. The route is DAX:

| Function | Gives | Permission note |
|---|---|---|
| `INFO.VIEW.TABLES()` | Name, Description, IsHidden, StorageMode | `[TableStorage]` and `[Expression]` only with write permission |
| `INFO.VIEW.COLUMNS()` | Name, Table, DataType, IsHidden, FormatString, DisplayFolder, SortByColumn | No remark |
| `INFO.VIEW.MEASURES()` | Name, Table, FormatString, DisplayFolder, Description, IsHidden, Expression | `[Expression]`, `[DetailRowsDefinition]`, `[FormatStringDefinition]` only with write permission |
| `INFO.VIEW.RELATIONSHIPS()` | FromTable, FromColumn, ToTable, ToColumn, FromCardinality, ToCardinality, CrossFilteringBehavior, IsActive | No remark |
| `INFO.CALCDEPENDENCY()` | Dependency graph | "Can only be run by users with write permission on the semantic model." |

`executeDaxQueries` states "Only DAX queries and INFO functions are supported", so the API accepts them. The general INFO page says INFO functions "require semantic model admin permissions", and does not say whether `INFO.VIEW.*` is exempt for Build-only users. **Spike**: run all four `INFO.VIEW.*` functions through the connector as a Build-only viewer. This gates the model view, the data pane and completion.

**Design consequences.**

- Build-only users cannot see measure expressions. They can add new query-scoped measures, but "Define" on an existing measure needs write permission on the model.
- Measure dependencies are found by parsing `[Measure]` references in the expressions the app already has, not by `INFO.CALCDEPENDENCY`.
- Diagram layout is not stored in the model. The app lays tables out itself and saves positions per user.
- If `INFO.VIEW.*` fails for Build-only users there is no fallback in the docs. The app would degrade to a DAX-only editor for those users.

## Timing

The result carries a `requestId` and nothing else: no duration, no server timings, no query plan. `executeDaxQueries` documents no diagnostics in its response either.

- **Available**: round trip measured in the browser, shown with the row count and kept in the run history.
- **Not available**: formula engine and storage engine split, storage engine queries, query plans. Those need trace events over XMLA, which the app has no route to.

**Decision (2026-12-08):** duration only. A browser-side breakdown and repeat runs were designed and dropped: without server timings they do not say why a query is slow.

## Result grid

Sorting and filtering from the column headers works on the rows already returned, in the browser, and does not run the query again. The visual reads the same sorted and filtered rows. When the row limit was hit, a sort only covers the rows fetched, so the grid flags it and offers to move the sort or filter into the builder, where it becomes `ORDER BY` or a filter argument and the model does the work.

## Result visual

Added to cover what the Fabric Explore item does. The result set can be shown as a table, a visual, or both side by side. It is drawn in the browser from the rows already returned, so it needs nothing from the platform: column, bar and line to start, with axis, legend and values mapped from the builder and editable. A chart is drawn only when the result has one row for each of its points, because the app does not add values up. The mapping is saved with the query. What Explore has that this cannot do: save the exploration as a Power BI report.

## Editor and completion

Not a platform question. Monaco is already proven inside a Fabric App (the DAX workbench in the Power BI Ideas post). Monaco ships a DAX tokenizer (`msdax`); completion, signature help and hover are a custom provider fed by the metadata above and a bundled function list. There is no DAX language server, so no error squiggles before the query runs. Code folding is built into Monaco and falls back to indentation when a language has no folding provider, which suits formatted DAX. Format Query is in the POC and follows DAX Studio in calling DAX Formatter. That is a call to a third-party service and the one place query text leaves Fabric, so the button should say so. **Spike**: whether an outbound call from the framed app is allowed at all.

Find and replace with regex, multi-cursor and line moves are Monaco built-ins. Monaco's defaults are kept (Alt+Up/Down moves a line, Ctrl+Alt+Up/Down adds a cursor, Ctrl+Shift+[ and ] fold) so it behaves like DAX query view, with two aliases added: Ctrl+Up/Down to move a line (replacing scroll by line) and Ctrl+Shift+Up/Down to add a cursor. Run is Ctrl+Enter, since F5 belongs to the browser. Ctrl+Plus, Ctrl+Minus and Ctrl+0 resize the editor text through Monaco's font zoom, changed from the editor only. Those keys are the browser's page zoom, so the app only takes them while the editor has focus.

## Export to Excel

Nothing in the docs covers file generation or download.

These follow DAX Studio's output modes. Its Linked mode, when not launched from Excel, writes an `.odc` file with the connection and the query embedded. That was the first plan here too; Excel refused the files for a Fabric workspace, so the Linked and PivotTable exports are workbooks that hold the connection as Power BI's Analyze in Excel writes it.

| Export | How | Status |
|---|---|---|
| Clipboard | Tab-separated text for pasting into Excel | App logic, no download involved |
| Static (`.xlsx`) | Workbook generated in the browser | Spike: does a download work from an app framed in the portal? |
| Linked (`.xlsx`) | Workbook with a table bound to a connection whose command is the DAX. Builder state rides along as a leading comment in the query. | Spike: same download question, and confirm Excel loads the table against a Fabric workspace |
| PivotTable (`.xlsx`) | Workbook with an empty PivotTable connected to the model, no query | Spike: same download question |
| Reopen from Excel | Upload the workbook or `.odc`, read the DAX and builder state back out | App logic |

## Saved queries and history

Rayfin data entities with a per-user row policy (the docs' pattern is `claims.sub.eq(item.user_id)`). **Documented.** In a Pro workspace the app database is PostgreSQL with a 1 GB cap; file storage and Functions are not supported there, and this design uses neither.

A saved query has a name, an optional description (shown on hover), the model it belongs to, the DAX and the builder state. Saving over a query first copies the current state into a versions entity, then prunes to the five most recent; restoring a version does the same in reverse, so nothing is lost by restoring. These are separate writes from the browser with no transaction around them (the overview says Fabric Apps "might not be suitable for" multi-step transactions). The order is chosen so a failure part-way leaves an extra version rather than a lost one, and the next save prunes it.

## DAX Studio features: what carries over

From the DAX Studio docs (`daxstudio.org/docs/features`). "POC" means cheap and worth having on day one; "Later" means feasible but not needed to prove the idea.

| DAX Studio feature | In a Fabric App | Call |
|---|---|---|
| Query Builder: Columns / Measures, Filters (operators by data type, In and Not in as a list, Between for numbers and dates), Order By, New measure, pencil to override a measure | App logic over the metadata | POC |
| Builder to editor: Edit Query sends the DAX one way; Auto Update keeps the editor text current; run style picks builder or text by what was edited last | Ours goes further (state saved, re-attach), same run rule | POC |
| Define Measure, Define Dependent Measures | Needs measure expressions, so write permission on the model | POC |
| Define and Expand Measure (inline the dependencies) | Same, plus expression rewriting | POC |
| Result formatting from model format strings | `FormatString` from `INFO.VIEW.MEASURES / COLUMNS`, matched on column name | POC |
| Query history: text, duration, row count | Rayfin data entity | POC |
| Output modes: Grid, Clipboard, Static, Linked | See Export above | POC: Grid and Clipboard. Static and Linked once the download spike passes |
| Multiple query tabs | App logic | POC |
| Function list with parameter stubs | Bundled list | POC (it also feeds completion) |
| Benchmark: N cold and N warm runs, summary and per-run detail | Warm runs only. Cold needs Clear Cache, which the app cannot call | Dropped: not worth it without server timings |
| Parameters: `@param` prompts, Merge Parameters | The connector takes no parameters, so the app substitutes values into the text before sending | Later, and useful for reusable saved queries |
| Load Power BI Performance Data: open a Performance Analyzer export and pick a visual's query | File upload and JSON parse in the browser | Later |
| Swap Delimiters (US and European separators) | Text transform | Later |
| Format Query | Calls daxformatter.com, a third-party service | POC, pending the outbound-call spike |
| Server Timings, Query Plan, All Queries traces | "Tracing requires server admin rights", and needs XMLA | Not available |
| Clear Cache, cold-cache benchmark | Needs XMLA | Not available |
| DMV list | The API does not support DMV queries | Not available |
| Model Metrics (VertiPaq Analyzer) | Needs DMVs and write access | Not available |
| Export Data (whole tables to CSV, Parquet, SQL) | Row and byte limits, and not the point of this tool | Out of scope |

## Spikes, in order

1. `INFO.VIEW.TABLES / COLUMNS / MEASURES / RELATIONSHIPS` through the connector as a Build-only viewer, deployed. Gates most of the UI.
2. Two `fabric-semanticmodel` connectors in different workspaces in one app, and what the error looks like for a viewer without Build.
3. `DEFINE MEASURE` overriding a model measure through the connector.
4. Fabric IQ connector: is it enabled in the tenant, and what does `listTools()` return?
5. File download from the deployed, framed app.
6. An outbound call to DAX Formatter from the deployed app.
7. Linked table with a DAX command: does Excel load and refresh it against a Fabric workspace, and does the leading comment survive so the app can read the builder state back?

## Spike results

### 2026-12-09, a real semantic model, as the developer through the Rayfin CLI

These ran with `scripts/run-dax.mjs` and `npm run test:live`. The CLI calls the model directly as the signed-in developer, who has write permission on that model. This is not the deployed app's route and not a Build-only viewer, so it settles less than the deployed checks will.

| Spike | Result |
|---|---|
| 1. `INFO.VIEW.*` through the connector | **Works for a viewer with write permission.** All four functions return rows, and measures come back with their expressions. Still open: a Build-only viewer, and the deployed route. |
| 3. `DEFINE MEASURE` overriding a model measure | **Works.** A query that redefines a model measure as `42` returns 42. |
| Row limit | **Truncates.** `resultSetRowCountLimit: 5` on a 296-row result returns 5 rows and succeeds. It does not raise `overflow`. |
| Generated DAX | **Valid.** Every shape the builder generates ran without error: columns only, measures only, sort, every filter operator for text, whole number, decimal number, date and boolean columns, new query measures and overrides. The model has no fixed decimal column, so those operators were not exercised. |
| Define, Define Dependent, Define and Expand | **Results unchanged.** Each returned the same rows as the query without the definitions. |

Other things learned from the real model:

- Result columns are named `Table[Column]` and `[Measure]`, with types `Int64`, `String`, `Double`, `Boolean`, `DateTime`. Dates arrive as `2025-10-01T00:00:00.000`.
- `INFO.VIEW.COLUMNS` reports types as `Integer`, `Text`, `Number`, `Date`, `True/False`, and includes each table's internal row-number column (type `RowNumber`), which the app filters out.
- A query with two `EVALUATE` statements returns only the first table.
- A DAX error comes back with the engine's message, for example `Query (1, 10) Failed to resolve name 'Nope'`.

### Deployment

`rayfin up` to the target workspace succeeded on 2026-12-09 with one `fabric-semanticmodel` connector, auth on, data and functions off. The remaining spikes run from the deployed app: Help tab, Platform checks.

### 2026-12-09, the deployed app inside the Fabric portal, as a viewer with write permission

From the report of Platform checks, with two models registered from two workspaces, and from the owner's use of the exports.

| Spike | Result |
|---|---|
| 1. `INFO.VIEW.*` through the connector | **Works on the deployed route.** Tables, columns, measures and relationships all return rows, and all 30 measures came back with an expression. Still open: a Build-only viewer. |
| 2. Two connectors in different workspaces | **Works.** The second registered model, in another workspace, answers a query from the same app. Still open: what a viewer without Build permission is shown. |
| 3. `DEFINE MEASURE` overriding a model measure | **Works.** The query returned 42. |
| 4. Fabric IQ connector | Not run. No such connector is registered and nothing in the app uses one. |
| 5. File download from the framed app | **Works.** The app runs in a cross-origin frame and the exports download. Writing to the clipboard works too. |
| 6. Outbound call to DAX Formatter | **Works.** Formatted text came back. |
| 7. Linked table in Excel | **Works, as a workbook.** Excel refused connection files; the workbooks in the form of Analyze in Excel load, and Open from Excel reads the query back. |
| Row limit | **Not applied by the service on this route.** A query sent with a limit of 2 returned all 150 rows, with no error. From the command line the same field cut the result. The app cuts the result at the limit itself, so the viewer sees the limit kept, but the whole result is fetched first. |
| DAX error | Comes back in the category `query` with the engine's own message. |

## Sources

- https://learn.microsoft.com/en-us/fabric/apps/overview
- https://learn.microsoft.com/en-us/fabric/apps/data-apps-template
- https://learn.microsoft.com/en-us/fabric/apps/connectors
- https://learn.microsoft.com/en-us/fabric/apps/licensing
- https://learn.microsoft.com/en-us/fabric/apps/functions-connect-external-resources
- https://learn.microsoft.com/en-us/fabric/apps/fabric-authentication
- https://rayfin.ai/docs/connectors
- https://rayfin.ai/docs/connectors/semantic-models
- https://rayfin.ai/docs/connectors/fabric-iq
- https://rayfin.ai/docs/reference/sdk/rayfin-connector-fabric-semanticmodel
- https://rayfin.ai/docs/reference/sdk/rayfin-connector-fabric-iq-mcp
- https://rayfin.ai/docs/reference/known-limitations
- https://github.com/microsoft/rayfin-local/blob/main/docs/differences.md
- https://learn.microsoft.com/en-us/rest/api/power-bi/datasets/execute-dax-queries
- https://learn.microsoft.com/en-us/rest/api/power-bi/datasets/execute-queries
- https://learn.microsoft.com/en-us/dax/info-functions-dax
- https://learn.microsoft.com/en-us/dax/info-view-measures-function-dax
- https://learn.microsoft.com/en-us/dax/info-calcdependency-function-dax
- https://daxstudio.org/docs/features/query-builder/
- https://daxstudio.org/docs/features/define-measure/
- https://daxstudio.org/docs/features/output-modes/
- https://daxstudio.org/docs/features/run-benchmark/
- https://daxstudio.org/docs/features/parameter-support/
- https://daxstudio.org/docs/features/traces/server-timings-trace/
