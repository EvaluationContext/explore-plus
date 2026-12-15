# Proposal

## Why

The results grid stops at the query's row limit, and for a query the builder wrote the model itself stops there. The Linked table export does not. Excel runs the query as it is written, with no limit, each time the workbook is opened or refreshed, so a query that shows 1,000 rows in Explore+ can ask the model for every row from Excel. The connected table that Excel's own Power BI pane makes caps its query with `TOPN`. Issue #13 asks for the Linked table to carry the query's own limit.

## What Changes

- For a query the builder wrote, the Linked table's command is the query with its row limit applied by the model: the same text the app sends when the query is run.
- A hand-written query is exported as it is written, as it is today.
- Open from Excel reads the limited query back as the builder query it was made from, and the new tab has that row limit.
- The docs say that the Linked table stops at the row limit.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `excel-exchange`: the Linked table carries a builder query with its row limit, and Open from Excel restores the query and the limit.
- `model-connection`: the query with the limit in it is no longer only sent. It is also what a Linked table holds.

## Impact

- **Changed files**: `src/builder/parse.ts` (reading the limited form back), `src/excel/ExcelRibbonButtons.tsx` (the export), `src/app/store.ts` (opening a limited query), `e2e/excel.spec.ts`, `docs/using/excel.md`, `docs/using/results.md`, `docs/changelog.md`.
- **Out of scope**: limiting a hand-written query, and telling the Excel user that the table stopped at the limit. Excel has nowhere to say so.
