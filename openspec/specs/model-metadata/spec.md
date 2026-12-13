# model-metadata Specification

## Purpose

Gives the viewer and the rest of the app a picture of the selected model's tables, columns, measures and relationships, and defines what happens when the viewer's permission hides some or all of it.

## Requirements

### Requirement: Model metadata is loaded for the selected model
The system SHALL load the selected model's tables, columns, measures and relationships when the model is selected, including the objects the model marks as hidden. The system SHALL NOT offer a hidden object where the viewer picks a table or a field. The model view SHALL show hidden objects, marked as hidden. A query that refers to a hidden object SHALL be treated as one that refers to any other.

#### Scenario: Metadata loads on selection
- **WHEN** the viewer selects an available model
- **THEN** the model's tables, with their columns and measures, become available to the Data pane, builder, editor completion and model view

#### Scenario: Hidden objects are not offered
- **WHEN** the model contains a hidden table, column or measure
- **THEN** that object does not appear in the Data pane, the builder's pickers, the list of measures to define, the tables a query measure can be listed under or editor completion, and the model view draws it marked as hidden

#### Scenario: Query refers to a hidden field
- **WHEN** a query refers to a hidden column, written by hand or dragged out of the model view
- **THEN** the model view highlights the field as used, a builder filter on it offers the comparisons of its data type, and its values in the results are formatted with its format string

#### Scenario: Viewer refreshes metadata
- **WHEN** the viewer asks to refresh the model metadata
- **THEN** the metadata is loaded again and the Data pane and model view reflect any change

#### Scenario: Relationship to a hidden table
- **WHEN** a relationship joins a visible table to a hidden one
- **THEN** the relationship is kept, and the model view draws it to the hidden table

#### Scenario: Columns the model keeps for itself
- **WHEN** the model reports a table's internal row-number column
- **THEN** that column does not appear in the Data pane, completion or model view

#### Scenario: Metadata is loaded once per model
- **WHEN** the viewer switches to another model and back without refreshing
- **THEN** the first model's metadata is shown again without being loaded a second time

### Requirement: Loading metadata is shown with an animation
The system SHALL show, while the selected model's metadata is being read, that the Data pane, the builder and the model view are loading, with a quiet animation in each. The animation SHALL end when the metadata arrives or cannot be loaded, and SHALL be still for a viewer whose device asks for reduced motion. Each of the three SHALL also say that the model is loading to a screen reader.

#### Scenario: While metadata is loading
- **WHEN** the selected model's metadata has not arrived yet
- **THEN** the Data pane shows grey rows where its tables will be and the builder shows its wells in grey outline, both with a sheen moving across them, and the model view shows a turning ring beside the words that the model's tables are loading

#### Scenario: Metadata arrives
- **WHEN** the metadata arrives
- **THEN** the animation is replaced by the model's tables in the Data pane, the wells in the builder and the diagram in the model view

#### Scenario: Metadata cannot be loaded
- **WHEN** loading the metadata fails
- **THEN** the animation is replaced by the message that metadata is unavailable, with its reason

#### Scenario: Refreshing metadata
- **WHEN** the viewer asks to refresh the model metadata
- **THEN** the three show that they are loading again until the metadata arrives

#### Scenario: Reduced motion
- **WHEN** the viewer's device asks for reduced motion
- **THEN** the grey rows, the outline and the ring are shown without moving

### Requirement: The deployed app reads metadata with queries run as the viewer
The system SHALL read the selected model's tables, columns, measures and relationships in the deployed app by running the model's own information functions as queries under the viewer's identity, through the same route as any other query. What the viewer is shown SHALL be what the model returns to that viewer.

#### Scenario: Viewer with write permission on the model
- **WHEN** a viewer with write permission on the model selects it
- **THEN** its tables, columns, measures and relationships are shown, and measures come with their expressions

#### Scenario: The model refuses the information queries
- **WHEN** the model does not answer the information queries for the viewer
- **THEN** metadata is unavailable for that viewer, with the model's message as the reason

### Requirement: Data pane lists fields by table
The system SHALL show a Data pane listing each table with its measures and columns, with a search box that filters by table or field name.

#### Scenario: Browsing fields
- **WHEN** the viewer expands a table in the Data pane
- **THEN** its measures and columns are listed, with measures distinguishable from columns

#### Scenario: Searching fields
- **WHEN** the viewer types into the Data pane search box
- **THEN** only tables and fields whose name contains the text remain, with matching tables expanded

#### Scenario: Search matches a table's name
- **WHEN** the text the viewer types is part of a table's name
- **THEN** that table is listed with all of its fields

#### Scenario: Search matches nothing
- **WHEN** no table or field name contains the text
- **THEN** the pane says that no tables or fields match it

### Requirement: Fields can be added to the query from the Data pane
The system SHALL let the viewer add a field to the query from the Data pane, by ticking it, by dragging it onto the builder or into the editor, by double-clicking it or from its menu, and SHALL show which fields the current query uses. While the builder cannot change the query, the ticks SHALL show every field the DAX refers to and SHALL NOT be changeable.

#### Scenario: Ticks of a hand-written query
- **WHEN** the query is DAX only and its text refers to a column and a measure
- **THEN** both are shown ticked, and a tick cannot be changed: resting on one says the DAX was edited by hand and that the field can be dragged into the editor instead

#### Scenario: Ticks of an earlier version
- **WHEN** the tab shows a read-only earlier version
- **THEN** the fields it refers to are shown ticked, and resting on a tick says the version is read-only

#### Scenario: A closed table with fields in the query
- **WHEN** a table is not expanded and the query uses one of its fields
- **THEN** the table is marked as having fields in the query

#### Scenario: Dropping a field on a read-only version
- **WHEN** the tab shows a read-only earlier version and the viewer drags a field over the editor
- **THEN** the editor does not take the field

#### Scenario: Ticking a field while the builder is in sync
- **WHEN** the viewer ticks a column or measure and the builder is in sync with the DAX
- **THEN** the field is added to the builder's columns and measures and the DAX is regenerated

#### Scenario: Unticking a field
- **WHEN** the viewer unticks a field that the builder contains
- **THEN** the field is removed from the builder and the DAX is regenerated

#### Scenario: Dragging a field into the editor
- **WHEN** the viewer drags a column or measure from the Data pane into the editor
- **THEN** a correctly quoted reference to that field is inserted at the drop position

#### Scenario: Releasing a field while still moving
- **WHEN** the viewer drags a field over several lines of the editor and releases it without pausing
- **THEN** a mark shows where the field will land as the pointer moves, and the reference is inserted where it was released

### Requirement: Measure definitions depend on the viewer's permission
The system SHALL show a measure's definition and offer the Define commands only when the model returns that definition to the viewer. Where it does not, the system SHALL disable those commands and explain that write permission on the model is needed, while still allowing new query measures.

#### Scenario: Viewer can read definitions
- **WHEN** the model returns measure expressions to the viewer
- **THEN** the Define commands are available on measures and completion shows a measure's expression

#### Scenario: Viewer cannot read definitions
- **WHEN** the model returns measures without expressions
- **THEN** the Define commands are disabled with an explanation, and the viewer can still create a new query measure

#### Scenario: Some measures come back without an expression
- **WHEN** the model returns expressions for some measures and not for others, and the viewer runs a Define command on one without
- **THEN** the command stops with a message that the definition of that measure is not available from the model, and the query is unchanged

#### Scenario: A model with no measures
- **WHEN** the selected model has no visible measures
- **THEN** the Define commands are unavailable and say that the model has no measures

### Requirement: The app remains usable without metadata
The system SHALL keep the editor, running queries, results and saved queries working when model metadata cannot be loaded, and SHALL show the Data pane, builder and model view as unavailable with the reason.

#### Scenario: Metadata cannot be loaded
- **WHEN** loading metadata fails for the selected model
- **THEN** the Data pane, builder and model view show that metadata is unavailable and why, and the viewer can still write and run DAX in the editor

### Requirement: A field can be added with a double-click
The system SHALL add a field to the query when the viewer double-clicks it in the Data pane: to the builder's output while the builder can change the query, and otherwise into the DAX editor at its cursor. A double-click SHALL never remove a field.

#### Scenario: Double-clicking a field while the builder is in sync
- **WHEN** the viewer double-clicks a column in the Data pane and the builder can change the query
- **THEN** the column is added to the builder's output and the DAX is regenerated

#### Scenario: Double-clicking a field the output already has
- **WHEN** the viewer double-clicks a field that is already in the builder's output
- **THEN** the output is unchanged

#### Scenario: Double-clicking a field in a hand-written query
- **WHEN** the query is DAX only and the viewer double-clicks a measure in the Data pane
- **THEN** a correctly quoted reference to the measure replaces the editor's selection, and the cursor is after it

#### Scenario: Double-clicking a field on a read-only version
- **WHEN** the tab shows a read-only earlier version and the viewer double-clicks a field
- **THEN** the query is unchanged

### Requirement: A field has a menu of what can be added from it
The system SHALL open a menu on a field in the Data pane when the viewer right-clicks it, or presses the menu key or Shift+F10 on it. The menu SHALL offer Add to builder and Add to DAX query, and on a measure the three Define commands. A command that cannot run SHALL be shown turned off with the reason. Adding to the DAX query SHALL show the DAX editor when it is not on screen.

#### Scenario: The menu of a measure
- **WHEN** the viewer right-clicks a measure in the Data pane
- **THEN** a menu opens at the pointer with Add to builder, Add to DAX query, Define measure, Define dependent measures and Define and expand measure

#### Scenario: The menu of a column
- **WHEN** the viewer right-clicks a column in the Data pane
- **THEN** the menu offers Add to builder and Add to DAX query, and no Define command

#### Scenario: Opening the menu from the keyboard
- **WHEN** a field's tick box has focus and the viewer presses the menu key or Shift+F10
- **THEN** the menu opens beside the field with its first command focused, the arrow keys move between commands, and Escape closes it and returns focus to the tick box

#### Scenario: Adding to the DAX query when the editor is not shown
- **WHEN** the DAX editor is not on screen and the viewer chooses Add to DAX query on a field
- **THEN** the DAX editor is shown and the field's reference is inserted at its cursor

#### Scenario: Adding to the builder of a hand-written query
- **WHEN** the query is DAX only and the viewer opens a field's menu
- **THEN** Add to builder is turned off and says the DAX was edited by hand, and Add to DAX query can be chosen

#### Scenario: The menu on a read-only version
- **WHEN** the tab shows a read-only earlier version and the viewer opens a field's menu
- **THEN** every command is turned off and says the version is read-only
