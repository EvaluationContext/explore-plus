# Spec Delta

## MODIFIED Requirements

### Requirement: Query can be exported as a linked table
The system SHALL let the viewer download a workbook holding a table bound to a connection to the selected model whose command is the query's DAX, so that Excel loads the result into the table when the workbook is opened and on refresh, under the Excel user's own identity. A query the builder wrote SHALL carry its row limit, applied by the model. The workbook SHALL also carry the query's builder state, in a form that leaves the query able to run after it has been edited in Excel.

#### Scenario: Linked export
- **WHEN** the viewer chooses the Linked export, opens the downloaded `.xlsx` in Excel, enables its content and signs in
- **THEN** the table fills with the query's result, and refreshing it runs the query again against the model

#### Scenario: A workbook Excel accepts
- **WHEN** Excel opens the Linked workbook
- **THEN** it opens it without repairing it, and reads the query back unchanged, line breaks included, as a command that is handed to the model as it is

#### Scenario: The connection Power BI writes
- **WHEN** the connection in the Linked or the PivotTable workbook is read
- **THEN** it is property for property the connection Power BI's Analyze in Excel writes: the model named by its id alone, with the three sign-in details Excel needs for Power BI

#### Scenario: A builder query stops at its row limit
- **WHEN** the viewer exports a query the builder wrote, with a row limit of 50, as Linked
- **THEN** the workbook's command has the model keep the first 50 rows in the query's own order, so the table in Excel holds what the results hold

#### Scenario: Unsaved hand-written query
- **WHEN** the viewer exports a DAX-only query as Linked
- **THEN** the workbook carries the DAX as it is written, with no row limit added, and records that there is no builder state

#### Scenario: A query whose builder is out of date
- **WHEN** the viewer exports a query that was detached from the builder by a hand edit
- **THEN** the workbook carries the DAX as it is shown and no builder state, because the builder no longer describes that DAX

#### Scenario: What the workbook holds
- **WHEN** the viewer reads the downloaded workbook
- **THEN** it holds the query's name, the id of the model, the DAX and the builder state, and no sign-in details and no rows of the result

#### Scenario: A query edited in Excel
- **WHEN** the Excel user changes a builder query from the table, where Excel puts the command on one line
- **THEN** the builder state is still a comment and nothing more, and the changed query runs

#### Scenario: Refresh in the foreground
- **WHEN** Excel loads or refreshes the linked table
- **THEN** it waits for the rows, as it does for a table made from Excel's own Power BI pane

### Requirement: A query can be opened from Excel
The system SHALL let the viewer choose an Excel workbook or connection file and open the query it carries in a new tab, restoring the builder when the file carries builder state and opening as DAX only when it does not. A builder query that the file carries with a row limit applied SHALL open as the builder query, with that row limit.

#### Scenario: File exported by the app
- **WHEN** the viewer opens a file that was produced by the Linked export of a builder query
- **THEN** a new tab opens with the same builder state and DAX, attached to the builder, and with the row limit the query was exported with

#### Scenario: A row limit changed in Excel
- **WHEN** the Excel user has changed only the number of rows in a linked builder query
- **THEN** the query opens attached to the builder with that number as its row limit

#### Scenario: A limit the builder did not write
- **WHEN** the file's query limits its rows in any form other than the one the Linked export writes
- **THEN** it opens as a DAX-only query, as it is written

#### Scenario: A hand-written query in the export's own form
- **WHEN** the file's query was written by hand and is exactly a builder query inside the limit the Linked export writes
- **THEN** it opens attached to the builder with that number as its row limit, as an exported builder query does, because the two cannot be told apart and return the same rows

#### Scenario: File exported by an earlier version
- **WHEN** the viewer opens a file whose builder state is in the line comment that versions up to 0.2.0 wrote, on its own line or put on one line with the query by Excel
- **THEN** the builder state is read as it is from a file exported today

#### Scenario: File with a query but no builder state
- **WHEN** the viewer opens a workbook whose connection holds a DAX query that the app did not write
- **THEN** a new tab opens with that DAX as a DAX-only query

#### Scenario: File for a model that is not registered
- **WHEN** the file's connection points at a model that is not registered with the app
- **THEN** the query is not opened and a message names the model and says it is not available in the app

#### Scenario: File for a model the viewer cannot query
- **WHEN** the file's connection points at a registered model that is unavailable to the viewer
- **THEN** the query is not opened and a message names the model and says it is not available to the viewer

#### Scenario: File without a query
- **WHEN** the file contains no DAX query connection
- **THEN** nothing is opened and a message says no query was found in the file

#### Scenario: File for another registered model
- **WHEN** the file's connection points at a registered model that is available to the viewer and is not the selected one
- **THEN** the app switches to that model, waits for its metadata, and opens the query in a new tab there

#### Scenario: Name of the new tab
- **WHEN** a query is opened from a file
- **THEN** its tab is named after the file, without the file's extension

#### Scenario: A PivotTable workbook
- **WHEN** the viewer opens a workbook that the PivotTable export produced
- **THEN** nothing is opened and a message says no query was found in the file

#### Scenario: Another kind of file
- **WHEN** the viewer chooses a file that is neither a workbook nor a connection file
- **THEN** nothing is opened and a message says no query was found in the file

#### Scenario: A workbook with several connections
- **WHEN** a workbook holds several connections and only some hold a DAX query
- **THEN** the first one that holds a DAX query is opened

#### Scenario: A workbook saved by Excel
- **WHEN** Excel has stored the query's line breaks in its own escaped form
- **THEN** the query opens with its line breaks restored
