# workspace-layout Specification

## Purpose

Defines how the app's screen is arranged and how the viewer rearranges it, so the app feels like part of Fabric and the builder, the DAX and the model can be seen together.

## Requirements

### Requirement: The screen follows a fixed arrangement
The system SHALL arrange the screen with a ribbon of commands at the top; a Queries pane and then a Data pane on the left; a canvas holding the builder, the DAX editor and the model view; the results below the canvas; open-query tabs below the results; and a status bar at the bottom. Nothing SHALL be docked on the right.

#### Scenario: Opening the app
- **WHEN** the viewer opens the app
- **THEN** the Queries pane, Data pane, canvas, results, query tabs and status bar are in those positions, with the model picker at the top of the Queries pane

#### Scenario: Where Run sits
- **WHEN** the viewer looks above the canvas
- **THEN** Run, Cancel and the row limit are in a bar between the builder-state notice and the canvas

#### Scenario: The views a new viewer starts with
- **WHEN** a viewer opens the app for the first time
- **THEN** Builder and DAX query view are on, Model view is off, and no pane is collapsed

### Requirement: The ribbon has a Home tab and a Help tab
The system SHALL show a ribbon with two tabs. Home SHALL hold the editing commands, the Define measure menu, Save, the Export menu and Open from Excel. Help SHALL hold the keyboard shortcuts and, in a deployed app that has them turned on, the Platform checks. Switching to Help and back SHALL NOT lose what a Home command was doing.

#### Scenario: The Home tab
- **WHEN** the viewer opens the app
- **THEN** the Home tab is in front with Format, Comment, Uncomment, Find, Replace, Command palette, Define measure, Save, Export and Open from Excel

#### Scenario: The Help tab
- **WHEN** the viewer chooses Help
- **THEN** the ribbon offers Keyboard shortcuts, and Platform checks as well in a deployed app that has them turned on

### Requirement: Messages that are not about a run are shown above the canvas
The system SHALL show a message that is not the outcome of a run, such as a save, an export, a Define command or Open from Excel that failed, in a line above the canvas, under the builder-state notice. The viewer SHALL be able to dismiss it.

#### Scenario: A command fails
- **WHEN** an export fails
- **THEN** a line above the canvas says what failed and why, and stays until the viewer dismisses it or the same command later succeeds

#### Scenario: Dismissing
- **WHEN** the viewer chooses the close control of the message
- **THEN** the message goes and the builder-state notice stays

### Requirement: The view switcher shows any combination of builder, DAX and model view
The system SHALL provide a view switcher at the bottom left with independent toggles for Builder, DAX query view and Model view. At least one SHALL always be on. Views that are on SHALL sit side by side in that order.

#### Scenario: Two views side by side
- **WHEN** the viewer turns on DAX query view and Model view and turns off Builder
- **THEN** the canvas shows the editor on the left and the model view on the right

#### Scenario: Last view cannot be turned off
- **WHEN** only one view is on and the viewer clicks its toggle
- **THEN** the view stays on

### Requirement: Side panes and results can be collapsed
The system SHALL let the viewer collapse and expand the Queries pane, the Data pane and the results independently, giving the freed space to the canvas.

#### Scenario: Collapsing the Data pane
- **WHEN** the viewer collapses the Data pane
- **THEN** the canvas widens and the Queries pane is unaffected

#### Scenario: Collapsing the results
- **WHEN** the viewer collapses the results
- **THEN** the canvas takes the full height above the tabs, and a run that completes expands the results again

#### Scenario: A collapsed side pane
- **WHEN** the Queries pane or the Data pane is collapsed
- **THEN** a narrow strip with the pane's name stays at the left, and choosing it expands the pane

#### Scenario: Choosing Results or Messages while collapsed
- **WHEN** the results are collapsed and the viewer chooses Results or Messages in their header
- **THEN** the results expand on what was chosen

### Requirement: Views and the results can be resized
The system SHALL place a divider between each pair of neighbouring views on the canvas, and between the canvas and the results when the results are expanded. Dragging a divider, or moving it with the arrow keys, SHALL resize the two parts beside it, and SHALL NOT take either below a minimum size at which it can still be used. The Queries and Data panes SHALL NOT be resizable.

#### Scenario: Dragging the divider between two views
- **WHEN** Builder and DAX query view are on and the viewer drags the divider between them to the left
- **THEN** the builder narrows and the editor widens by the same amount, and the editor's text and the model diagram fit the new size of their views

#### Scenario: Dragging past the minimum
- **WHEN** the viewer drags a divider as far as it will go
- **THEN** the part being made smaller stops at its minimum size

#### Scenario: Equal widths again
- **WHEN** the viewer double-clicks the divider between two views of different widths
- **THEN** the two views have equal width

#### Scenario: Moving a divider with the keyboard
- **WHEN** a divider between two views has focus and the viewer presses the left arrow key
- **THEN** the divider moves to the left

#### Scenario: Hiding a resized view
- **WHEN** the viewer resizes two views and then turns one of them off
- **THEN** the views that remain fill the canvas

#### Scenario: Resizing the results
- **WHEN** the viewer drags the divider above the results downwards
- **THEN** the results get shorter and the canvas taller, and double-clicking the divider restores the default height of the results

### Requirement: Layout choices are remembered
The system SHALL remember, per viewer, which views are on, which panes are collapsed, the sizes the viewer gave the views and the results, and the size of the editor text, and SHALL restore them the next time the viewer opens the app.

#### Scenario: Returning to the app
- **WHEN** the viewer collapses the Queries pane, turns on Model view, closes the app and opens it again
- **THEN** the Queries pane is collapsed and Model view is on

#### Scenario: Sizes are restored
- **WHEN** the viewer drags the divider between two views and reloads the app
- **THEN** the two views have the widths the viewer left them with

#### Scenario: Editor text size is restored
- **WHEN** the viewer makes the editor text larger and reloads the app
- **THEN** the editor text is the size the viewer left it at

### Requirement: The builder state of the query is always visible
The system SHALL show, above the canvas, whether the current query is in sync with the builder or DAX only, with the action available in that state.

#### Scenario: In sync
- **WHEN** the current query is generated from the builder
- **THEN** a notice says the query is generated from the builder and that editing the DAX by hand detaches it

#### Scenario: Detached
- **WHEN** the current query is DAX only and has builder state
- **THEN** the notice says the builder is out of date and offers to regenerate from the builder

#### Scenario: Hand-written from the start
- **WHEN** the current query is DAX that never had builder state
- **THEN** the notice says that the query is DAX only and offers no action

#### Scenario: An earlier version
- **WHEN** the tab shows a read-only earlier version of a saved query
- **THEN** the notice says that this is an earlier version, shown read-only

#### Scenario: An empty query
- **WHEN** the current query has no DAX and nothing in the builder
- **THEN** no notice is shown

#### Scenario: The notice cannot be dismissed
- **WHEN** a notice about the builder state is shown
- **THEN** it has no close control and stays as long as the state does

### Requirement: The status bar shows the query's context
The system SHALL show in the status bar the selected model, the position of the current query among the open tabs, how long a query may run before it times out, and that queries are read-only. The status bar SHALL NOT hold a zoom control.

#### Scenario: Status bar content
- **WHEN** a model is selected and two queries are open
- **THEN** the status bar names the model and reads "Query 1 of 2" for the first tab

#### Scenario: Timeout is stated
- **WHEN** the viewer looks at the status bar
- **THEN** it says that the query timeout is five minutes

#### Scenario: No zoom control
- **WHEN** the viewer looks at the status bar
- **THEN** it has no zoom control: the editor text is sized with the editor's own keys, and the model diagram has its own zoom
