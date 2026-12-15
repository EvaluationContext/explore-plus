# Design

## Context

- The format of what the pane writes is not documented. It was read from one workbook, which held a table made from the pane with one column, two measures and a filter with no values picked.
- That workbook had two custom XML parts, each with a small part beside it naming its schema:
    - `ConnectedDatasets`, with an id for the workbook and nothing else.
    - `LiveTables`, with one `LiveTable`: the model's id and name, the id of the table on the sheet, a source of `ExcelAddIn`, and a JSON text holding the fields picked, the filters and the DAX last run.
- A field is the name of its table, its own name and `"Aggregate":"None"`. A measure also has `"HideTotal":false`.
- The table's id is the `xr:uid` attribute on the table part.
- The pane writes its own DAX: its column names differ from the builder's, and it carries no builder state.

## Goals / Non-Goals

**Goals:**
- A Linked table workbook carries what the pane's own workbook carries, where the query is one the pane can describe.
- A query the pane cannot describe is not made to look like one it can.

**Non-Goals:**
- Keeping the builder's state through a change made in the pane. The pane writes the query its own way.
- Filters and sorts. One empty filter is not enough to know how values are written.

## Decisions

1. **Only columns and the model's own measures.** The pane holds a list of fields and a list of filters. A query measure exists only in the query, so the pane has nothing to name. A sort has no place in what the pane holds. Filters have a place, but the one workbook read shows no values. When the table is changed in the pane it writes the query again from what it holds, and anything it does not hold would go without a word. So a query with any of these is not described to the pane at all. Alternative considered: describing the fields and leaving the rest out. Rejected because a filter dropped in silence changes the numbers.
2. **A measure is named with the table it is kept in.** The builder names a measure by its name alone, so the table comes from the model's metadata. Without metadata, or for a measure the model does not have, nothing is described.
3. **The parts are written as the pane wrote them.** Same element and attribute names, same order of keys in the JSON, the same schema parts and relationships, and `ExcelAddIn` as the source, since that is the only value seen. The ids of the workbook, the table and the two schema parts are made up afresh for each export.
4. **The connection, the table's name and its place on the sheet stay as they are.** The pane's own workbook names its connection after the model and puts a line of text above the table. Nothing read so far says the pane depends on either, and the query's name on the connection is how the Excel user tells queries apart.

## Checked in Excel

The owner exported a query of one column and two measures from a deployed app and opened it in Excel (2026-12-15).

- The pane listed the table on **In this workbook**.
- Two fields added there with **Edit table** were saved, and the table stayed on its sheet with its name.
- The pane replaced what it changed with its own: a new connection named after the model, a new id for the table and for the workbook, its own DAX with a cap of 500,000 rows, and its own column names. The builder's comment was gone, and the table no longer loads when the workbook is opened.
- The pane wrote a filter with no values for a field it added, beside the empty list of filters the export had written, so an empty list is accepted.
- Open from Excel reads the changed workbook as a DAX query with no builder state.

## Risks / Trade-offs

- The check was of one table. A query with many fields, or names with unusual characters, has not been tried in the pane.
- If the pane rejects the parts, the table still works as a plain linked table: the parts are not what Excel refreshes from.
- A change made in the pane replaces the query with the pane's own, so the builder's state is lost and Open from Excel then opens it as DAX only. The docs say so.
