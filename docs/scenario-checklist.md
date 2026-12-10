# Scenario checklist

The scenarios in the specs under `openspec/specs/` are checked locally by the unit tests (`npm test`) and the browser tests (`npm run e2e`), which run the app in fixture mode. The DAX shapes the builder generates are run against a real model by `npm run test:live`.

This file lists what those cannot settle: the scenarios that need the deployed app, a real model, a second viewer or Excel. It is task 15.1 of the `explore-plus-poc` change, which was archived with that task still open: see `openspec/changes/archive/2026-12-10-explore-plus-poc/tasks.md`. Write the outcome and the date in the Result column as each one is checked.

It also keeps the places where the app differs from the design mockup on purpose, where the reason is written down nowhere else.

## Cannot be tested locally

Nothing in fixture mode stands in for these.

| Capability | Scenario | What to do in the deployed app | Result |
| --- | --- | --- | --- |
| model-connection | Running a query | Run a query as a viewer whose access to the model is limited by row-level security. Confirm the rows are that viewer's. | |
| model-connection | Query-scoped definitions do not persist | Run a query that overrides a measure in `DEFINE`. Then read the model's own measure and confirm it is unchanged. |  The override works from the deployed app (Platform checks in the deployed app, 2026-12-09). The model's own measure was read unchanged from the command line the same day. |
| query-builder | Defining a measure | As a viewer who can read definitions, run a query, use Define measure on one of its measures and run again. The values are the same. | |
| query-builder | Expanding a measure | As a viewer who can read definitions, run a query, use Define and expand measure and run again. The values are the same. | |
| saved-queries | Two viewers | Saved queries are kept in the browser by decision. Save a query as one viewer. Confirm a second viewer, in their own browser, does not see the query, its versions or its runs. | |
| excel-exchange | Copy and paste | Copy a result and paste it into an Excel sheet. The sheet has a header row and one row per result row, each value in its own cell. | |
| excel-exchange | Linked export | Open the downloaded `.xlsx` in Excel, enable its content and sign in. The table fills with the query's result, and Refresh loads it again. | Works. Checked by the owner from the deployed app, 2026-12-09. |
| excel-exchange | PivotTable export | Open the downloaded `.xlsx` in Excel, enable its content and sign in. The model's tables and measures are in the PivotTable field list. | Works. Checked by the owner from the deployed app, 2026-12-09. |

## Pass locally against a stand-in

These pass in fixture mode, where the condition is simulated. The real behaviour is in the platform, so repeat each one in the deployed app.

| Capability | Scenarios | What stands in locally | What to do in the deployed app | Result |
| --- | --- | --- | --- | --- |
| model-connection | Viewer lacks permission on a model | Fixture mode always refuses Supplier Scorecard. | Open the model picker as a viewer without Build permission on one registered model. The model is listed as unavailable with the reason and cannot be selected. | |
| model-connection | Access check cannot be completed | The `fixture.probe=error` switch. | Open the app with the network blocked after sign-in, or with a model whose check fails for a reason other than permission. The model shows that the check failed and offers Retry. | |
| model-connection | DAX error; Result too large; Timeout; Viewer cancels a run | `window.__exploreFixture.failNext` and the `fixture.hang` switch. | Run a query with a DAX error: Messages shows the model's own message and the query text is unchanged. Run a query that returns more than the connector allows: Messages says the result is too large and what to do. Start a slow query and cancel it: Messages says the query may still be running and Run is available again. If a query can be made to run past five minutes, confirm it ends as timed out. |  DAX error: the model's own message comes back (Platform checks in the deployed app, 2026-12-09). Too large, cancel and timeout not checked. |
| model-metadata | Metadata loads on selection; Hidden objects are not offered; Viewer can read definitions | Made-up models held in the app. | As a viewer with write permission on the model, select it. The Data pane, builder, completion and model view show its tables and fields; hidden objects are offered nowhere and are drawn greyed in the model view, and Define measure writes the model's expression. |  Tables, columns, relationships and every measure's definition load for a viewer with write permission (Platform checks in the deployed app, 2026-12-09). Hidden objects and Define measure not checked by hand. |
| model-metadata | Viewer cannot read definitions; Metadata cannot be loaded | The `fixture.definitions=hidden` and `fixture.metadata=unavailable` switches. | As a viewer with only Build permission, select the model. Either the metadata loads and the Define commands are off with the reason, or the Data pane says the metadata is unavailable and a typed query still runs. Record which. | |
| dax-editor | Format: first use; Formatting succeeds; Formatting fails | The test answers in place of DAX Formatter. | Use Format on a query. The first use asks before sending, then the query is formatted. Where the deployment cannot reach the service, the query is unchanged and a message says why. |  DAX Formatter answers from the deployed app (Platform checks in the deployed app, 2026-12-09). The question on first use not checked by hand. |
| saved-queries | All scenarios | The browser's localStorage. | Repeat save, reopen, save over, version preview and restore, rename, duplicate and delete in the deployed app, then reload and confirm they are still there. | |
| excel-exchange | Static export | The workbook is read back by a library, not by Excel. | Open the downloaded `.xlsx` in Excel. The sheet holds the result with headers, and a numeric column can be summed. | |
| excel-exchange | File with a query but no builder state | A connection file written by hand in the shape Excel writes. | In Excel, save a workbook that holds a DAX query connection to a registered model, and open it with Open from Excel. The query opens as DAX only. Also save the app's Linked table workbook from Excel and confirm the builder state survives. | |
| excel-exchange | File downloads are blocked | The `downloads=off` switch. | Inside the Fabric portal, use each of the three file exports. Either the file downloads, or the export is unavailable with the reason and Copy to clipboard still works. Record which. |  The files download. Checked by the owner, 2026-12-09. |

## Where the app differs from the mockup on purpose

`design/mockup.html` is the agreed design. The differences below are deliberate. Differences that the specs, `design.md` or a comment in the code already explain are not repeated here.

| Mockup | App | Why |
| --- | --- | --- |
| The DAX pane header shows "F1 for commands" and the cursor position. | The header shows only "DAX query". | Deferred. The editor would have to publish its cursor position to the shell, which owns the header. F1 and Ctrl+G still work. |
| The run bar has a "Builder in sync" pill. The notice has a "Learn more" link and a close button. | No pill, no link, no close button. | The notice above the run bar says the same thing as the pill and must always be visible. There is no help page for the link to open. |
| A `+` beside the "Saved queries" heading. | None. | A new query starts from the `+` in the tab strip. |
| The ribbon has a collapse chevron. | None. | Nothing gives it a behaviour. The panes and the results collapse, not the ribbon. |
| Rows under Columns and measures have only a drag handle. | Each row also has move up, move down and remove buttons. | Reordering and removing work from the keyboard and without drag and drop. |
| A filter's values are chips on one line. | The values are typed one per line, or ticked from the column's values. | Decided during the build. The reason was not recorded. |
| The generated DAX carries comments such as "// overrides the model measure". | No comments. | The specs do not ask for them, and the builder's Query measures list says the same. |
| "Tables in query" and "Fit" sit in the model view's pane header. | They sit in a row under the header, with Reset layout and zoom. | Reset layout and zoom belong to moving cards and panning, which the model-view spec requires. |
| Model cards list up to seven fields and are drawn at full size. | Cards list every field, so Fit draws the diagram smaller in a narrow pane. | The card lists what the table has. If the small text is a problem in use, cap the rows a card shows. |
| Each model in the picker has a line of counts ("5 tables, 14 measures"). | An available model is one line with its name. | Metadata is loaded when a model is selected. Counts for every model would mean querying each one when the picker opens. |
| A saved query's menu starts with "Open in new tab". | It reads "Go to its open tab" while the query is open. | The app does not open a second copy of an open query. |
| Preview and Restore show only on the version under the pointer. | They show on every earlier version. | They are visible and reachable from the keyboard without hovering. |
| The Define commands act on "the selected measure". | Choosing a command opens a searchable list of the model's measures. | The ribbon has no selected measure to act on. |
| A result column's menu always ends with "Add to query". | It is offered once the column has a sort or filter to add, and only for a builder query. | With nothing applied there is nothing to add. |
| Only the measures are right-aligned in the grid. | Every numeric column is, so Year is too. | Year is a whole number in the model. |
