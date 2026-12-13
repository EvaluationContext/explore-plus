# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
