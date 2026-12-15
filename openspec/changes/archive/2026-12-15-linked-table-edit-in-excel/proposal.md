# Proposal

## Why

A Linked table's query cannot be changed from its table in Excel. Edited there, Excel puts the command on one line, with spaces where the line breaks were. The command starts with a line comment that carries the builder's state, so on one line the comment runs to the end of the command and the model is sent no query. Excel then says that the database driver does not include necessary capabilities, and the table keeps its old columns. Issue #12 reports it.

The same comparison, with a connected table made from Excel's own Power BI pane in the same workbook, showed that the Linked table refreshes in the background where the pane's table refreshes in the foreground.

## What Changes

- The builder's state is carried in a block comment, `/* explore+: … */`, which is still a comment when the command is on one line.
- Open from Excel still reads the line comment that versions up to 0.2.0 wrote, including one that Excel has already put on one line with the query.
- The linked table refreshes in the foreground, so Excel waits for the rows, as it does for a table from its own Power BI pane.
- The docs say that a `//` or `--` comment in a hand-written query comments out the rest of the query once it is edited in Excel.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `excel-exchange`: a linked query can be edited in Excel, refreshes in the foreground, and a workbook from an earlier version still opens with its builder.

## Impact

- **Changed files**: `src/excel/builder-comment.ts` (the comment's form and reading the old one), `src/excel/connected-workbook.ts` (foreground refresh), `scripts/excel-workbooks.mts` and `scripts/excel-open-check.ps1` (the Excel check reads the refresh setting), `docs/using/excel.md`, `docs/assets/diagrams/excel-round-trip.svg`, `docs/changelog.md`.
- **Out of scope**: rewriting the comments of a hand-written query. The query is exported as it is written.
