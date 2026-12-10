/** One keyboard shortcut of the DAX editor, for a Help view to list. Kept in step with docs/shortcuts.md. */
export interface Shortcut {
    readonly keys: string;
    readonly action: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
    // Running and saving
    { keys: "Ctrl+Enter", action: "Run the query" },
    { keys: "Ctrl+S", action: "Save the query" },
    { keys: "Shift+Alt+F", action: "Format the query with DAX Formatter (asks before the first use)" },
    { keys: "F1", action: "Open the command palette, a searchable list of every editor command" },

    // Find and replace
    { keys: "Ctrl+F", action: "Find" },
    { keys: "Ctrl+H", action: "Replace" },
    { keys: "Enter / Shift+Enter (in Find)", action: "Go to the next or previous match" },
    { keys: "Alt+C (in Find)", action: "Match case on or off" },
    { keys: "Alt+W (in Find)", action: "Match whole word on or off" },
    { keys: "Alt+R (in Find)", action: "Regular expression on or off; $1, $2 in the replacement stand for capture groups" },
    { keys: "Ctrl+Alt+Enter (in Replace)", action: "Replace all" },
    { keys: "Esc", action: "Close Find, the suggestion list or the command palette" },

    // Lines
    { keys: "Alt+Up / Alt+Down", action: "Move the line or the selected lines up or down" },
    { keys: "Ctrl+Up / Ctrl+Down", action: "Move the line or the selected lines up or down (alias, in place of scroll by line)" },
    { keys: "Shift+Alt+Up / Shift+Alt+Down", action: "Copy the line up or down" },
    { keys: "Ctrl+Shift+K", action: "Delete the line" },
    { keys: "Ctrl+/", action: "Comment or uncomment the line or the selected lines" },
    { keys: "Ctrl+K Ctrl+C", action: "Comment the selected lines" },
    { keys: "Ctrl+K Ctrl+U", action: "Uncomment the selected lines" },
    { keys: "Tab / Shift+Tab", action: "Indent or outdent the selected lines" },

    // Several cursors
    { keys: "Ctrl+Alt+Up / Ctrl+Alt+Down", action: "Add a cursor on the line above or below" },
    { keys: "Ctrl+Shift+Up / Ctrl+Shift+Down", action: "Add a cursor on the line above or below (alias)" },
    { keys: "Alt+Click", action: "Add a cursor where you click" },
    { keys: "Ctrl+D", action: "Add the next match of the selection to the selection" },
    { keys: "Ctrl+Shift+L", action: "Select every match of the selection" },
    { keys: "Ctrl+U", action: "Undo the last cursor change" },

    // Folding
    { keys: "Ctrl+Shift+[", action: "Fold the block at the cursor" },
    { keys: "Ctrl+Shift+]", action: "Unfold the block at the cursor" },
    { keys: "Ctrl+K Ctrl+0", action: "Fold all blocks" },
    { keys: "Ctrl+K Ctrl+J", action: "Unfold all blocks" },

    // Completion
    { keys: "Ctrl+Space", action: "Show suggestions" },
    { keys: "Tab or Enter (in the suggestion list)", action: "Insert the selected suggestion" },

    // Text size
    { keys: "Ctrl++ (or Ctrl+=)", action: "Editor text larger, while the editor has focus" },
    { keys: "Ctrl+-", action: "Editor text smaller, while the editor has focus" },
    { keys: "Ctrl+0", action: "Editor text back to 100%, while the editor has focus" },
    { keys: "Ctrl+Mouse wheel", action: "Editor text larger or smaller, with the pointer over the editor" },

    // General
    { keys: "Ctrl+Z / Ctrl+Y", action: "Undo, redo" },
    { keys: "Ctrl+G", action: "Go to a line" },
    { keys: "Ctrl+M", action: "Switch Tab between indenting and moving focus out of the editor" },
];
