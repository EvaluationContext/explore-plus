# Tasks

## 1. The builder's comment

- [x] 1.1 Write the builder's state as a block comment and read it back, with the query on its own lines or on one line as Excel leaves it; verify with unit tests of the comment
- [x] 1.2 Keep reading the line comment of earlier versions, on its own line or put on one line with the query; verify with a unit test of each form

## 2. Refresh

- [x] 2.1 Turn background refresh off on the linked table and leave the PivotTable connection as it is; verify with a unit test of the workbook's parts and with `scripts/excel-open-check.ps1`, which opens the workbook in Excel and reads the setting

## 3. Docs

- [x] 3.1 Say on the Excel page that a linked query can be edited in Excel and what happens to line comments, redraw the comment in the round-trip diagram, and add the change to the changelog; verify the strict docs build passes
