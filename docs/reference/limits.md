---
description: What Explore+ cannot do, what it leaves out by design and what has not been verified in a deployed app
tags:
  - limits
  - status
---

# Limits

What Explore+ cannot do, what it leaves out by design, and what has not been verified.

## Platform Limits

These come from what the platform gives a Fabric App. Explore+ cannot:

- Query a model that is not registered with the app.
- Change a semantic model.
- Stop a running query on the model. Cancel stops the app waiting.
- Show server timings or a query plan.
- Run DMV queries, or clear the cache.
- Mark DAX errors before the query runs.
- Return more than one table. Only the first `#!dax EVALUATE` comes back.
- Save a result as a Power BI report.

## Numbers

| Limit | Value |
|---|---|
| Row limit | 1,000 by default, set per query |
| Timeout | 5 minutes |
| Versions kept per saved query | 5 |
| Recent runs kept per model | 50 |
| Largest file Open from Excel reads | 50 MB |
| Query rate, [documented for the underlying API](https://learn.microsoft.com/en-us/rest/api/power-bi/datasets/execute-queries) | 120 a minute per user, 40 on Pro and Premium Per User |

## By Design

- :material-database-off-outline: **No database.** Saved queries, versions, recent runs and settings are kept in your browser, and clearing its site data deletes them. See [where your queries are kept](../using/saved-queries.md#storage) for why.

- :material-chart-bar: **A chart never adds values up.** A chart with fewer columns than the query asks the model for its own rows, which is one more query against the model. A query written by hand is charted from its own rows only. There is no matrix, and a chart cannot sum or average a column: use a measure. See [the visual](../using/results.md#the-visual).

## Platform Checks

What has and has not been confirmed in a deployed app. **Platform checks**, on the Help tab, test several of these. They are off unless whoever deploys the app turns them on, with `RAYFIN_PUBLIC_PLATFORM_CHECKS=on` in `rayfin/.env`: they query every registered model and call DAX Formatter once, so they are for the person deploying the app, not for every viewer.

| Question | What is known |
|---|---|
| Does a viewer with only Build permission get the model's metadata? | :material-help: Not known. It works with write permission. |
| Do results reflect each viewer's own access? | :material-help: [Documented for the connector](https://learn.microsoft.com/en-us/fabric/apps/connectors). Not checked with a second viewer or row-level security. |
| Does one app work with models in several workspaces? | :material-check: Yes. Two models in two workspaces answer queries from a deployed app. |
| Does the row limit bound what is fetched for a builder query? | :material-help: The app has the model stop at the limit. The query it sends was checked against a model from the command line, not yet in a deployed app. |
| Does Excel's Power BI pane list a Linked table as one of its own? | :material-check: Yes, for a query of columns and the model's own measures. The pane lists the table, and fields added there were saved to the same table. The pane then replaces the query and its connection with its own, so the builder's state is lost. Checked with one table from a deployed app. |
| Does the row limit bound what is fetched for a hand-written query? | :material-close: No. The model returns the whole result and the app keeps the first rows up to the limit, and says how many came back. |
| Does a chart at a coarser grain show the model's own values? | :material-help: The chart sends a query of its own. That query was checked against a model from the command line, where its values matched the measure asked for directly. Not yet confirmed in a deployed app. |
| Do file downloads work from the app inside the Fabric portal? | :material-check: Yes. |
| Does Format work from a deployed app? | :material-check: Yes. |
| Do the Linked table and PivotTable workbooks work in Excel? | :material-check: Yes, and Open from Excel reads the query back. |
| Does the builder state survive a file being saved by Excel? | :material-help: Not known. |

The research behind this page is [`docs/feasibility.md`](https://github.com/EvaluationContext/explore-plus/blob/main/docs/feasibility.md) in the repository.
