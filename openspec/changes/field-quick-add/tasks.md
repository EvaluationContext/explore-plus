# Tasks

## 1. Store and editor

- [x] 1.1 Add a field to the builder's output through the builder's own `addItem`, as a drop does, so one already there is left as it is; verify with a browser test of a double-click on a field already in the output
- [x] 1.2 Add `insertIntoDax`, which shows the DAX view when it is off and asks the editor to insert text for the active tab, and make the code editor and the plain text box take the request at their selection in one undo step; verify with a unit test of the store and a browser test that inserts with the DAX view off

## 2. Double-click

- [x] 2.1 Add a field on a double-click in the Data pane and on a card in the model view, to the builder or the DAX editor by what the query can take, ignoring a double-click on the tick box or the Define button; verify with browser tests of a builder query, a DAX-only query, a field already in the output, a hidden field on a card and a read-only version

## 3. Menu

- [x] 3.1 Add the field menu, shared by the Data pane and the model view, with Add to builder, Add to DAX query and on a measure the three Define commands, each turned off with its reason when it cannot run; verify with browser tests of a measure, a column, a DAX-only query and a read-only version in the Data pane, and of a measure on a card
- [x] 3.2 Open the menu from the keyboard with the menu key or Shift+F10, move with the arrow keys and close with Escape back to the field; verify with a browser test in each place
- [x] 3.3 Draw the DAX editor's own right-click menu in the theme's colours, with a shadow and dividers, so it stands out from the editor as the field menu does; verify with a browser test that fails without the fix
- [x] 3.4 Write the query measures as a DEFINE block alone when the builder's output is empty, read that form back so the query stays generated from the builder, keep the waiting filters and sort when it is edited, and keep Run off until the output has something in it; verify with unit tests of the generator, the parser and the tab content, and a browser test of Define on an empty query followed by an edit of the measure
- [x] 3.5 Turn Linked table off, with its reason, for a query that only defines measures, as Run is; verify with a browser test of the Export menu

## 4. Docs

- [x] 4.1 Say on The Screen and on Building a Query how to add a field with a double-click or from its menu, and add the change to the changelog; verify the strict docs build passes
