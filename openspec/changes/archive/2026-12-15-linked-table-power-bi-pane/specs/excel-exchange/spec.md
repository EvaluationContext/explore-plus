# Spec Delta

## ADDED Requirements

### Requirement: A linked table is described to Excel's Power BI pane
The Linked workbook SHALL carry what Excel's Power BI pane keeps for a connected table of its own, naming the model and the query's fields, when the query holds only columns and the model's own measures. For any other query the workbook SHALL carry none of it, because the pane writes a table's query again from what it keeps and would drop the rest.

#### Scenario: A query the pane can describe
- **WHEN** the viewer exports a builder query that holds only columns and the model's own measures as Linked
- **THEN** the workbook also holds the model's id and name, each field with the table it belongs to, the query, and an id for the table that ties the two together

#### Scenario: A query the pane cannot describe
- **WHEN** the viewer exports a query with a filter, a sort or a query measure, or a query written by hand
- **THEN** the workbook holds nothing for the pane and is the workbook it would otherwise be

#### Scenario: The pane lists the table
- **WHEN** the Excel user opens the Power BI pane in a Linked workbook that describes its table
- **THEN** the table is listed among the workbook's connected tables, and its fields can be changed there

#### Scenario: A table changed in the pane
- **WHEN** the Excel user changes the table's fields in the pane
- **THEN** the query is the pane's own from then on, without the builder state, and the workbook opens in the app as a DAX-only query

#### Scenario: A workbook Excel accepts
- **WHEN** Excel opens a Linked workbook that describes its table to the pane
- **THEN** it opens it without repairing it and reads the pane's part

#### Scenario: Nothing about the viewer
- **WHEN** the parts for the pane are read
- **THEN** the ids in them, other than the model's, were made up for that export, and nothing in them names the viewer or the tenant
