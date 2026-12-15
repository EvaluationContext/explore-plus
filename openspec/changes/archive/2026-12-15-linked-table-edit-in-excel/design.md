# Design

## Context

- The Linked table workbook holds a table bound to a connection whose command is the builder's state as a comment, then the DAX. Open from Excel reads the comment back.
- Excel has two places to change a linked query. The connection's properties keep the command's line breaks. Edited from the table, the command is put on one line, with a space for each half of a line break. A command copied from there read `// explore+: <state>  EVALUATE  SUMMARIZECOLUMNS (      'Product'[Category],  …`.
- A workbook holding both a Linked table and a table made from Excel's Power BI pane was read part by part. The connection strings, command type and table formatting were the same. The pane's table had background refresh off and the Linked table had it on.

## Goals / Non-Goals

**Goals:**
- A linked query written by the builder can be changed in Excel's connection properties.
- Workbooks exported before this change still open in the app with their builder.

**Non-Goals:**
- Making a hand-written query with line comments safe to edit in Excel. Its text is the viewer's and is exported unchanged.
- Turning refresh on open off. The workbook ships with no rows, so the first open has to load them.

## Decisions

1. **A block comment carries the builder's state.** `/* explore+: <state> */` ends where it says it ends, whatever Excel does to the line breaks. The state is base64, which has no `*`, so it cannot end the comment early. Alternative considered: keeping the line comment and moving the state to a custom part of the workbook. Rejected because the comment travels with the query when it is copied to another workbook or a connection file, and a custom part does not.
2. **The old line comment is still read.** A workbook from version 0.2.0 or earlier opens with its builder. One whose command Excel has already put on one line is read too: the first word after `explore+:` is the state, and the query starts at `EVALUATE` or `DEFINE`.
3. **The linked table refreshes in the foreground.** That is what Excel's Power BI pane sets on its own tables. Excel waits for the rows, so a formula or a Refresh All that depends on the table sees them. The PivotTable workbook is left as Analyze in Excel writes it.

## Risks / Trade-offs

- An edit made in Excel against the model has been checked by hand with the old comment, where it failed. With the new comment it is covered by unit tests of the command on one line, and by Excel opening the workbook and reading the command back unchanged. The owner then repeated the edit in Excel against a model, from the table and in the connection's properties (2026-12-15).
