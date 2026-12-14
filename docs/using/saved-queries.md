---
description: Saving queries in Explore+, the version history each saved query keeps, the list of recent runs, and where all of it is stored today
tags:
  - saved queries
  - history
---

# Saved Queries

Save a query with a name, step back to an earlier version, and reopen what you ran recently.

## Save

:material-content-save-outline: **Save**, or Ctrl+S in the editor, saves the query. It needs a name, and can have a description.

A saved query keeps its DAX, its builder state, its row limit and its visual. It belongs to the model it was written on, and is listed in the Queries pane under **Saved queries**.

## Query Menu

![The menu of a saved query, open on its version history](../assets/screenshots/saved-queries.png)

| Command | What it does |
|---|---|
| :material-rename-outline: Rename | Changes the name. |
| :material-text-box-edit-outline: Edit description | Changes the text shown when you hover over the query. |
| :material-history: Version history | Lists the earlier versions. |
| :material-content-duplicate: Duplicate | A new query with the same content and no history. |
| :material-delete-outline: Delete | Removes the query and its versions, after you confirm. |

## Version History

Saving over a query keeps what it was before. The five most recent versions are kept.

- :material-eye-outline: **Preview** opens a version read only, in its own tab.
- :material-restore: **Restore** makes a version current. What it replaces is kept as a version, so nothing is lost.

## Recent Runs

Every run is listed under :material-clock-outline: **Recent runs** with its time and its row count and duration, or its error. Opening one opens the DAX exactly as it ran, in a new tab. The 50 most recent are kept for each model.

## Storage

!!! warning "Saved queries are kept in your browser"

    Explore+ has no database, for two reasons. It keeps the app's capacity (CU) cost low: a database would use capacity every time a query is saved or listed. And it lets the app run in a Power BI Pro workspace, which has no capacity.

    Saved queries, versions, recent runs and settings are kept in this browser's storage, so:

    - Clearing the browser's cache or site data for the app deletes them. They cannot be brought back.
    - They do not follow you to another browser, another browser profile or another device.
    - A private window starts with none and keeps none.
    - They are kept apart by who is signed in, so someone else who signs in to the app in this browser does not see yours. This is not protection: anyone who can open your browser profile can read what it stores.

    To keep a query safe, export it as a **Linked table** file. It carries the query and can be opened in Explore+ again. See [Excel](excel.md).

Nobody else who opens the app sees your queries.
