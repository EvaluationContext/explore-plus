# Design

## Context

- The Data pane lists each table's measures and columns. A row holds a tick box, which toggles the field in the builder's output, and on a measure a Define button that runs Define measure. A row can be dragged.
- The model view draws each table as a card. A click on a field marks it in the Data pane. A field can be dragged. Hidden fields are drawn and can be dragged too.
- A field dropped on the builder is added and never removed. A field dropped on the DAX editor is inserted as a quoted reference where it lands, which makes a builder query DAX only, as any edit not in the builder's form does.
- The DAX editor is Monaco, loaded on demand, and it lives in `mount-editor`. Nothing outside it can reach its cursor. Each open query keeps its own editing state there.
- Which views are on screen (builder, DAX, model) is in the store's layout.
- The Define commands already work on a builder query and on a DAX-only query.

## Goals / Non-Goals

**Goals:**
- A field reaches the query with a double-click or two clicks, from either place it is listed.
- All three Define commands act on the measure the viewer is pointing at.
- Every new command can be reached from the keyboard.

**Non-Goals:**
- Adding a column as a filter, or a whole table, from the menu.
- Changing what a tick or a drag does.

## Decisions

1. **A double-click goes where the query can take it.** While the builder can change the query, the field is added to its output. A field already there is left as it is, as a drop does, so a double-click never removes anything. When the query is DAX only, the field is inserted into the DAX editor. On a read-only earlier version, a double-click does nothing. Alternative considered: always adding to the builder. Rejected because the builder cannot take a field once the query is DAX only, and the double-click would do nothing there.

2. **One menu, shared by both places.** `FieldMenu` takes the field and the place to open, and works out from the store which commands can run and why the others cannot. It follows the saved query menu: it opens at the pointer on a right-click and at the row from the keyboard, moves with the arrow keys, closes on Escape, a click outside or focus leaving it, and returns focus to the row when closed from the keyboard. A command that cannot run stays in the menu, turned off, with its reason beneath, as on the ribbon's Define menu.

3. **Adding to the DAX query is a request the editor takes.** The store gains `insertIntoDax(text)`. It turns the DAX view on when it is off and records the text for the active tab. The mounted editor takes the request, replaces its selection with the text in one undo step, puts the cursor after it and takes focus. When the code editor could not be loaded, the plain text box takes the request in the same way. Alternative considered: writing the text into the query in the store, at the end. Rejected because the cursor is where the viewer expects it, and the drop already inserts where the viewer points.

4. **Adding to the builder adds and never removes.** It goes through the builder's own `addItem`, as a drop does, which leaves a field already in the output as it is. The tick box keeps `toggleField`.

5. **The keyboard reaches the menu where focus already is.** In the Data pane the tick box is the focusable part of a row, and in the model view a field is focusable on its card. On either, the menu key or Shift+F10 opens the menu.

6. **The Data pane keeps its Define button.** It is the quickest route for the commonest command. The menu adds the other two beside it.

7. **Query measures are written to the DAX before there is an output.** With nothing in the output, the builder writes the DEFINE block alone, and reads that form back, so the query stays generated from the builder and an edit in either place shows in the other. DEFINE with no EVALUATE is not a query the model accepts, so Run stays off until a column or measure is in the output. The filters and sort are not written until then, and an edit to the DEFINE text keeps them. Alternative considered: adding the measure to the output on Define, as Power BI's quick queries evaluate it. Rejected because Define should only define: adding the measure to the output is a separate choice, which the field menu offers beside it.

## Risks / Trade-offs

- **A double-click on a diagram field also marks it in the Data pane**, because its first click does. → This is what a single click does already, and the mark is harmless.
- **Adding to the DAX query of a builder query makes it DAX only.** → This is what a drop into the editor does today. The menu item says so in its description.
- **A double-click on a tick box would tick and untick it.** → The Data pane ignores a double-click that starts on the tick box or the Define button.
- **A hand-written DEFINE block with nothing after it now counts as a builder query.** → It is read as query measures with an empty output, which is what the builder writes. Run stays off for it until a field is added, where before it ran and the model refused it.
