# Tasks

## 1. Export

- [x] 1.1 Give the Linked table a builder query with its row limit applied by the model, and any other query as it is written; verify with a browser test of the workbook's command for a builder query and for a hand-written one

## 2. Open from Excel

- [x] 2.1 Read a builder query back from its limited form, however it is laid out, and leave alone anything that is not that form; verify with unit tests of the parser
- [x] 2.2 Open a limited query from a file as the builder query with that row limit; verify with a unit test of the store and the browser test of the round trip

## 3. Docs

- [x] 3.1 Say on the Excel and Results pages that a Linked table stops at the row limit and that Open from Excel restores it, and add the change to the changelog; verify the strict docs build passes
