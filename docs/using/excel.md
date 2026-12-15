---
description: Sending a result or a query from Explore+ to Excel, what each export produces, and opening a query from an Excel file in the app again
tags:
  - excel
  - export
---

# Excel

:material-file-export-outline: **Export** sends a result or a query to Excel. :material-tray-arrow-up: **Open from Excel** brings a query back so you can change it.

![Export as Linked table writes a workbook with a connection to the semantic model and the DAX query, whose first line carries the builder's state. Excel runs the query as the Excel user, and Open from Excel restores the builder](../assets/diagrams/excel-round-trip.svg)

## Export

| Export | What you get | Needs |
|---|---|---|
| :material-content-copy: Copy to clipboard | The result as text, to paste into a sheet. | A result |
| :material-file-excel-outline: Static | A workbook (`.xlsx`) with a copy of the result. No connection to the model. | A result |
| :material-link-variant: Linked table | A workbook (`.xlsx`) with a table connected to the model that runs this query. Excel loads the rows when the workbook is opened, and again on Refresh. | A query |
| :material-table-pivot: PivotTable on the model | A workbook (`.xlsx`) with an empty PivotTable connected to the model, as [Analyze in Excel](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-analyze-in-excel) gives. No query. | A model |

- Copy to clipboard and Static export what the grid shows: rows you filtered out are left out.
- Numbers and dates arrive as numbers and dates, not text.
- The Linked table workbook carries the builder's state in a comment on the query's first line, which is how the query can be opened again.
- A Linked table of a query the builder wrote stops at the query's [row limit](results.md#row-limit), as the results do, and Excel does not say when it was reached. Raise the limit before you export to get more rows. A query written by hand is exported as it is written, with no limit.
- A Linked table of a query with only columns and the model's own measures is listed in Excel's Power BI pane, on **In this workbook**, where its fields can be changed. A change made there replaces the query with the pane's own, so the builder's state is lost and the workbook then opens in Explore+ as a DAX-only query. A query with a filter, a sort or a query measure, or one written by hand, is not listed.
- You can edit a linked query in Excel, from the table or in the connection's properties. Edited from the table, Excel puts the query on one line, so a `//` or `--` comment in a query you wrote by hand comments out everything after it. Use `/* */` comments in a query you mean to edit in Excel, or edit it in the connection's properties, which keep its line breaks.
- The two connected workbooks hold no rows. When one opens, Excel asks you to enable editing and content, then to sign in. Until then the linked table shows one placeholder column.
- Excel runs a linked query as the Excel user, not through Explore+, so whoever opens the workbook needs Read and Build permission on the semantic model ([permissions](../reference/permissions.md)).

## Open from Excel

Choose a workbook (`.xlsx`) or a connection file (`.odc`). The query it carries opens in a new tab.

| The file | What happens |
|---|---|
| Was exported as a Linked table from a builder query | The builder, the DAX and the row limit are restored. |
| Holds a query written by hand in the form the Linked table writes: `#!dax TOPN` around a query the builder could have written | It opens as that builder query, with the number in `#!dax TOPN` as its row limit. The rows are the same. The file cannot say which of the two it was. |
| Holds a DAX query with no builder state | It opens as a DAX-only query. |
| Points at a model that is not registered with the app | Nothing opens. A message names the model. |
| Holds no DAX query | Nothing opens. A message says so. |

The file is read in your browser.

## Unavailable Exports

If file downloads are not possible where the app is running, Static, Linked table and PivotTable on the model are shown as unavailable with the reason. Copy to clipboard still works.

!!! info "Queries That Only Define Measures"

    Linked table is unavailable while a builder query only defines measures, with nothing in its output. The DAX is then only a `#!dax DEFINE` block, which Excel could not refresh. Add a column or measure to the output first. [Query Measures](builder.md#query-measures).

In the [demo](../try-it.md), Linked table and PivotTable on the model are unavailable: its models are made up, so Excel would have nothing to connect to.
