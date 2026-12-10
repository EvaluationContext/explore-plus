# saved-queries Specification

## Purpose

Lets a viewer keep their queries, find them again, see what they ran recently and step back to an earlier version of a query they saved over.

## Requirements

### Requirement: Queries can be saved against a model
The system SHALL let the viewer save the current query with a name and an optional description. A saved query SHALL keep the DAX, the builder state, whether it is attached to the builder, the row limit and the visual settings, and SHALL belong to the model it was written on.

#### Scenario: Saving a new query
- **WHEN** the viewer saves an unsaved query and gives it a name
- **THEN** the query appears under Saved queries for the selected model and its tab shows the name

#### Scenario: Reopening a saved query
- **WHEN** the viewer opens a saved builder query
- **THEN** the builder, DAX, row limit and visual are restored as they were saved

#### Scenario: Name is required
- **WHEN** the viewer tries to save a query without a name
- **THEN** the query is not saved and the viewer is asked for a name

#### Scenario: The name that is offered
- **WHEN** the viewer saves a query for the first time
- **THEN** the save form offers the tab's name, unless that is a placeholder such as "Query 2", and says the query is saved for the selected model

#### Scenario: Saving over
- **WHEN** the viewer saves a query that is already saved and has changed
- **THEN** it is saved over without asking for a name

#### Scenario: Nothing to save
- **WHEN** the query is empty and unsaved, or is saved and unchanged
- **THEN** Save is unavailable and says there is nothing to save

#### Scenario: Saving from the keyboard
- **WHEN** the viewer presses Ctrl+S in the editor
- **THEN** the query is saved as the Save button saves it

#### Scenario: An earlier version cannot be saved
- **WHEN** the tab shows a read-only earlier version
- **THEN** Save is unavailable and says the version can be restored from the query's version history

#### Scenario: A save that fails
- **WHEN** the store does not save the query
- **THEN** a message names the query and says it was not saved and why, the tab stays marked as unsaved, and a first save keeps its form open with the name in it

#### Scenario: A save that is stored but reported as failed
- **WHEN** the store reports a problem after the query itself was written
- **THEN** the tab is shown as saved, and a message says the query was saved, that the store then reported a problem, and that saving again is safe

### Requirement: Saved queries are private to their owner
The system SHALL show each viewer only the queries, versions, runs and settings that they created. In the deployed app they SHALL be kept apart by signed-in viewer, so that two people who share one browser profile do not see each other's in the app. This keeps viewers apart in the app and is not protection: anyone who can open the browser profile can read what its storage holds.

#### Scenario: Two viewers
- **WHEN** one viewer saves a query and a second viewer opens the app on the same model in their own browser
- **THEN** the second viewer does not see the first viewer's query

#### Scenario: Two viewers in one browser profile
- **WHEN** two viewers sign in to the deployed app one after the other in the same browser profile
- **THEN** the second does not see the queries, versions, runs or settings of the first, is asked about Format for themselves, and the first finds their own again when they come back

#### Scenario: What was saved before viewers were kept apart
- **WHEN** a browser profile holds queries from before viewers were kept apart, and a viewer signs in
- **THEN** that viewer finds them as their own, and a second viewer who signs in afterwards does not

### Requirement: Saved queries are kept in the browser
The system SHALL keep saved queries, their versions, recent runs and the viewer's settings in the local storage of the browser profile they were made in, in the deployed app as in fixture mode, and SHALL NOT send them anywhere. The app SHALL have no database, so that it uses no capacity for saving and can be deployed to a Power BI Pro workspace. The documentation SHALL warn that clearing the browser's data deletes saved queries and SHALL say how to keep a copy.

#### Scenario: Another browser or machine
- **WHEN** the viewer opens the deployed app in another browser, another browser profile or on another machine
- **THEN** the queries, versions and runs they saved elsewhere are not there

#### Scenario: Clearing the browser's data
- **WHEN** the viewer clears the browser's stored data for the app
- **THEN** their saved queries, versions, recent runs and settings are gone

#### Scenario: The warning in the documentation
- **WHEN** a reader opens the documentation on saved queries
- **THEN** a warning says they are kept in the browser to keep capacity cost low and so that the app can run in a Power BI Pro workspace, that clearing the browser's cache or site data deletes them, and that a Linked table export keeps a copy

#### Scenario: Settings are kept there too
- **WHEN** the viewer changes the layout, selects a model, arranges the model diagram or agrees to Format
- **THEN** those choices are kept in the same browser profile and are not known in another

### Requirement: Saved queries are listed for the selected model
The system SHALL list the viewer's saved queries for the selected model in the Queries pane under "Saved queries", showing whether each is a builder query or DAX only.

#### Scenario: Listing by model
- **WHEN** the viewer has saved queries on two models and selects one model
- **THEN** only the queries saved on that model are listed

#### Scenario: Order of the list
- **WHEN** the viewer has several saved queries on the model
- **THEN** they are listed by name

#### Scenario: Opening a saved query
- **WHEN** the viewer chooses a saved query in the list
- **THEN** it opens in a new tab, or its tab comes to the front when the query is already open, and the query of the tab in front is marked in the list

#### Scenario: Nothing saved yet
- **WHEN** the viewer has no saved queries on the selected model
- **THEN** the list says so and that saving a query keeps it there

#### Scenario: Folding the two lists away
- **WHEN** the viewer chooses the "Saved queries" or the "Recent runs" heading
- **THEN** that list is hidden, and choosing the heading again shows it

### Requirement: A saved query has a menu of actions
The system SHALL give each saved query a menu, opened from a button on its row or with a right-click, that offers to open it, rename it, edit its description, show its version history, duplicate it and delete it. The menu SHALL be usable from the keyboard, and F2 on a row SHALL rename it.

#### Scenario: Opening the menu
- **WHEN** the viewer right-clicks a saved query, or chooses the button on its row
- **THEN** the menu opens with Open in new tab, Rename, Edit description, Version history, Duplicate and Delete

#### Scenario: A query that is already open
- **WHEN** the viewer opens the menu of a query that is open in a tab
- **THEN** the first item reads "Go to its open tab" and brings that tab to the front

#### Scenario: Renaming with F2
- **WHEN** a saved query's row has keyboard focus and the viewer presses F2
- **THEN** the rename form opens for that query

### Requirement: Hovering a saved query shows its description
The system SHALL show, when the viewer hovers over a saved query, its name, description, whether it is a builder query or DAX only, when it was last saved and how many earlier versions exist.

#### Scenario: Query with a description
- **WHEN** the viewer hovers over a saved query that has a description
- **THEN** a card shows the description with the query's type, last saved time and number of earlier versions

#### Scenario: Query without a description
- **WHEN** the viewer hovers over a saved query with no description
- **THEN** the card says there is no description and still shows the other details

#### Scenario: Reaching a query with the keyboard
- **WHEN** a saved query's row receives keyboard focus
- **THEN** the same card is shown, and Escape hides it

#### Scenario: How the saved time reads
- **WHEN** a query was saved today, yesterday or earlier
- **THEN** the card gives the time as "today" or "yesterday" with the time of day, or as the date with the time of day

### Requirement: Saved queries can be renamed and described
The system SHALL let the viewer rename a saved query and edit its description from the query's menu. Renaming or editing the description SHALL NOT create a version.

#### Scenario: Renaming
- **WHEN** the viewer renames a saved query
- **THEN** the new name is shown in the list and on its open tab, and its version history is unchanged

### Requirement: Saving over a query keeps earlier versions
The system SHALL keep the state a query had before each save as a version, retaining the five most recent versions per query and discarding older ones.

#### Scenario: Saving over a query
- **WHEN** the viewer changes a saved query and saves it
- **THEN** the previous state is added to the query's version history with the time it was saved

#### Scenario: Sixth version
- **WHEN** a query already has five earlier versions and the viewer saves over it again
- **THEN** the oldest version is discarded and five remain

### Requirement: An earlier version can be previewed and restored
The system SHALL let the viewer open the version history of a saved query, preview any version without changing the query, and restore a version. Restoring SHALL make that version current and SHALL keep the state it replaced as a version.

#### Scenario: Previewing a version
- **WHEN** the viewer previews an earlier version
- **THEN** that version opens read-only in its own tab and the saved query is unchanged

#### Scenario: Restoring a version
- **WHEN** the viewer restores an earlier version
- **THEN** the query's current state becomes that version, and the state it had before the restore is in the version history

#### Scenario: What the version history lists
- **WHEN** the viewer opens the version history of a saved query
- **THEN** it lists the current state and each earlier version with when it was saved and whether it was a builder query or DAX only, and offers Preview and Restore on each earlier version

#### Scenario: A query that has not been saved over
- **WHEN** the query has no earlier versions
- **THEN** the history says so and that saving over the query creates the first

#### Scenario: Restore asks first
- **WHEN** the viewer chooses Restore on a version
- **THEN** the app asks to confirm, and says that unsaved changes in the query's open tab will be replaced when there are any

#### Scenario: Restoring a query that is open
- **WHEN** the viewer restores a version of a query that is open in a tab
- **THEN** the tab shows the restored state and is not marked as unsaved

#### Scenario: The tab of a preview
- **WHEN** the viewer previews an earlier version
- **THEN** its tab is named after the query and the time the version was saved, is marked as read-only, and the version can be run but not edited or saved

### Requirement: Saved queries can be duplicated and deleted
The system SHALL let the viewer duplicate a saved query as a new query without its version history, and delete a saved query together with its versions after confirmation.

#### Scenario: Deleting
- **WHEN** the viewer deletes a saved query and confirms
- **THEN** the query and its versions are removed and any open tab for it becomes an unsaved query

#### Scenario: Duplicating
- **WHEN** the viewer duplicates a saved query
- **THEN** a new saved query named after the original with "copy" added appears in the list, with the same content and no earlier versions, and it is not opened

#### Scenario: What the confirmation says
- **WHEN** the viewer chooses Delete
- **THEN** the app names the query and says that it and its earlier versions are deleted and that this cannot be undone

### Requirement: Recent runs are recorded
The system SHALL record each run with the time, the query's name, the DAX that ran, and either the row count and duration or the error. The Queries pane SHALL list the viewer's 20 most recent runs for the selected model, the system SHALL keep the 50 most recent per model, and opening a run SHALL open the DAX that ran in a new tab. A run the viewer cancelled SHALL NOT be recorded.

#### Scenario: A cancelled run
- **WHEN** the viewer cancels a running query
- **THEN** no run is added to Recent runs

#### Scenario: More runs than are listed
- **WHEN** the viewer has run more than 20 queries on the model
- **THEN** the 20 most recent are listed, and runs beyond the 50 most recent are discarded

#### Scenario: How a run is shown
- **WHEN** a run is listed
- **THEN** it shows the time of day for a run of today, or the date and the time for an earlier day, the name the query had when it ran, and its row count and duration or its error

#### Scenario: A run in the builder's form
- **WHEN** the viewer opens a recent run whose DAX is in the form the builder generates
- **THEN** the new tab's query is attached to the builder

#### Scenario: Successful run
- **WHEN** a run succeeds
- **THEN** it appears at the top of Recent runs with its time, row count and duration

#### Scenario: Failed run
- **WHEN** a run fails
- **THEN** it appears in Recent runs marked as failed with the error message

#### Scenario: Reopening a run
- **WHEN** the viewer opens a recent run
- **THEN** a new tab opens containing the DAX exactly as it ran

### Requirement: Several queries can be open in tabs
The system SHALL let the viewer keep several queries open as tabs, add a new empty query, and switch between them without losing unsaved edits. A tab with unsaved changes SHALL be marked, and closing it SHALL ask for confirmation.

#### Scenario: Switching tabs
- **WHEN** the viewer edits a query, switches to another tab and switches back
- **THEN** the edits, results and view settings of the first tab are as they left them

#### Scenario: Closing an unsaved tab
- **WHEN** the viewer closes a tab that has unsaved changes
- **THEN** the app asks whether to save, discard or cancel

#### Scenario: What counts as unsaved
- **WHEN** a query that was never saved has any text, or a saved query differs from what was saved
- **THEN** its tab is marked as unsaved

#### Scenario: Choosing Save when closing
- **WHEN** the viewer chooses Save for a tab that is closing
- **THEN** the query is saved, asking for a name when it has none, and the tab closes only if the save went through

#### Scenario: A model always has a query open
- **WHEN** the viewer selects a model for the first time, or closes the last tab of a model
- **THEN** an empty query named "Query 1" is open

#### Scenario: Names of new queries
- **WHEN** the viewer adds a new query
- **THEN** it is named "Query" with the next number after the highest in use among the model's tabs

#### Scenario: Tabs from the keyboard and the mouse
- **WHEN** a tab has keyboard focus
- **THEN** the left and right arrow keys, Home and End move to another tab, Delete closes the tab, and a middle click on a tab closes it too

#### Scenario: More tabs than fit
- **WHEN** more queries are open than the tab strip has room for
- **THEN** only the tabs scroll, arrows to scroll them appear at the left, the New query button stays in view, and the tab in front is brought into view in full, the last tab included

#### Scenario: Reloading the page
- **WHEN** the viewer reloads the page
- **THEN** the open tabs are not restored: saved queries are in the list as they were last saved, and text that was not saved is gone
