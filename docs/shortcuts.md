---
description: Every keyboard shortcut in the Explore+ DAX editor
tags:
  - editor
  - keyboard
---

# Keyboard Shortcuts in the DAX Editor

Every key in the DAX editor. They work while the editor has focus.

The editor is [Monaco](https://microsoft.github.io/monaco-editor/), the editor used by Power BI's DAX query view and VS Code, and its own keys are kept. The same list is in the app, on the **Help** tab.

## Running, Saving and Formatting

| Keys | Action |
| --- | --- |
| Ctrl+Enter | Run the query |
| Ctrl+S | Save the query, as the Save button does |
| Shift+Alt+F | Format the query with [:material-format-indent-increase: DAX Formatter](https://www.daxformatter.com/). Asks before the first use, because the query text is sent outside Fabric |
| F1 | Command palette: a searchable list of every editor command |

## Find and Replace

| Keys | Action |
| --- | --- |
| Ctrl+F | Find |
| Ctrl+H | Replace |
| Enter / Shift+Enter, in Find | Next or previous match. The control shows the current match and the total, for example "2 of 5" |
| Alt+C, in Find | Match case on or off |
| Alt+W, in Find | Match whole word on or off |
| Alt+R, in Find | Regular expression on or off. `$1`, `$2` in the replacement stand for capture groups |
| Ctrl+Alt+Enter, in Replace | Replace all |
| Esc | Close Find, the suggestion list or the command palette, or go back to one cursor |

## Lines

| Keys | Action |
| --- | --- |
| Alt+Up / Alt+Down | Move the line or the selected lines up or down |
| Ctrl+Up / Ctrl+Down | The same (alias). Replaces Monaco's scroll by line |
| Shift+Alt+Up / Shift+Alt+Down | Copy the line up or down |
| Ctrl+Shift+K | Delete the line |
| Ctrl+/ | Comment or uncomment the line or the selected lines |
| Ctrl+K Ctrl+C | Comment the selected lines |
| Ctrl+K Ctrl+U | Uncomment the selected lines |
| Tab / Shift+Tab | Indent or outdent the selected lines |

## Several Cursors

| Keys | Action |
| --- | --- |
| Ctrl+Alt+Up / Ctrl+Alt+Down | Add a cursor on the line above or below |
| Ctrl+Shift+Up / Ctrl+Shift+Down | The same (alias) |
| Alt+Click | Add a cursor where you click |
| Ctrl+D | Add the next match of the selection to the selection |
| Ctrl+Shift+L | Select every match of the selection |
| Ctrl+U | Undo the last cursor change |

Some graphics drivers on Windows take Ctrl+Alt+Up and Ctrl+Alt+Down to rotate the screen before the browser sees them. The Ctrl+Shift alias exists for that case.

## Folding

| Keys | Action |
| --- | --- |
| Ctrl+Shift+[ | Fold the block at the cursor |
| Ctrl+Shift+] | Unfold the block at the cursor |
| Ctrl+K Ctrl+0 | Fold all blocks |
| Ctrl+K Ctrl+J | Unfold all blocks |

Blocks can also be folded and unfolded with the markers in the gutter. Folding only hides lines: a query with folded blocks runs in full.

## Completion

| Keys | Action |
| --- | --- |
| Ctrl+Space | Show suggestions, or show the details of the selected one when the list is open |
| Tab or Enter, in the suggestion list | Insert the selected suggestion |

Suggestions also appear while typing. After `[` they are measures and columns, after `'Table'[` that table's columns and measures, and elsewhere tables, measures, functions and keywords.

## Text Size

| Keys | Action |
| --- | --- |
| Ctrl++ (also Ctrl+= and Ctrl+Plus on the number pad) | Editor text larger, by 10% |
| Ctrl+- (also Ctrl+Minus on the number pad) | Editor text smaller, by 10% |
| Ctrl+0 | Editor text back to 100% |
| Ctrl+Mouse wheel, over the editor | Editor text larger or smaller |

Only the editor text changes size. The size is remembered.

## General

| Keys | Action |
| --- | --- |
| Ctrl+Z / Ctrl+Y | Undo, redo. Formatting and changes made by the builder can be undone too |
| Ctrl+G | Go to a line |
| Ctrl+M | Switch the Tab key between indenting and moving focus out of the editor |

## Key Sources

Explore+ adds Ctrl+Enter, Ctrl+S, Shift+Alt+F, the Ctrl+Up and Ctrl+Down line moves, the Ctrl+Shift+Up and Ctrl+Shift+Down cursors, and the text size keys. The rest are Monaco's.

Every shortcut on this page is pressed by a browser test in `e2e/editor.spec.ts`. The list is also exported as data from `src/editor/shortcuts.ts` (`SHORTCUTS`) for the Help tab.
