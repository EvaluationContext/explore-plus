---
description: How the Explore+ screen is arranged, and how to show the builder, the DAX editor and the model view together
tags:
  - layout
  - model view
---

# The Screen

Everything you pick from is on the left. The builder, the DAX and the model sit side by side in the middle, with the result below.

![The Explore+ screen with the builder and the DAX editor side by side](../assets/screenshots/builder-dax.png)

## Layout

| Area | What it holds |
|---|---|
| :material-dock-top: Ribbon | The commands. **Help** has the keyboard shortcuts. |
| :material-file-document-multiple-outline: Queries pane | The model picker, your saved queries and your recent runs. |
| :material-database-outline: Data pane | The model's tables, with their measures and columns. |
| :material-view-split-vertical: Canvas | The builder, the DAX editor and the model view. |
| :material-table: Results | The result as a table, a chart or both, and the messages from each run. |
| :material-tab: Query tabs | The queries you have open. |
| :material-dock-bottom: Status bar | The view switcher, the model and the query timeout. |

## Choosing a Model

The model picker is at the top of the Queries pane. It lists the models registered with the app, by workspace, and you can search it.

![The model picker, with three models available and one that needs Build permission](../assets/screenshots/model-picker.png)

- A model you cannot query is shown as unavailable, with the reason ([permissions](../reference/permissions.md)).
- Everything follows the selected model: the Data pane, the model view, your saved queries, your recent runs and your tabs.
- You cannot add a model from inside the app. The app owner registers them.

## Views

The view switcher at the bottom left turns :material-playlist-plus: **Builder**, :material-code-brackets: **DAX query view** and :material-sitemap-outline: **Model view** on and off, in any combination. At least one stays on.

- Drag the divider between two views to resize them. Double-click it to make them equal.
- Drag the divider above the results to change their height.
- Collapse the Queries pane, the Data pane or the results to give the canvas the space.

## Data Pane

- :material-checkbox-marked-outline: Tick a field to add it to the query. Untick it to remove it.
- :material-gesture-double-tap: Double-click a field to add it: to the builder, or into the DAX editor at its cursor when the query is DAX only. A double-click never removes a field.
- :material-menu: Right-click a field, or press the menu key or Shift+F10 on its tick box, for **Add to builder**, **Add to DAX query** and, on a measure, the three [Define commands](builder.md#define-measure). A command that cannot run says why. **Add to DAX query** turns the DAX query view on when it is off.
- :material-drag: Drag a field onto the builder or into the DAX editor.
- Rest the pointer on a table or a field to see its description.
- :material-magnify: Search by table or field name. Hidden tables and fields are not listed.
- :material-refresh: The refresh button loads the model's metadata again.

## Model View

![The DAX editor beside the model view, with a card describing a measure](../assets/screenshots/model-info-card.png)

The model view draws the model's tables and relationships. Each line shows its cardinality and filter direction, and inactive relationships are drawn differently.

- What the current query uses is highlighted.
- :material-table-filter: **Tables in query** shows only those tables. :material-fit-to-screen-outline: **Fit** shows every card.
- Tables start collapsed. :material-arrow-expand-vertical: **Expand all** lists every table's fields, and the same button then collapses them again.
- Move the cards, or collapse a table to its relationship fields. A card's menu collapses or expands all of them.
- Click a table's header or a field to mark it in the Data pane, which opens the field's table.
- Rest the pointer on a table or a field to see its description.
- Double-click a field to add it to the query, or right-click it for the same menu as in the Data pane. Hidden fields can be added too.
- Drag a field out of the diagram onto the builder or into the DAX editor.

Here every table is collapsed, and the field clicked in the diagram, CustomerKey, is marked in the Data pane.

![The model view with every table collapsed, and a field clicked in it marked in the Data pane](../assets/screenshots/model-collapsed.png)

## Query Tabs

- **+** adds a new, empty query.
- A tab with unsaved changes is marked, and closing it asks whether to save.
- Tabs belong to a model. They are still there when you switch back to it.

## Remembered Settings

Explore+ remembers which views are on, their sizes, the collapsed panes, the editor's text size and how you arranged each model's diagram. Today they are kept in your browser ([where your queries are kept](saved-queries.md#storage)).
