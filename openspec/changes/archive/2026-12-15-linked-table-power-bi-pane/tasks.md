# Tasks

## 1. The query's fields

- [x] 1.1 Turn a builder query of columns and model measures into the pane's list of fields, naming each measure's table from the metadata, and give nothing for a query with a filter, a sort, a query measure or a measure the model lacks; verify with unit tests of both

## 2. The workbook

- [x] 2.1 Write the two parts, their schema parts and relationships, and the table's id, only when fields are given; verify with a unit test of the workbook's parts, and with `scripts/excel-open-check.ps1`, which opens the workbook in Excel and finds the table part
- [x] 2.2 Give the Linked table export the fields of the query being exported; verify with a browser test of a query the pane can describe and one it cannot

## 3. Docs

- [x] 3.1 Say on the Excel page what the workbook carries for the pane, list on Limits that the pane's side is not confirmed, and add the change to the changelog; verify the strict docs build passes

## 4. In Excel, by hand

- [x] 4.1 Open an exported workbook in Excel against a model and see whether the Power BI pane lists the table, and what a change made there does to the query; record the answer on Limits
