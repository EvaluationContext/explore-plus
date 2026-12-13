# query-builder Specification

## Purpose

Lets a viewer assemble a query by choosing fields, filters, query-scoped measures and sort order, produces the DAX for it, and keeps the builder and the DAX connected so a query can be reopened and changed later.

## Requirements

### Requirement: Builder holds the columns and measures of the query
The system SHALL let the viewer add, remove and reorder the columns and measures of a query in the builder, and SHALL show which of them are measures. The list SHALL keep columns ahead of measures, as the result returns them, and an item SHALL change places only with another of its own kind. Reordering and removing SHALL also be possible without dragging.

#### Scenario: Adding and reordering
- **WHEN** the viewer adds two columns and a measure and drags the second column above the first
- **THEN** the builder lists them in the new order and the result columns follow that order

#### Scenario: Columns stay ahead of measures
- **WHEN** the viewer adds a measure and then a column
- **THEN** the column is listed above the measure, and a column cannot be moved below a measure

#### Scenario: Reordering from the keyboard
- **WHEN** the viewer uses the move up or move down control of an item
- **THEN** the item changes places with its neighbour of the same kind

#### Scenario: Adding from the builder's own list
- **WHEN** the viewer chooses Add on the columns and measures list
- **THEN** a searchable list of the model's fields and the query's own measures opens, with the fields the query already has ticked, and ticking or unticking one adds or removes it

#### Scenario: Removing a field that the result is sorted by
- **WHEN** the viewer removes a column or measure that the sort names
- **THEN** the sort on it is removed with it

### Requirement: Builder filters depend on the column's data type
The system SHALL let the viewer filter the query on any column, offering operators suited to the column's data type. In and Not in SHALL accept a list of values; Between SHALL be offered for number and date columns and not for text columns. A Contains filter SHALL find its text as typed, including the characters `*`, `?` and `~`, which SHALL NOT act as wildcards.

#### Scenario: Filtering a text column with a list
- **WHEN** the viewer adds a filter on a text column, chooses In and enters three values
- **THEN** the query returns only rows where that column is one of the three values

#### Scenario: Between is not offered for text
- **WHEN** the viewer opens the operator list for a filter on a text column
- **THEN** Between is not among the operators

#### Scenario: Filtering a column that is not in the output
- **WHEN** the viewer filters on a column that is not in the columns and measures list
- **THEN** the filter applies to the query and the column does not appear in the result

#### Scenario: Operators for a text column
- **WHEN** the viewer opens the operator list for a filter on a text column
- **THEN** it offers In, Not in, Is, Is not, Contains, Starts with, Is blank and Is not blank

#### Scenario: Operators for a number or date column
- **WHEN** the viewer opens the operator list for a filter on a number or date column
- **THEN** it offers In, Not in, Is, Is not, Greater than, Greater than or equal to, Less than, Less than or equal to, Between, Is blank and Is not blank

#### Scenario: Operators for a true/false column
- **WHEN** the viewer opens the operator list for a filter on a true/false column
- **THEN** it offers Is, Is not, Is blank and Is not blank, and the value is chosen as True or False

#### Scenario: Values of a list are typed one per line
- **WHEN** the viewer types three lines into an In filter
- **THEN** each line is one value of the filter, and empty lines are skipped

#### Scenario: A value that is not of the column's type
- **WHEN** the viewer types text that is not a number into a filter on a number column, or a date that is not a real date written as year, month and day into a filter on a date column
- **THEN** that entry is not used, and the filter names the entries it could not use

#### Scenario: A filter that is still being filled in
- **WHEN** a filter has fewer values than its operator needs, such as an In filter with no values or a Between with one
- **THEN** the filter is left out of the generated DAX and the query still runs

#### Scenario: Changing the operator
- **WHEN** the viewer changes a filter's operator to one that takes fewer values
- **THEN** the filter keeps as many of its values as the new operator takes, from the first on

#### Scenario: A filter the DAX was edited to carry
- **WHEN** a hand edit in the builder's form gives a filter an operator its column's type would not be offered
- **THEN** the filter keeps that operator and it stays listed for that filter

#### Scenario: Contains with a wildcard character
- **WHEN** the viewer filters a text column with Contains and the text `*`
- **THEN** the query returns only rows where the column holds an asterisk, not every row, and the builder still shows `*` as the filter's text when the query is opened again

### Requirement: In and Not in values can be picked from the column's values
The system SHALL let the viewer load the filtered column's values from the model and tick them, beside typing them, for an In or Not in filter, which a text, number or date column offers. A tick SHALL change the filter straight away. The list SHALL be searchable and SHALL leave blanks out. Loading it SHALL NOT be recorded as a run of the query.

#### Scenario: Ticking values
- **WHEN** the viewer opens the value list of an In filter on a text column and ticks two values
- **THEN** both are values of the filter, they appear in the typed list, and the query returns only rows where the column is one of them

#### Scenario: Unticking a value
- **WHEN** the viewer unticks a value that the filter has
- **THEN** the value is removed from the filter and from the typed list

#### Scenario: A column with more values than the list shows
- **WHEN** the viewer opens the value list of a text column that has more values than the list shows
- **THEN** the list says that only the first values are shown, and searching finds values of the column that were not among them

#### Scenario: Searching for a wildcard character
- **WHEN** the viewer searches the value list of a text column that has more values than the list shows for `?`
- **THEN** only values that hold a question mark are listed

#### Scenario: Values cannot be loaded
- **WHEN** the model fails to return the column's values
- **THEN** the list shows the model's message in place of the values, and the values typed so far are kept

### Requirement: Fields can be dropped on the builder
The system SHALL add a column or measure dragged from the Data pane or the model diagram to the query's output when it is dropped on the columns and measures list, and SHALL add a filter on a column dropped on the filters list. A drop SHALL never remove a field. A list SHALL refuse a field it has no use for, and every field while the builder cannot change the query.

#### Scenario: Dropping a field on the columns and measures
- **WHEN** the viewer drags a column from the Data pane and drops it on the columns and measures list
- **THEN** the column is added to the query's output and the DAX is regenerated

#### Scenario: Dropping a field the query already has
- **WHEN** the viewer drops a column that is already in the output on the columns and measures list
- **THEN** the output is unchanged

#### Scenario: Dropping a column on the filters
- **WHEN** the viewer drags a column over the filters list and drops it
- **THEN** the list shows it will take the column while it is held there, and a filter on that column is added, the same as one added from the filters list itself

#### Scenario: A measure is refused by the filters
- **WHEN** the viewer drags a measure over the filters list
- **THEN** the list does not show as a place to drop it, and dropping it adds nothing

#### Scenario: A detached query takes no drop
- **WHEN** the query is detached or read-only and the viewer drags a field over the builder
- **THEN** neither list takes the drop and the query is unchanged

### Requirement: Builder sets the sort order
The system SHALL let the viewer choose which output columns the result is sorted by, the direction of each and their precedence.

#### Scenario: Sorting by two columns
- **WHEN** the viewer sorts by a column descending and then by a measure descending
- **THEN** the result is ordered by the column first and by the measure within it

#### Scenario: Only the output can be sorted by
- **WHEN** the viewer adds a sort
- **THEN** the fields offered are the columns and measures of the output that have no sort yet, the new sort is ascending, and adding is unavailable once every output field has one

### Requirement: Builder generates the DAX query
The system SHALL generate a formatted DAX query from the builder that returns the chosen columns and measures with the filters and sort applied, and SHALL regenerate it whenever the builder changes while the two are in sync. When the builder defines query measures but has no columns or measures in its output, the system SHALL generate the DEFINE block of those measures alone, and Run SHALL be unavailable until the output has a column or measure.

#### Scenario: Builder change regenerates DAX
- **WHEN** the builder and DAX are in sync and the viewer adds a measure in the builder
- **THEN** the DAX shown in the editor is replaced by a query that includes the new measure

#### Scenario: Empty builder
- **WHEN** the builder has no columns or measures and defines no query measures
- **THEN** no DAX is generated and Run is unavailable for the builder

#### Scenario: Query measures with nothing in the output
- **WHEN** the builder has no columns or measures and the viewer defines a measure with Define or edits the expression of a query measure
- **THEN** the DAX is the DEFINE block holding the query measures as they now are, the query stays generated from the builder, and Run is unavailable until a column or measure is added to the output

#### Scenario: The form of the generated query
- **WHEN** the builder holds columns, filters, measures, query measures and a sort
- **THEN** the DAX defines each query measure first, with its table's name in quotes, then evaluates one summary that lists the columns, the filters and the measures by name, in that order, and ends with the sort

#### Scenario: Every generated form is valid DAX
- **WHEN** a query the builder generated with at least one column or measure in its output is run against a real model, whatever the mix of columns, measures, sort, query measures and filter operators on text, whole number, decimal number, date and true/false columns
- **THEN** the model accepts it without a DAX error

### Requirement: Hand-editing the DAX detaches the query from the builder
The system SHALL mark a query as detached when the viewer edits the generated DAX by hand so that it no longer matches the builder, SHALL show that state, and SHALL stop regenerating the DAX. The builder's last state SHALL be kept.

#### Scenario: Viewer edits generated DAX
- **WHEN** the builder and DAX are in sync and the viewer changes the DAX in a way the builder cannot represent
- **THEN** the query is shown as DAX only, the builder shows it is out of date, and further builder state is not written over the DAX

#### Scenario: Regenerating from the builder
- **WHEN** a query is detached and the viewer chooses to regenerate from the builder
- **THEN** after confirmation the hand-edited DAX is replaced by the DAX generated from the builder and the query is in sync again

#### Scenario: The builder of a detached query cannot be changed
- **WHEN** a query is detached and has builder state
- **THEN** the builder shows its last state with every control turned off, and offers to regenerate

#### Scenario: The builder of a DAX-only query
- **WHEN** the query is hand-written DAX that never had builder state
- **THEN** the builder says the query is DAX only and that it has nothing to show, and that clearing the DAX or opening a new query lets one be built

#### Scenario: Clearing the DAX of a DAX-only query
- **WHEN** the viewer deletes all the text of a DAX-only query that has no builder state
- **THEN** the query is attached to an empty builder again

#### Scenario: The builder of an earlier version
- **WHEN** the tab shows a read-only earlier version of a saved query
- **THEN** the builder shows that version's state with every control turned off and says it is read-only

### Requirement: Recognisable DAX re-attaches to the builder
The system SHALL re-attach a query to the builder, updating the builder to match, when its DAX is in the form the builder generates.

#### Scenario: Hand edit that the builder can represent
- **WHEN** the viewer edits the DAX by adding a column to the query in the same form the builder would generate
- **THEN** the builder shows the added column and the query stays in sync

#### Scenario: Opening a query written elsewhere
- **WHEN** the viewer opens DAX that is not in the builder's form
- **THEN** the query is DAX only and the builder is empty

#### Scenario: A query typed before the model's fields have loaded
- **WHEN** the viewer types or pastes DAX in the builder's form before the model's metadata has arrived, and the metadata then arrives
- **THEN** the query is attached to the builder, and so is the query a result on screen was run from

### Requirement: Run executes the DAX shown
The system SHALL run the DAX currently shown in the editor, whether it came from the builder or was written by hand.

#### Scenario: Running a detached query
- **WHEN** a query is detached and the viewer runs it
- **THEN** the hand-edited DAX is executed, not the DAX the builder would generate

### Requirement: Query measures can be created and can override model measures
The system SHALL let the viewer create a measure that exists only in the query, and SHALL let the viewer override a model measure for the query only. An overriding measure SHALL be marked as an override in the builder.

#### Scenario: New query measure
- **WHEN** the viewer creates a query measure with a name and an expression and adds it to the output
- **THEN** the generated DAX defines the measure and returns it as a column

#### Scenario: Typing an expression on a slow machine
- **WHEN** the viewer types a measure's expression faster than the dialog redraws
- **THEN** the expression holds what was typed, in the order it was typed, and the cursor stays where the viewer left it

#### Scenario: Overriding a model measure
- **WHEN** the viewer defines a model measure in the query, edits that definition from the builder and changes its expression
- **THEN** the query defines that measure with the new expression, the builder marks it as a query override, and the model's measure is unchanged

#### Scenario: Only a measure the query defines can be edited from the output list
- **WHEN** the columns and measures list holds a model measure that the query does not define, and a measure that the query defines
- **THEN** only the measure the query defines offers an edit control

#### Scenario: A definition left as the model has it
- **WHEN** the viewer defines a model measure in the query and does not change its expression
- **THEN** the measure is not marked as a query override

#### Scenario: A new query measure is marked
- **WHEN** the output holds a measure that exists only in the query
- **THEN** the builder marks it as a query measure

#### Scenario: Removing a measure that exists only in the query
- **WHEN** the viewer removes a query measure that the model does not have
- **THEN** it is also taken out of the output and the sort

#### Scenario: Removing the definition of a model measure
- **WHEN** the viewer removes the query's definition of a model measure
- **THEN** the measure stays in the output and the query uses the model's own definition again

### Requirement: A new query measure is checked before it is created
The system SHALL ask for a name, a table to list the measure under and an expression when the viewer creates a query measure, and SHALL refuse a name the query already defines or the model already has, an empty name and an empty expression, saying which. A new measure SHALL be added to the output unless the viewer chooses otherwise.

#### Scenario: Name the model already has
- **WHEN** the viewer creates a query measure with the name of a model measure
- **THEN** the measure is not created, and the viewer is told to use Define measure and then edit its definition

#### Scenario: Missing name or expression
- **WHEN** the viewer leaves the name or the expression empty and chooses Create
- **THEN** the measure is not created and the empty field says what is needed

#### Scenario: Not added to the output
- **WHEN** the viewer unticks "Add to the query's output" and creates the measure
- **THEN** the query defines the measure and does not return it

#### Scenario: The table of a new measure
- **WHEN** the viewer opens the form for a new query measure
- **THEN** the table offered is the first table that already has measures, and another can be chosen

#### Scenario: Editing a definition
- **WHEN** the viewer edits a measure the query defines
- **THEN** its name cannot be changed, a model measure stays on its own table, and saving replaces the query's definition

### Requirement: The Define commands are reached from the ribbon and the Data pane
The system SHALL offer the three Define commands and New query measure in a Define measure menu on the ribbon. A Define command chosen there SHALL then ask which model measure it is for, from a searchable list. The system SHALL also offer Define measure on each measure in the Data pane, and all three Define commands in the menu of a measure in the Data pane and the model view, each acting on that measure.

#### Scenario: Choosing the measure
- **WHEN** the viewer chooses a Define command on the ribbon
- **THEN** a list of the model's measures with their tables opens, which can be searched and from which the viewer can go back to the commands, and choosing a measure runs the command on it

#### Scenario: Define from the Data pane
- **WHEN** the viewer chooses Define on a measure in the Data pane
- **THEN** the query gains a definition of that measure with the model's expression

#### Scenario: Commands on an earlier version
- **WHEN** the tab shows a read-only earlier version
- **THEN** the Define commands and New query measure are unavailable and say the version is read-only

#### Scenario: Measure the query already defines
- **WHEN** the viewer runs Define measure on a measure the query already defines
- **THEN** the query is unchanged

#### Scenario: Define from a measure's menu
- **WHEN** the viewer chooses Define dependent measures in the menu of a measure in the Data pane or the model view
- **THEN** the query gains definitions of that measure and of every measure it refers to, without a list of measures being shown

### Requirement: Define commands and new measures work on a hand-written query
The system SHALL apply the Define commands and New query measure to a query that is DAX only by writing the definitions into the query's text: after its DEFINE keyword when the query starts with one, and otherwise in a new DEFINE block above it. A measure the text already defines SHALL NOT be defined twice.

#### Scenario: Hand-written query without a DEFINE block
- **WHEN** the viewer runs Define measure on a DAX-only query that starts with EVALUATE
- **THEN** a DEFINE block holding the measure's definition is written above the query, and the rest of the text is unchanged

#### Scenario: Hand-written query that already has a DEFINE block
- **WHEN** the viewer runs Define dependent measures on a DAX-only query that starts with DEFINE
- **THEN** the new definitions are written straight after the DEFINE keyword, ahead of what was already defined

#### Scenario: Measure the text already defines
- **WHEN** the text already defines one of the measures a Define command would add
- **THEN** that measure is not added again

#### Scenario: New query measure in a hand-written query
- **WHEN** the viewer creates a query measure while the query is DAX only
- **THEN** the form says the definition is added to the DEFINE block of the text, the definition is written there, and a name the text already defines is refused

### Requirement: Query measure expressions are written with DAX completion
The system SHALL provide the DAX editor's colouring and completion where the expression of a query measure is written, offering the model's measures after an opening bracket and its tables after an opening quote, whether or not the DAX editor is on screen.

#### Scenario: Completing a measure name
- **WHEN** the viewer types an opening bracket and the start of a measure's name in the expression of a query measure
- **THEN** the model's matching measures are listed, and accepting one writes its reference into the expression

#### Scenario: Completing a table name
- **WHEN** the viewer types an opening quote in the expression of a query measure
- **THEN** the model's tables are listed

#### Scenario: The DAX view is closed
- **WHEN** the DAX view is closed and the viewer writes the expression of a query measure
- **THEN** the model's measures and tables are still offered

### Requirement: Define Measure brings a model measure into the query
The system SHALL provide a Define Measure command that adds a model measure's own expression to the query as a query-scoped definition that the viewer can then edit.

#### Scenario: Defining a measure
- **WHEN** the viewer runs Define Measure on a model measure
- **THEN** the query gains a definition of that measure with the same expression as the model's, and the query's result is unchanged

### Requirement: Define Dependent Measures includes referenced measures
The system SHALL provide a Define Dependent Measures command that defines the chosen measure and every model measure it refers to, directly or through other measures, each once.

#### Scenario: Measure that depends on two others
- **WHEN** the viewer runs Define Dependent Measures on a measure whose expression refers to a second measure, which refers to a third
- **THEN** the query defines all three, each once

#### Scenario: A dependency the query already defines
- **WHEN** the query already defines one of the measures the chosen measure refers to
- **THEN** that definition is left as it is and the others are added

#### Scenario: References inside text and comments
- **WHEN** a measure's expression holds a measure's name inside a string or a comment
- **THEN** that name is not treated as a reference

### Requirement: Define and Expand Measure inlines referenced measures
The system SHALL provide a Define and Expand Measure command that defines the chosen measure with the measures it refers to written out inside its expression, so the definition refers to no other measure, without changing the value the measure returns. The system SHALL stop with a message, leaving the query unchanged, when a referenced measure cannot be written out or when the expanded expression would be longer than 200,000 characters.

#### Scenario: Expanding a measure
- **WHEN** the viewer runs Define and Expand Measure on a measure that refers to two other measures
- **THEN** the query defines one measure whose expression contains the other two written out, and running the query returns the same values as before

#### Scenario: Expansion that would be too long
- **WHEN** the viewer runs Define and Expand Measure on a measure whose references, written out, would pass 200,000 characters, as when each measure in a chain refers to the next one twice
- **THEN** the command stops with a message that the expanded expression is too long, and the query is unchanged

#### Scenario: A reference that cannot be written out
- **WHEN** the viewer runs Define and Expand Measure on a measure that refers to a measure whose definition is not available, or that refers back to itself through other measures
- **THEN** the command stops with a message that names the measure, and the query is unchanged
