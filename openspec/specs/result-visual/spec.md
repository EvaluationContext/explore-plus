# result-visual Specification

## Purpose

The result visual shows a query's result as a chart. Every value it shows is one the model computed for exactly the point shown; when the visual needs a different grain from the query, it asks the model.

## Requirements

### Requirement: The visual never combines values itself
The system SHALL show on a visual only values that the model returned for exactly the point shown. It SHALL NOT add, average or otherwise combine the values of several rows to make one point, bar, line point or cell.

#### Scenario: Several rows for one point
- **WHEN** the rows the visual would draw from hold more than one row for the same axis and legend values
- **THEN** no chart is drawn from those rows

#### Scenario: A measure that is not additive
- **WHEN** the visual shows a ratio, an average or a distinct count at a coarser grain than the query
- **THEN** each value shown is the measure evaluated by the model at that grain, not a sum of finer values

### Requirement: The result can be shown as a table, a visual or both
The system SHALL let the viewer show the result as a table, a visual, or both side by side, with the table alone to begin with and at least one of the two always on. The visual SHALL offer stacked column, clustered column, stacked bar, clustered bar and line charts.

#### Scenario: The table alone to begin with
- **WHEN** a query is run for the first time
- **THEN** the result is shown as a table and the visual is off

#### Scenario: Showing both
- **WHEN** the viewer turns on both Table and Visual
- **THEN** the grid and the visual are shown side by side

#### Scenario: One of the two stays on
- **WHEN** only Table is on and the viewer turns it off
- **THEN** it stays on

#### Scenario: Nothing to plot
- **WHEN** no numeric field is chosen under Values, or the rows the visual draws from are all filtered out
- **THEN** the visual area says that a numeric field has to be chosen, or that there are no values to plot

#### Scenario: A result that cannot be charted
- **WHEN** the result has no numeric column
- **THEN** the visual area explains that a chart needs at least one numeric column

#### Scenario: The value axis of a chart
- **WHEN** a chart plots values of ten thousand or more, or only percentage measures
- **THEN** the value axis is labelled in a short form such as 4M, or in percent

### Requirement: A stacked chart stacks the legend's values and nothing else
The system SHALL lay the values of the legend end to end in one bar in a stacked chart, each a value the model returned, in the order of the rows. A chart with a legend SHALL start as a stacked column chart, and one without as a clustered column chart. Several values SHALL each have a bar of their own, and the system SHALL show no total for a stack.

#### Scenario: A date on the legend
- **WHEN** the query returns year-quarter, date and a measure, and the chart has the year-quarter on the axis and the date as the legend
- **THEN** the chart starts stacked: one bar for each year-quarter, with a part for each date

#### Scenario: Several values
- **WHEN** a stacked chart has a legend and two measures as values
- **THEN** each measure has a stack of its own beside the other, and no measure is laid on top of another

#### Scenario: No legend
- **WHEN** a stacked chart has no legend
- **THEN** it is drawn as the clustered chart, because there is nothing to stack

### Requirement: The table and the visual share the width as the viewer sets it
The system SHALL put a divider between the table and the visual while both are shown. The viewer SHALL be able to drag it, move it with the arrow keys, and put it back in the middle with a double-click. Neither side SHALL be made narrower than its minimum, and the position SHALL be kept for the viewer.

#### Scenario: Dragging the divider
- **WHEN** the viewer drags the divider between the table and the visual to the right
- **THEN** the table is wider and the visual narrower by that much, and the chart is drawn again to fit

#### Scenario: Kept
- **WHEN** the viewer has moved the divider and opens the app again
- **THEN** the table and the visual have the widths the viewer left them with

### Requirement: Charts are drawn in the manner of Power BI's own charts
The system SHALL draw a chart after the Fluent 2 base theme of a new Power BI report: its data colours in their order, solid pale gridlines for the values only, no axis lines, tick marks or axis titles, slim bars, a legend along the bottom with round markers and no title, smooth lines three pixels thick, the title at the top left, and large values shortened with K, M and bn.

#### Scenario: A column chart
- **WHEN** a column chart is drawn
- **THEN** it has pale horizontal gridlines, no vertical ones, no axis lines and no axis titles, and its first series is in the first colour of the theme

#### Scenario: More legend values than fit
- **WHEN** the legend has more values than fit in two rows below the chart
- **THEN** the legend lists the first of them and says how many more there are

### Requirement: The visual's fields are chosen from the query's fields
The system SHALL let the viewer choose the visual's axis and legend from the query's columns and its values from the query's numeric fields, starting with the first column as the axis, the second as the legend where there is one, and the measures as values. The visual SHALL NOT offer a field the query does not have. The visual's type and fields SHALL be kept with the query.

#### Scenario: Starting fields
- **WHEN** a query returns two columns followed by a measure
- **THEN** the first column is the axis, the second is the legend and the measure is the value

#### Scenario: Leaving a column out
- **WHEN** the query has a date and a year-quarter column and the viewer chooses the year-quarter as the axis with no legend
- **THEN** the visual uses the year-quarter alone, and the date is not part of what it shows

#### Scenario: Fields are kept
- **WHEN** the viewer changes the visual's type and fields, saves the query and opens it again
- **THEN** the visual has the saved type and fields

#### Scenario: A numeric column that is not a measure
- **WHEN** a query returns a whole-number column such as a year, a second column and a measure
- **THEN** the year is the axis and not a value

#### Scenario: A result without measures
- **WHEN** a hand-written query returns columns and no measure
- **THEN** the columns that are not numeric become the axis and the legend, and the numeric ones the values

#### Scenario: What can be chosen
- **WHEN** the viewer opens the Axis, Legend and Values pickers
- **THEN** any of the query's columns can be the axis, any other column or none the legend, and one or more numeric fields the values; taking the legend's column for the axis leaves no legend

#### Scenario: Saved fields that no longer fit the result
- **WHEN** the saved fields name a column the result no longer has, or the saved type is one the visual no longer offers
- **THEN** the starting fields for the result are used, or a column chart for the type, and the Table and Visual switches are kept

#### Scenario: Visual of an earlier version
- **WHEN** the viewer changes the visual in a read-only earlier version
- **THEN** the change shows while that tab is open and is not saved with the query

### Requirement: A visual that uses the query's own columns draws from the result
The system SHALL draw the visual from the rows already returned when the visual uses every column of the query, and SHALL make no further request to the model for it. In this case the visual SHALL follow the grid's in-place filter.

#### Scenario: Same columns
- **WHEN** the query has two columns and the visual uses one as the axis and the other as the legend
- **THEN** the visual is drawn from the result on screen and no query is sent for it

#### Scenario: In-place filter
- **WHEN** the visual is drawn from the result and the viewer filters a value out of the grid
- **THEN** the visual no longer shows that value

### Requirement: A visual that uses fewer columns asks the model for its own rows
The system SHALL send a query of the visual's own when the query that ran was attached to the builder and the visual leaves out one or more of its columns. That query SHALL be written from the query as it last ran, SHALL group by the visual's columns only and SHALL carry every filter and every query measure. It SHALL run as the signed-in viewer with the row limit of that run.

#### Scenario: A line by quarter over a query by date
- **WHEN** the query returns date, year-quarter and a measure, and the visual is a line with the year-quarter on the axis
- **THEN** the visual shows one point per year-quarter, each the measure evaluated by the model for that quarter

#### Scenario: Filters and query measures carry over
- **WHEN** the query has a filter and a query measure that overrides a model measure
- **THEN** the visual's values are computed under the same filter with the same override

#### Scenario: The builder changed after the run
- **WHEN** the viewer changes the builder after a run and refreshes the visual without running the query again
- **THEN** the visual's query is written from the query as it ran, so the visual and the table answer the same question

#### Scenario: The table is unchanged
- **WHEN** the visual has rows of its own
- **THEN** the table still shows the query's own result, at the query's grain

#### Scenario: Rows cut off
- **WHEN** the visual's query reaches the row limit
- **THEN** the visual says that it shows only the rows returned

### Requirement: The visual's rows are in the query's order
The visual's query SHALL keep the query's sort for every sorted field the visual uses, and SHALL then order by the axis and the legend.

#### Scenario: A query sorted by a measure the visual shows
- **WHEN** the query is sorted by a measure, largest first, and the visual shows that measure by fewer columns
- **THEN** the visual's rows come back largest first, and the chart is drawn in that order

#### Scenario: A query sorted by a column the visual leaves out
- **WHEN** the query is sorted by a column that the visual does not use
- **THEN** the visual's rows are ordered by its axis

### Requirement: The visual's query runs with the query, when the Visual is turned on, and on Refresh
The system SHALL run the visual's query after the query's own result arrives on Run, when the viewer turns the Visual on, and when the viewer presses Refresh on the visual. While Auto refresh is off, changing the visual's fields SHALL NOT send a query: the visual SHALL say that it is out of date and offer Refresh. Cancel SHALL stop waiting for the visual's query as well as the query. A failure of the visual's query SHALL leave the table as it is.

#### Scenario: Run
- **WHEN** the viewer presses Run with the visual on and using fewer columns than the query
- **THEN** the table shows the query's result and the visual then shows its own rows

#### Scenario: Turning the Visual on
- **WHEN** a result is showing with the Visual off, and the viewer turns it on with fields that need rows of its own
- **THEN** the visual's query runs once

#### Scenario: A change the rows already cover
- **WHEN** the visual has rows of its own and the viewer changes its type or takes one of its values away
- **THEN** the visual draws from the rows it has, and nothing is sent to the model

#### Scenario: Changing a field
- **WHEN** a result is showing and the viewer changes the visual's axis to a column that needs rows of its own
- **THEN** nothing is sent to the model, and the visual says it is out of date and offers Refresh

#### Scenario: Refresh
- **WHEN** the viewer presses Refresh on a visual that is out of date
- **THEN** the visual's query runs for its current fields, and the table is not run again

#### Scenario: A change that needs no query
- **WHEN** the viewer changes the visual's fields so that it uses every column of the query again
- **THEN** the visual draws from the result at once, with no Refresh

#### Scenario: The visual's query fails
- **WHEN** the visual's query fails
- **THEN** the visual shows the failure and its reason, Messages lists it, and the table keeps the query's result

#### Scenario: Opening a saved query
- **WHEN** a saved query with a visual is opened
- **THEN** nothing is run until the viewer presses Run

### Requirement: Refresh is a button, and Auto refresh can be turned on
The system SHALL offer Refresh as a button on the visual, standing out while the chart is waiting for rows and unavailable while the chart is drawn from the result. Beside it the system SHALL offer an Auto refresh switch, off to begin with and kept for the viewer. While it is on, a change of the visual's fields that needs new rows SHALL run the visual's query at once, and a request that a later change overtakes SHALL be dropped.

#### Scenario: Off to begin with
- **WHEN** the viewer has never changed Auto refresh
- **THEN** it is off, and a change of the visual's fields waits for Refresh

#### Scenario: A change of fields with Auto refresh on
- **WHEN** Auto refresh is on and the viewer changes the visual's legend so that the chart needs rows of its own
- **THEN** the visual's query runs at once and the chart is drawn from its rows

#### Scenario: Turning it on over a chart that is out of date
- **WHEN** the chart is out of date and the viewer turns Auto refresh on
- **THEN** the visual's query runs

#### Scenario: A change overtaken by another
- **WHEN** Auto refresh is on and the viewer changes the fields again while rows for the earlier fields are on their way
- **THEN** the chart is drawn for the later fields, and the earlier answer is neither shown nor listed in Messages

#### Scenario: Nothing to refresh
- **WHEN** the chart is drawn from the result
- **THEN** Refresh is unavailable and says why

#### Scenario: Kept for the viewer
- **WHEN** the viewer turns Auto refresh on and opens the app again
- **THEN** it is still on, for every query

### Requirement: The visual's query can be seen and taken away
The system SHALL let the viewer see the DAX of the visual's query and open it as a query of its own. Runs of the visual's query SHALL be listed in Messages with their duration and row count and SHALL NOT be added to recent runs.

#### Scenario: Viewing the query
- **WHEN** the visual has a query of its own and the viewer chooses View query
- **THEN** the DAX that produced the visual's rows is shown

#### Scenario: Opening it as a query
- **WHEN** the viewer chooses Open as a query
- **THEN** a new query tab opens with that DAX, attached to the builder, and nothing is run

#### Scenario: Messages
- **WHEN** the visual's query has run
- **THEN** Messages lists it apart from the query's run, with its duration and row count, and recent runs does not

### Requirement: A hand-written query is charted at its own grain or not at all
The system SHALL draw a visual for a query that is not attached to the builder only from the rows returned, and only when each axis and legend combination occurs on one row. Otherwise it SHALL NOT draw, and SHALL say which columns make the result more detailed than the chart and what the viewer can do.

#### Scenario: One row per point
- **WHEN** a hand-written query returns one row per category and the visual has that category on the axis
- **THEN** the chart is drawn from the result

#### Scenario: More detailed than the chart
- **WHEN** a hand-written query returns date and year-quarter and the visual has the year-quarter alone on the axis
- **THEN** no chart is drawn, and the visual says the result also varies by date and suggests adding it as the legend or querying by year-quarter
