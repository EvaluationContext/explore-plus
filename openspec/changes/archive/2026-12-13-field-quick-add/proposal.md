# Proposal

## Why

A field reaches a query only by ticking it in the Data pane or by dragging it onto the builder or into the DAX editor. In the model view, dragging is the only way. Dragging is slow over a long list or a large diagram, and hard on a touchpad. The Define commands are split: the Data pane offers Define measure on a measure, and the other two are only on the ribbon, where the measure has to be found again in a list. Issue #6 asks for a quicker way, in both the Data pane and the model view.

## What Changes

- Double-clicking a field in the Data pane or the model view adds it to the query: to the builder's output while the builder can change the query, and otherwise into the DAX editor at its cursor.
- Right-clicking a field, or pressing the menu key on it, opens a menu with **Add to builder** and **Add to DAX query**, and on a measure the three Define commands.
- A command that cannot run is shown turned off with the reason, as the ribbon's commands are.
- Adding to the DAX query shows the DAX editor first when it is not on screen.
- The DAX editor's own right-click menu is drawn in the theme's colours. Today it has no background, border or shadow, so it is hard to tell apart from the text behind it.
- A query measure shows in the DAX as soon as it is defined. Today, while nothing is in the output, Define and edits to a query measure change the builder but leave the DAX empty, so they look as if they did nothing. The DAX is now the DEFINE block alone, and Run and the Linked table export wait for a column or measure.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `model-metadata`: fields in the Data pane can be added with a double-click or from a menu.
- `model-view`: fields in the diagram can be added in the same ways.
- `query-builder`: the three Define commands are reached from a measure's menu as well as from the ribbon, and query measures are written to the DAX when the output is empty.
- `excel-exchange`: Linked table says why it is off for a query that only defines measures.

## Impact

- **New files**: `src/model/FieldMenu.tsx` and `useFieldMenu.tsx`, the menu shared by the Data pane and the model view, with its styles, and `src/model/field-commands.ts`, what can be done with a field.
- **Changed files**: `src/model/DataPane.tsx`, `src/model/view/DiagramParts.tsx` and `ModelDiagram.tsx`, `src/app/store.ts` (a request to insert text into the editor), `src/editor/mount-editor.ts` and `EditorView.tsx` (taking that request, and passing the theme to the right-click menu), `src/editor/monaco-setup.ts` (the menu's colours), `src/builder/generate.ts`, `parse.ts` and `query-state.ts`, `src/app/tab.ts` and `src/layout/Shell.tsx` and `src/excel/ExcelRibbonButtons.tsx` (query measures with an empty output), `docs/using/screen.md` and `docs/using/builder.md`.
- **Out of scope**: adding a column as a filter from the menu, and adding a whole table.
