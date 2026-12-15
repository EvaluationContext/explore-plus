# Proposal

## Why

Excel has a Power BI pane that inserts connected tables and keeps track of the ones a workbook holds, so their fields can be changed there. A Linked table from Explore+ is the same kind of table on the same kind of connection, but the pane knows nothing of it, and the only way to change its query in Excel is to edit the DAX in the connection's properties. A workbook with a table made from the pane carries two parts that a Linked table workbook lacks. Issue #14 asks for the Linked table workbook to carry them.

## What Changes

- The Linked table workbook of a query with only columns and the model's own measures carries the two parts Excel's Power BI pane writes: one naming the workbook, and one naming the table, its model, its fields and its query.
- The table in that workbook has an id, which the second part names.
- A query with a filter, a sort or a query measure, or one written by hand, gets none of this and is exported as it is today.
- The docs say which Linked tables the pane lists, and what a change made in the pane does to the query.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `excel-exchange`: a Linked table workbook describes its table to Excel's Power BI pane when the pane can describe the query.

## Impact

- **New files**: `src/excel/power-bi-pane.ts`, the query's fields as the pane describes them.
- **Changed files**: `src/excel/connected-workbook.ts` (the two parts and the table's id), `src/excel/ExcelRibbonButtons.tsx` (the export), `scripts/excel-workbooks.mts` and `scripts/excel-open-check.ps1` (Excel opens a workbook with the parts), `e2e/excel.spec.ts`, `docs/using/excel.md`, `docs/reference/limits.md`, `docs/changelog.md`.
- **Out of scope**: filters and sorts, until workbooks that hold them have been read, and the line of text the pane puts above its own tables.
