# excel-exchange Specification

## Purpose

Moves work between the app and Excel in both directions: a result or a live query goes to Excel, and a query that was sent to Excel can be opened in the app again to change it.

## Requirements

### Requirement: Result can be copied to the clipboard
The system SHALL copy the current result, with column headers, to the clipboard in a form that pastes into Excel as one cell per value, respecting any in-place sort and filter.

#### Scenario: Copy and paste
- **WHEN** the viewer chooses Copy to clipboard and pastes into an Excel sheet
- **THEN** the sheet has a header row and one row per result row, each value in its own cell

#### Scenario: Nothing to copy
- **WHEN** there is no result
- **THEN** the copy command is unavailable

#### Scenario: The copy is confirmed
- **WHEN** the viewer copies a result of ten rows
- **THEN** a message says that ten rows were copied

#### Scenario: Values are copied as Excel reads them
- **WHEN** the result holds numbers with thousands separators in the grid, dates and blanks
- **THEN** numbers are copied without separators, dates in year, month and day order with the time only when there is one, and a blank as an empty cell

#### Scenario: The browser refuses direct access to the clipboard
- **WHEN** the browser does not let the app write to the clipboard directly, as inside the Fabric portal's frame
- **THEN** the copy is made the older way, and a message says the result could not be copied if that is refused too

### Requirement: The Export menu says why an export cannot be used
The system SHALL offer Copy to clipboard, Static, Linked table and PivotTable on the model in an Export menu on the ribbon, each with a line saying what it produces. An export that cannot be used at that moment SHALL stay listed and SHALL say why. A file SHALL be named after the query, or after the model for the PivotTable file, with characters a file name cannot hold removed.

#### Scenario: No result yet
- **WHEN** the query has not returned a result
- **THEN** Copy to clipboard and Static say that there is no result yet and that the query has to be run first

#### Scenario: An empty query
- **WHEN** the query has no text
- **THEN** Linked table says that the query is empty

#### Scenario: A query that only defines measures
- **WHEN** the builder defines query measures and has no columns or measures in its output, so the DAX is the DEFINE block alone
- **THEN** Linked table says that the query only defines measures and that a column or measure has to be added to its output first

#### Scenario: Naming the file
- **WHEN** the viewer exports a query whose name holds a slash or a colon
- **THEN** the file is named after the query without those characters

#### Scenario: An export that fails
- **WHEN** creating a workbook fails
- **THEN** a message says which export failed and why, and a later export that succeeds takes the message away

### Requirement: Copied text that starts like a formula stays text in Excel
The system SHALL copy a text value or a column header that starts with `=`, `+`, `-` or `@`, or with a tab or a carriage return, with a leading apostrophe, which Excel reads as a text marker and does not show, so that Excel keeps it as text and does not run it as a formula. Numbers, dates and text that is only a number SHALL be copied unchanged.

#### Scenario: Text that starts like a formula
- **WHEN** the result holds the text value `=1+1` and the viewer copies it and pastes into an Excel sheet
- **THEN** the cell holds the text `=1+1` and nothing is calculated

#### Scenario: A header that starts like a formula
- **WHEN** a result column's header starts with `=`
- **THEN** the header is copied marked as text in the same way

#### Scenario: Negative numbers and numeric text
- **WHEN** the result holds the number -5 and the text value `-12.50`
- **THEN** both are copied unchanged and paste into Excel as numbers

### Requirement: Result can be downloaded as a static workbook
The system SHALL let the viewer download the current result as an Excel workbook containing a copy of the data, with numbers and dates stored as numbers and dates and formatted as in the grid.

#### Scenario: Static export
- **WHEN** the viewer chooses the Static export
- **THEN** an `.xlsx` file is downloaded whose sheet holds the result with headers, and numeric columns can be summed in Excel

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

### Requirement: Model can be opened as a PivotTable source
The system SHALL let the viewer download a workbook with an empty PivotTable connected to the selected model, without a query, with the same parts as the workbook Power BI's Analyze in Excel gives.

#### Scenario: PivotTable export
- **WHEN** the viewer chooses the PivotTable export, opens the downloaded `.xlsx` in Excel, enables its content and signs in
- **THEN** the PivotTable's field list shows the model's tables and measures

#### Scenario: A workbook Excel accepts
- **WHEN** Excel opens the PivotTable workbook
- **THEN** it opens it without repairing it and finds one PivotTable on a connection to the model's cube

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

### Requirement: A file opened from Excel is not trusted
The system SHALL treat a file chosen for Open from Excel as one that could have come from anyone. Builder state in the file SHALL be used only when every entry in it has the shape the builder writes, and anything in it that the builder does not know SHALL be dropped. A file larger than 50 MB SHALL be refused before it is read, and a connection larger than 1 MB before it is unpacked or searched.

#### Scenario: Builder state that the builder did not write
- **WHEN** the builder state in the file has an entry the builder could not have written, such as a field without a name, an operator the builder does not have, or a list far longer than the builder makes
- **THEN** the file's builder state is not used, the query opens from its DAX alone as a file without builder state does, and the tabs already open are unaffected

#### Scenario: Builder state with something extra in it
- **WHEN** every entry of the builder state has the builder's shape and some entries also carry content the builder does not know
- **THEN** the query opens as it would without the extra content, and the extra content is dropped

#### Scenario: File too large
- **WHEN** the viewer chooses a file larger than 50 MB
- **THEN** the file is not read and a message names it and says it is too large to open here

#### Scenario: Connection too large
- **WHEN** the viewer chooses a connection file larger than 1 MB, or a workbook whose list of connections is larger than 1 MB when unpacked
- **THEN** the connection is not unpacked or searched, nothing is opened and a message says no query was found in the file

### Requirement: Exports that the platform does not allow are withheld
The system SHALL show only the export options that work in the environment it is running in, and SHALL say why an option is missing.

#### Scenario: File downloads are blocked
- **WHEN** the app is running where file downloads are not possible
- **THEN** the Static, Linked and PivotTable exports are shown as unavailable with the reason, and Copy to clipboard still works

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
