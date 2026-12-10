# query-results Specification

## Purpose

Shows what a query returned, as a table the viewer can sort and filter, together with how long the query took. Showing the result as a visual is specified in the `result-visual` spec.

## Requirements

### Requirement: Results are shown in a grid
The system SHALL show a successful result as a grid with one column per result column, labelled with its name and data type, and a row number. The system SHALL show the number of rows and columns returned.

#### Scenario: Successful run
- **WHEN** a query returns ten rows and four columns
- **THEN** the grid shows ten numbered rows and four labelled columns, and the counts read 10 rows and 4 columns

#### Scenario: Empty result
- **WHEN** a query succeeds and returns no rows
- **THEN** the grid shows the column headers and a message that no rows were returned

#### Scenario: Column headers
- **WHEN** a result column corresponds to a model column or measure
- **THEN** its header shows that field's own name, and the full result name is used instead when two result columns would otherwise share a header

#### Scenario: Before the first run
- **WHEN** the tab has no result yet and no query is running
- **THEN** the results say that the query's results will show up there

#### Scenario: A large result
- **WHEN** a query returns a thousand rows
- **THEN** every row can be scrolled to and the grid stays responsive

#### Scenario: A query that returns more than one table
- **WHEN** the viewer runs a query with two EVALUATE statements against a real model
- **THEN** the table of the first statement is shown and the second is not

### Requirement: Columns are sized to their content and can be resized
The system SHALL make each grid column as wide as its header and its values need, up to a limit, and SHALL keep the columns together at the left of the grid, leaving any spare width empty. The system SHALL let the viewer change the width of a column and fit it to its content. Every column SHALL be reachable, by scrolling sideways when the columns are wider than the grid.

#### Scenario: A few narrow columns
- **WHEN** a result has two narrow columns and the grid is much wider than they are
- **THEN** the two columns sit side by side at the left, each as wide as its header and values need, and the rest of the grid is empty

#### Scenario: Columns a little wider than the grid
- **WHEN** the columns are a little wider than the grid, as four columns can be in a narrow window
- **THEN** the columns close up until they fit, giving up the data type in their headers first, and no header name or value is cut short

#### Scenario: Columns much wider than the grid
- **WHEN** the columns would not fit the grid even closed up
- **THEN** they keep the width of their content, the grid scrolls sideways and every column can be scrolled to

#### Scenario: A very long value
- **WHEN** a value needs more than 420 pixels, or lies beyond the first thousand rows and is wider than any value before it
- **THEN** it ends in an ellipsis, shows in full when the pointer rests on it, and can be shown whole by widening its column

#### Scenario: Resizing a column
- **WHEN** the viewer drags the right edge of a column's header
- **THEN** the edge follows the pointer and the column becomes wider or narrower, no narrower than 64 pixels and no wider than 2,000

#### Scenario: Fitting a column to its content
- **WHEN** the viewer double-clicks the right edge of a column's header
- **THEN** the column becomes as wide as its header and its widest value need, however long that value is

#### Scenario: Resizing from the keyboard
- **WHEN** the right edge of a column's header has the keyboard focus and the viewer presses the left or right arrow key, or Enter
- **THEN** the column becomes a step narrower or wider, or is fitted to its content

#### Scenario: A resized column keeps its width
- **WHEN** the viewer has resized a column and then sorts or filters in place, looks at Messages and comes back, or runs a query that returns the same columns
- **THEN** the column has the width the viewer gave it

#### Scenario: A result with different columns
- **WHEN** the viewer has resized a column and a run returns different columns
- **THEN** every column of the new result is sized to its content

#### Scenario: Widths are not kept with the query
- **WHEN** the viewer resizes a column, saves the query and reloads the page
- **THEN** the columns are sized to their content when the query is run again

### Requirement: Cells can be selected and copied
The system SHALL let the viewer select a cell, a rectangular range of cells or every row shown in the grid, and copy the selection as tab-separated text that a spreadsheet pastes as one cell per value. The copied values SHALL be the values themselves and not their formatted text, and text that a spreadsheet would run as a formula SHALL be marked as text.

#### Scenario: Selecting a cell
- **WHEN** the viewer clicks a cell
- **THEN** that cell is selected and highlighted

#### Scenario: Selecting a range
- **WHEN** the viewer drags from one cell to another, or clicks a cell and then clicks another with Shift held
- **THEN** the rectangle of cells between the two is highlighted, including rows between them that have scrolled out of view

#### Scenario: Selecting with the keyboard
- **WHEN** the grid has the keyboard focus and the viewer presses an arrow key, with or without Shift
- **THEN** the selected cell moves one cell that way, or with Shift the range grows or shrinks that way, and the grid scrolls to keep that cell in view

#### Scenario: Selecting everything
- **WHEN** the viewer presses Ctrl+A with the keyboard focus in the grid
- **THEN** every cell of the rows shown, after the in-place sort and filter, is selected, and the rest of the page is not

#### Scenario: Copying a range
- **WHEN** the viewer presses Ctrl+C with a cell or a range selected
- **THEN** the clipboard holds one line per row with a tab between values, with no header row and with numbers written without thousands separators, as in Copy to clipboard

#### Scenario: Copying everything
- **WHEN** the viewer presses Ctrl+A and then Ctrl+C
- **THEN** the clipboard holds a header row followed by every row shown

#### Scenario: A copied value that looks like a formula
- **WHEN** a copied text value starts with a character such as an equals sign that a spreadsheet would read as a formula
- **THEN** it is copied with a leading apostrophe, so the spreadsheet keeps it as text

#### Scenario: The selection goes with the rows
- **WHEN** a new result arrives, or the viewer sorts or filters in place, or presses Escape in the grid
- **THEN** nothing is selected

### Requirement: A running query is shown over the results
The system SHALL show in the results that a query is running for as long as it runs, and SHALL keep the result of the run before it from being used during that time. Showing and removing this SHALL NOT move or resize anything in the results.

#### Scenario: Running with an earlier result on screen
- **WHEN** a query is run in a tab that already shows a result
- **THEN** the grid stays where it is, dimmed and blurred, under a note that the query is running, and cannot be sorted, filtered, selected or resized until the run ends

#### Scenario: Running with no earlier result
- **WHEN** a query is run in a tab that has no result yet
- **THEN** the results show only the note that the query is running

#### Scenario: The run ends
- **WHEN** the run succeeds, fails or is cancelled
- **THEN** the note and the dimming go; a success shows the new result, and a failure or a cancel leaves the earlier result clear and usable again

#### Scenario: Reduced motion
- **WHEN** the viewer's system asks for reduced motion
- **THEN** the note and the dimming appear at once and the note's spinner does not turn

### Requirement: Values use the model's formatting
The system SHALL display a result value using the format string of the model measure or column that the result column corresponds to, and SHALL otherwise display it according to its data type. A format string that the grid cannot honour, such as a number format with more than 20 decimal places, SHALL be passed over in favour of the default for the data type and SHALL NOT stop the result being shown.

#### Scenario: Result column matches a measure
- **WHEN** a result column corresponds to a measure whose format string is a percentage with one decimal
- **THEN** its values are displayed as percentages with one decimal

#### Scenario: No matching model object
- **WHEN** a result column does not correspond to any measure or column in the model
- **THEN** its values are displayed in a default form for their data type

#### Scenario: Format with more decimals than the grid shows
- **WHEN** a result column corresponds to a measure whose format string asks for more than 20 decimal places
- **THEN** its values are displayed in the default form for their data type, and the rest of the result is shown as usual

#### Scenario: Format with exactly 20 decimals
- **WHEN** a result column corresponds to a measure whose format string asks for 20 decimal places
- **THEN** its values are displayed with 20 decimal places

### Requirement: Duration of the last run is shown
The system SHALL show how long the last run took, measured from sending the query to receiving the result. The system SHALL NOT present a breakdown of that time or any server-side timing.

#### Scenario: Run completes
- **WHEN** a query run completes
- **THEN** the results show the elapsed time in milliseconds beside the row count

#### Scenario: A run that fails
- **WHEN** a run fails, times out or is cancelled
- **THEN** the time shown is how long that run lasted before it ended

### Requirement: Results can be sorted and filtered in place
The system SHALL let the viewer sort the grid by a column and filter it by the values of a column, acting on the rows already returned without running the query again, and SHALL let the viewer clear the sort and filters. The sort SHALL compare the values themselves and put blanks last in either direction; the filter SHALL list and compare the values as they are displayed.

#### Scenario: Sorting by a column
- **WHEN** the viewer chooses Sort descending on a column
- **THEN** the returned rows are reordered by that column and no query is run

#### Scenario: Filtering by values
- **WHEN** the viewer unticks one value in a column's filter
- **THEN** rows with that value are hidden, the row count shows how many of the returned rows remain, and no query is run

#### Scenario: Blanks when sorting
- **WHEN** the viewer sorts a column that holds blanks, ascending or descending
- **THEN** the rows with a blank in that column come last

#### Scenario: The filter's list of values
- **WHEN** the viewer opens a column's sort and filter menu
- **THEN** the menu lists the column's distinct displayed values with blanks named as such, can be searched, has a tick for all the values the search shows, and lists at most 200 values at a time, saying how many more there are

#### Scenario: What is applied is shown
- **WHEN** an in-place sort or filter is applied
- **THEN** the results say that they are sorted, filtered or both, and offer to clear all of it

#### Scenario: A filter that hides every row
- **WHEN** the viewer unticks every value of a column
- **THEN** the grid says that no rows match the filter and offers to clear it

#### Scenario: A new result starts unsorted and unfiltered
- **WHEN** a sort or filter is applied in place and the query is run again successfully
- **THEN** the new result is shown without that sort or filter

#### Scenario: A failed run keeps the sort and filter
- **WHEN** a sort or filter is applied in place and the next run fails
- **THEN** the earlier result stays as it was shown, still sorted and filtered

### Requirement: An in-place sort or filter can be moved into the query
The system SHALL warn the viewer when an in-place sort or filter is applied to a result that reached the row limit, and SHALL offer to add that sort or filter to the query instead when the query is attached to the builder.

#### Scenario: Sorting a truncated result
- **WHEN** the result reached the row limit and the viewer sorts it in place
- **THEN** the grid states that the sort covers only the rows returned and offers "Add to query"

#### Scenario: Adding to the query
- **WHEN** the viewer chooses "Add to query" for an in-place sort on an attached query
- **THEN** the builder's sort is updated to match, the DAX is regenerated and the in-place sort is cleared

#### Scenario: Adding from a column's menu
- **WHEN** the query is attached to the builder and a column has an in-place sort or filter that the builder can express
- **THEN** that column's menu offers "Add to query" whether or not the result reached the row limit

#### Scenario: Adding a sort puts it first
- **WHEN** the viewer adds an in-place sort to a query that is already sorted by another field
- **THEN** the added sort comes first in the builder's sort and the other is kept after it

#### Scenario: Adding a filter
- **WHEN** the viewer chooses "Add to query" for an in-place filter on a model column
- **THEN** the builder gains a Not in filter holding the values that were hidden, and an Is not blank filter when blanks were hidden, the DAX is regenerated and the in-place filter on that column is cleared

#### Scenario: A filter the builder cannot express
- **WHEN** the in-place filter is on a measure's column, or hides a date that carries a time of day
- **THEN** "Add to query" is not offered for it

#### Scenario: A query the builder does not own
- **WHEN** the query is DAX only, or the tab shows a read-only earlier version
- **THEN** "Add to query" is not offered

#### Scenario: A column whose name holds a bracket
- **WHEN** the viewer chooses "Add to query" for a column whose name holds a square bracket
- **THEN** the sort or filter is added for that column of that table, not for another name

### Requirement: Messages list what happened on each run
The system SHALL provide a Messages view listing the outcome of the runs in the current tab, including error messages.

#### Scenario: Failed run
- **WHEN** a run fails
- **THEN** Messages shows the time, the kind of failure and the message, and is brought to the front

#### Scenario: Successful run
- **WHEN** a run succeeds
- **THEN** Messages gains a line with the time, the number of rows and the duration, saying also when the row limit was reached, and the results stay in front

#### Scenario: Order of the messages
- **WHEN** a tab has had several runs
- **THEN** their messages are listed oldest first, with the newest in view at the bottom

#### Scenario: A cancelled run
- **WHEN** the viewer cancels a run
- **THEN** Messages lists it as cancelled, apart from the failures

#### Scenario: The earlier result after a failed run
- **WHEN** a run fails or is cancelled after an earlier run in the same tab succeeded
- **THEN** the earlier result stays in the grid under a note that the last run failed or was cancelled and that this is the result of the run before it, with a way to the messages

#### Scenario: Messages belong to the tab
- **WHEN** the viewer runs queries in two tabs
- **THEN** each tab lists only its own runs, and whichever of Results and Messages was in front in a tab is in front when the viewer returns to it
