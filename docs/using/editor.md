---
description: The DAX editor in Explore+, with completion from the model, folding, find and replace, several cursors, text size and formatting
tags:
  - editor
---

# The DAX Editor

The editor is [Monaco](https://microsoft.github.io/monaco-editor/), the editor in Power BI's DAX query view and VS Code, and it keeps Monaco's own keys.

![The DAX editor beside the model view](../assets/screenshots/dax-model.png)

| To | Do this |
|---|---|
| :material-play: Run the query | Ctrl+Enter |
| :material-content-save-outline: Save | Ctrl+S |
| :material-auto-fix: Complete a name | Type `[` for measures and columns, `'Table'[` for one table's fields, or press Ctrl+Space |
| :material-drag: Add a field | Drag it in from the Data pane or the model diagram |
| :material-find-replace: Find and replace | Ctrl+F and Ctrl+H, with match case, whole word and regular expressions |
| :material-arrow-up-down: Move a line | Alt+Up / Alt+Down, or Ctrl+Up / Ctrl+Down |
| :material-cursor-text: Edit several lines at once | Ctrl+Alt+Up / Ctrl+Alt+Down, or Ctrl+Shift+Up / Ctrl+Shift+Down |
| :material-comment-outline: Comment a line | Ctrl+/ |
| :material-unfold-less-horizontal: Fold a block | The marker in the gutter. A folded query still runs in full |
| :material-format-size: Change the text size | Ctrl+Plus, Ctrl+Minus, Ctrl+0, or Ctrl with the mouse wheel over the editor |
| :material-console: See every command | F1 |

The keys work while the editor has focus. [Keyboard Shortcuts](../shortcuts.md) lists them all.

The editor does not mark errors as you type. A DAX error is reported when you run the query, with the model's message.

## Format

:material-format-align-left: **Format**, or Shift+Alt+F, tidies the query. You can undo it.

!!! warning "Format sends the query text outside Fabric"

    Formatting is done by [:material-format-indent-increase: DAX Formatter](https://www.daxformatter.com/), a service run by [SQLBI](https://www.sqlbi.com/). The whole text of the query is sent to it. Query results are not. Explore+ asks before the first use.

Format is turned off in the [demo](../try-it.md), which connects to nothing.
