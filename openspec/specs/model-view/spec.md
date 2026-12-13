# model-view Specification

## Purpose

Shows the selected model as a diagram of tables and relationships so the viewer can see how the fields in a query relate while writing it.

## Requirements

### Requirement: Model view draws tables and relationships
The system SHALL draw each table as a card listing its fields, and each relationship as a line between the two tables showing its cardinality at each end and its filter direction. Inactive relationships SHALL be visually distinct from active ones. On a card, the fields that take part in a relationship SHALL be listed first and marked as such.

#### Scenario: One-to-many relationship
- **WHEN** the model has an active one-to-many relationship between two tables
- **THEN** a line joins the two cards with a "1" marker at the one side, a "many" marker at the many side and a marker showing the filter direction

#### Scenario: Inactive relationship
- **WHEN** a relationship is inactive
- **THEN** its line is drawn in a distinct style from active relationships

#### Scenario: Measures on a card
- **WHEN** an expanded table has columns and measures
- **THEN** its card lists every column and then every measure, with measures marked apart from columns

#### Scenario: Relationship fields first
- **WHEN** an expanded table has columns that take part in relationships
- **THEN** those columns are listed first, in the order the table has them, each marked with a key, and a rule separates them from the table's other fields

#### Scenario: Two relationships between the same tables
- **WHEN** two relationships join the same two tables
- **THEN** their lines are drawn apart so that both can be seen

### Requirement: Hidden tables and fields are drawn greyed
The system SHALL draw the tables, columns and measures that the model hides, and the relationships to hidden tables, in the model view. A hidden table or field SHALL be greyed and SHALL carry a mark beside its name, so that colour is not the only sign that it is hidden. Its description card and its name for a screen reader SHALL say that it is hidden. The internal row-number column a model keeps for each table SHALL NOT be drawn.

#### Scenario: Hidden field
- **WHEN** the model hides a column or a measure of a table
- **THEN** the field is listed on the table's card in grey with a crossed-out eye beside its name, and the card that describes it says it is hidden

#### Scenario: Hidden table
- **WHEN** the model hides a table
- **THEN** the table's card is drawn with its name and every one of its fields in grey, a crossed-out eye beside each, and its relationships are drawn to it like any other

#### Scenario: Hidden key of a relationship
- **WHEN** a column that takes part in a relationship is hidden
- **THEN** it is listed with the table's other relationship fields, greyed and marked as hidden, and it stays on the card when the table is collapsed

### Requirement: Objects used by the current query are highlighted
The system SHALL highlight the tables, fields and relationships that the current query refers to, and SHALL update the highlight as the query changes.

#### Scenario: Query uses fields from two tables
- **WHEN** the current query refers to a column in one table and a measure in another
- **THEN** both fields, both cards and the relationship joining the two tables are highlighted

#### Scenario: Field removed from the query
- **WHEN** the viewer removes the only field a table contributes to the query
- **THEN** that table and its relationship are no longer highlighted

#### Scenario: Query uses a hidden field
- **WHEN** the current query refers to a column or a measure that the model hides
- **THEN** that field and its card are highlighted as any other used field is

### Requirement: Diagram can be narrowed and fitted
The system SHALL offer a control that shows only the tables used by the current query and a control that fits the diagram to the space available.

#### Scenario: Show only tables in the query
- **WHEN** the viewer turns on "Tables in query"
- **THEN** only the tables the current query refers to, and the relationships between them, are drawn

#### Scenario: Fit
- **WHEN** the viewer chooses Fit
- **THEN** the diagram is scaled and positioned so every drawn card is visible

#### Scenario: Fit does not enlarge
- **WHEN** the drawn cards are smaller than the space available and the viewer chooses Fit
- **THEN** the diagram is centred at its drawn size and is not enlarged past 100%

#### Scenario: The diagram stays fitted until the viewer changes it
- **WHEN** the viewer has not panned, zoomed, moved a card, or expanded or collapsed a single table, and the view is resized
- **THEN** the diagram is fitted to the new size

#### Scenario: Expanding or collapsing every table keeps the fit
- **WHEN** the diagram is fitted and the viewer expands or collapses every table at once, from the toolbar or from a card's menu
- **THEN** the diagram is fitted to the cards' new sizes, so every card is still in view

#### Scenario: Expanding or collapsing every table keeps the viewer's pan and zoom
- **WHEN** the viewer has panned or zoomed the diagram, and expands or collapses every table at once
- **THEN** the pan and zoom are as they were

#### Scenario: The query uses no table yet
- **WHEN** "Tables in query" is on and the current query refers to no table
- **THEN** the diagram is empty and says that the query does not use any tables yet

### Requirement: Diagram can be panned and zoomed
The system SHALL let the viewer pan the diagram by dragging its background or with the mouse wheel, and zoom it with Ctrl and the mouse wheel or with the zoom buttons of the model view, between 10% and 300%. The model view SHALL show the zoom level. Zooming the diagram SHALL NOT change the editor's text size.

#### Scenario: Zooming with the buttons
- **WHEN** the viewer presses the model view's zoom in button
- **THEN** the diagram is drawn larger about the centre of the view and the zoom level shown goes up

#### Scenario: Zooming with the wheel
- **WHEN** the viewer holds Ctrl and turns the mouse wheel over the diagram
- **THEN** the diagram zooms about the pointer and the page itself does not zoom

#### Scenario: Panning
- **WHEN** the viewer drags the background of the diagram
- **THEN** the diagram moves with the pointer and no card changes its place in the arrangement

### Requirement: Diagram layout is arranged automatically and remembered
The system SHALL arrange the cards automatically the first time a model is shown, SHALL let the viewer move cards, and SHALL remember each viewer's arrangement per model.

#### Scenario: First view of a model
- **WHEN** the viewer opens the model view for a model they have not arranged
- **THEN** the cards are laid out without overlapping, for the size they have collapsed, and the diagram is fitted to the view

#### Scenario: Arrangement is remembered
- **WHEN** the viewer moves a card and later returns to the same model
- **THEN** the card is where they left it

#### Scenario: Moving a card
- **WHEN** the viewer drags a card by its header
- **THEN** the card moves and its relationship lines follow it

#### Scenario: Reset layout
- **WHEN** the viewer has moved cards or expanded tables and chooses Reset layout
- **THEN** every table is collapsed, every card goes back to where the automatic layout places it, the diagram is fitted again, and the remembered arrangement is cleared

#### Scenario: Nothing to reset
- **WHEN** the viewer has not moved any card of the model and every table is collapsed
- **THEN** Reset layout is unavailable

### Requirement: Tables start collapsed and can be expanded
The system SHALL show every table collapsed the first time a model's diagram is shown, and SHALL let the viewer expand and collapse a table from a control on its card or from the card's menu, and every table at once from that menu or from a toolbar button named for what it does. A collapsed card SHALL list only its relationship fields and SHALL keep its relationship lines. The layout SHALL use the card's collapsed size, and the system SHALL remember each viewer's choice per model.

#### Scenario: Tables start collapsed
- **WHEN** the viewer opens the model view for a model whose diagram they have never changed
- **THEN** every table is collapsed, so each card shows its name and the fields its relationships use

#### Scenario: Expand one table
- **WHEN** the viewer expands a collapsed table
- **THEN** its card lists its relationship fields, then its other columns, then its measures

#### Scenario: Collapse one table
- **WHEN** the viewer collapses a table
- **THEN** only the fields that take part in relationships are still listed, its card shrinks to fit them, and its relationship lines still end on the card

#### Scenario: Collapsed table with no relationship
- **WHEN** a collapsed table takes part in no relationship
- **THEN** its card shows its name and the control that expands it, and lists no field

#### Scenario: Collapse and expand all tables
- **WHEN** the viewer chooses "Collapse all tables" or "Expand all tables" from a card's menu
- **THEN** every table's card is collapsed, or every table's card lists all of its fields again

#### Scenario: Expand all tables from the toolbar
- **WHEN** every table is collapsed, as when a model is first shown, and the viewer presses "Expand all" in the model view's toolbar
- **THEN** every table's card lists all of its fields, and the button now reads "Collapse all"

#### Scenario: Collapse all tables from the toolbar
- **WHEN** one table or more is expanded and the viewer presses "Collapse all" in the model view's toolbar
- **THEN** every table's card is collapsed, and the button now reads "Expand all"

#### Scenario: Expanded and collapsed tables are remembered
- **WHEN** the viewer expands or collapses tables and later returns to the same model
- **THEN** each table is expanded or collapsed as they left it

#### Scenario: A model arranged before tables started collapsed
- **WHEN** the viewer moved a card or collapsed a table of a model while tables still started expanded, and opens that model again
- **THEN** the tables are expanded or collapsed as the viewer left them, and are not collapsed afresh

### Requirement: Tables and fields can be described
The system SHALL show a card describing a table or a field when the viewer rests the pointer on it or reaches it with the keyboard, in the model view and in the Data pane. The card SHALL give the object's name and what it is (a table, a column with its data type, or a measure), and its description, its format string and, for a measure whose definition the model returns, its expression, where the model has them. The system SHALL render text that comes from the model as plain text only.

#### Scenario: Field with a description
- **WHEN** the viewer rests the pointer on a field that has a description
- **THEN** a card shows the field's name, what it is and its description

#### Scenario: Measure with a definition
- **WHEN** the viewer rests the pointer on a measure whose definition the model returns
- **THEN** the card also shows the measure's format string and the start of its expression

#### Scenario: Description contains markup
- **WHEN** a description contains HTML or Markdown
- **THEN** the card shows it as written, and none of it is interpreted

### Requirement: Fields can be dragged out of the diagram
The system SHALL let the viewer select a field on a card and drag it out of the diagram onto the DAX editor or a builder well, where it is taken as that field in the same way as a field dragged from the Data pane. Dragging a field SHALL NOT move its card or pan the diagram.

#### Scenario: Select a field
- **WHEN** the viewer clicks a field on a card
- **THEN** the field is marked as selected

#### Scenario: Drag a field into the DAX editor
- **WHEN** the viewer drags a field from a card and drops it on the DAX editor
- **THEN** the field's DAX reference is inserted where it was dropped, and the card and the diagram are where they were

#### Scenario: Drag a hidden field
- **WHEN** the viewer drags a hidden field from a card onto the DAX editor or a builder well
- **THEN** it is taken as that field in the same way as a field that is not hidden

### Requirement: A table or field clicked in the diagram is marked in the Data pane
The system SHALL mark, in the Data pane, the table or field the viewer clicks in the diagram, opening the field's table there and bringing the row into view. The mark SHALL differ from the tick of a field in the query and from the row under the pointer, and SHALL reach a screen reader as the current item. It SHALL stay until the viewer clicks elsewhere in the diagram, closes the model view or chooses another model. Moving a card, panning and dragging a field out SHALL NOT change it.

#### Scenario: Click a field
- **WHEN** the viewer clicks a field on a card and the field's table is closed in the Data pane
- **THEN** the table is opened in the Data pane, and the field's row is marked there and brought into view

#### Scenario: Click a table
- **WHEN** the viewer clicks a card's header without moving the card
- **THEN** the header is marked as selected in the diagram, and the table's row is marked in the Data pane and brought into view

#### Scenario: Click the background
- **WHEN** the viewer clicks the diagram's background
- **THEN** nothing is marked in the Data pane

#### Scenario: Click another table or field
- **WHEN** the viewer clicks another table or field in the diagram
- **THEN** the mark moves to it in the Data pane

#### Scenario: Close the model view or choose another model
- **WHEN** the viewer turns the model view off or chooses another model
- **THEN** nothing is marked in the Data pane, and nothing is marked there when they come back

#### Scenario: Move a card
- **WHEN** the viewer drags a card by its header
- **THEN** the card moves, and what is marked in the Data pane does not change

#### Scenario: Click what the model hides
- **WHEN** the viewer clicks a table or a field that the model hides
- **THEN** it is selected in the diagram, and nothing is marked or opened in the Data pane, which does not list it

#### Scenario: The search is hiding what was clicked
- **WHEN** the viewer clicks a table or a field that the Data pane's search is leaving out
- **THEN** the search is left as it is, and the row is marked and brought into view once the search no longer leaves it out

#### Scenario: The Data pane is collapsed
- **WHEN** the viewer clicks a table or a field in the diagram while the Data pane is collapsed
- **THEN** the pane stays collapsed, and the row is marked when the viewer expands it

### Requirement: Fields can be added from the diagram without dragging
The system SHALL let the viewer add a field on a card to the query by double-clicking it, and SHALL open the same menu on it as in the Data pane when the viewer right-clicks it, or presses the menu key or Shift+F10 on it. A hidden field SHALL be taken in the same way as one that is not hidden.

#### Scenario: Double-clicking a field on a card
- **WHEN** the viewer double-clicks a column on a card and the builder can change the query
- **THEN** the column is added to the builder's output, and the card and the diagram are where they were

#### Scenario: The menu of a field on a card
- **WHEN** the viewer right-clicks a measure on a card
- **THEN** a menu opens at the pointer with Add to builder, Add to DAX query and the three Define commands

#### Scenario: A hidden field on a card
- **WHEN** the viewer double-clicks a hidden field on a card
- **THEN** it is added in the same way as a field that is not hidden

#### Scenario: Opening the menu from the keyboard on a card
- **WHEN** a field on a card has focus and the viewer presses the menu key or Shift+F10
- **THEN** the menu opens beside the field, and Escape closes it and returns focus to the field
