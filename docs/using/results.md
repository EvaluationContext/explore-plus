---
description: Running a query in Explore+, the row limit, what failures look like, sorting and filtering the result, and showing it as a chart
tags:
  - results
  - visual
---

# Results and Visuals

:material-play: **Run**, or Ctrl+Enter in the editor, runs the DAX shown against the selected model, as you.

The result is shown as a table, a chart, or both side by side.

## Running

- :material-close-circle-outline: **Cancel** stops the app waiting. It cannot stop the query on the model.
- :material-timer-outline: **Duration** is the round trip measured in your browser. There are no server timings.
- :material-message-text-outline: **Messages** lists the outcome of each run in the tab.

### Row Limit

A query returns 1,000 rows unless you change its limit. The limit is saved with the query, and the results say when it was reached.

Where the limit applies depends on who wrote the query:

![A query the builder wrote is wrapped in TOPN so the semantic model stops at the limit. A query written by hand is sent as written, the model returns the whole result, and Explore+ keeps the first rows](../assets/diagrams/row-limit.svg)

A [Linked table](excel.md#export) carries the limit to Excel in the same way: a query the builder wrote is exported wrapped in `#!dax TOPN`, and a query written by hand is exported as written.

## Failures

The previous result stays visible until a new query succeeds.

| Kind | What it means |
|---|---|
| Query error | The model rejected the DAX. Its own message is shown. |
| Service error | A permission or service problem. |
| Result too large | Narrow the query: filter it, or return fewer columns. A lower row limit helps a builder query, and does not help one written by hand. |
| Network error | The service could not be reached. |
| Timed out | No response within five minutes. |

## Sort and Filter

Each column header has a menu to sort by that column and filter by its values.

![A column's menu in the result grid, with sort and a list of values to filter by](../assets/screenshots/result-filter.png)

This works on the rows already returned. The query is not run again.

If the result reached the row limit, a sort or filter only covers the rows fetched. The grid says so and, for a builder query, offers :material-playlist-plus: **Add to query**, which moves the sort or filter into the builder.

Values are shown with the model's format strings.

## The Visual

:material-table: **Table** and :material-chart-bar: **Visual** show the result as a table, a chart, or both side by side. Drag the divider between the two to give one of them more room.

![The results with the table by year and category on the left, and on the right a column chart by category drawn from the visual's own query](../assets/screenshots/result-visual.png)

- **Type.** :material-chart-bar: Stacked column, clustered column, :material-align-horizontal-left: stacked bar, clustered bar or :material-chart-line: line. A chart with a legend starts as a stacked column chart.
- **Fields.** **Axis**, **Legend** and **Values** are chosen from the query's own fields. To chart a field, add it to the query.
- **Saved.** The type and the fields are saved with the query.
- **Numbers.** A chart needs at least one numeric column.

### Chart Values

Every value on a chart is one the model returned. Explore+ never adds values up, because a sum is wrong for a ratio, an average or a distinct count.

![A chart on every column of the query is drawn from the table's rows. A chart on fewer columns sends its own query, so Electronics shows the model's 40% and not 41% plus 38%](../assets/diagrams/chart-values.svg)

- :material-table: **The chart uses every column of the query.** It is drawn from the rows in the table, and follows the table's sort and filter. Nothing more is asked of the model.
- :material-database-search-outline: **The chart leaves a column out**, such as the date when the axis is the quarter. It asks the model for rows of its own: the query as you last ran it, with its filters and query measures, by the chart's columns only. The line above the chart says so, and how many rows came back.

The table keeps the query's own rows either way.

A stacked chart stacks the values of the legend. Each part is a value from the model, and no total is written on the stack. Two measures are never stacked on each other: each has a stack of its own.

### Refresh

The chart's query runs after **Run**, and when you turn **Visual** on.

A change of **Axis**, **Legend** or **Values** that needs new rows does not run it. The chart says it is out of date, and :material-refresh: **Refresh** fetches the rows. A change the chart's rows already cover, such as another type, is drawn at once.

:material-refresh-auto: **Auto refresh** fetches on every such change instead. It is off to begin with, because each fetch is a query against the model. The setting is remembered and applies to every query.

- :material-code-brackets: **View query** shows the DAX the chart sent. :material-open-in-new: **Open as a query** opens it in a new tab, attached to the builder.
- **Messages** lists the chart's runs, marked **Visual**. They are not added to your recent runs.
- **Cancel** stops waiting for the chart's query as well.
- **Row limit.** The chart's query has the query's row limit. The chart says when it was reached.

### Hand-Written Queries

A query you wrote by hand is charted from its own rows, so it needs one row for each point of the chart. If it has more, no chart is drawn, and the visual names the columns that cause it. Add one of them as the legend, or change the query.
