# dax-editor Specification

## Purpose

Provides the code editor in which a viewer reads, writes and tidies the DAX query, with the editing behaviour people know from Power BI's DAX query view and VS Code.

## Requirements

### Requirement: DAX is highlighted and can be folded
The system SHALL colour DAX keywords, functions, strings, numbers and comments distinctly, SHALL show line numbers, and SHALL let the viewer collapse and expand multi-line blocks from the gutter and from the keyboard.

#### Scenario: Folding a block
- **WHEN** the viewer clicks the fold marker beside the first line of a multi-line block
- **THEN** the block's remaining lines are hidden, a marker shows that lines are folded, and clicking it again restores them

#### Scenario: Folding does not change the query
- **WHEN** the viewer runs a query that has folded blocks
- **THEN** the whole query runs, including the folded lines

#### Scenario: Folding from the keyboard
- **WHEN** the viewer presses Ctrl+Shift+[ with the cursor in a multi-line block, and then Ctrl+Shift+]
- **THEN** the block folds and then unfolds

#### Scenario: An empty query
- **WHEN** the query has no text
- **THEN** the editor says that a DAX query can be written there or fields picked in the builder

### Requirement: Completion offers model objects and functions
The system SHALL offer completion while the viewer types, listing matching tables, columns, measures and DAX functions, and SHALL insert a correctly quoted reference when one is chosen. For a measure, the list SHALL show its table and, where available, its expression.

#### Scenario: Completing a measure
- **WHEN** the viewer types an opening square bracket followed by letters
- **THEN** measures and columns whose names match are listed, and choosing one inserts the complete bracketed reference

#### Scenario: Completing a column of a table
- **WHEN** the viewer types a quoted table name followed by an opening square bracket
- **THEN** only that table's columns and measures are listed

#### Scenario: Metadata unavailable
- **WHEN** model metadata could not be loaded
- **THEN** completion still offers DAX functions and keywords

#### Scenario: Completing elsewhere in the query
- **WHEN** the viewer types letters that follow neither a bracket nor a quote
- **THEN** matching tables, measures, DAX functions and query keywords are listed

#### Scenario: Asking for suggestions
- **WHEN** the viewer presses Ctrl+Space
- **THEN** the suggestions for the cursor's position are listed

#### Scenario: Choosing a column after a bare bracket
- **WHEN** the viewer types an opening square bracket and chooses a column
- **THEN** the column is inserted with its table's name in front

#### Scenario: Choosing a function
- **WHEN** the viewer chooses a DAX function that takes arguments from the list
- **THEN** its name is inserted with its brackets, the cursor is left between them, and the list showed its signature and what it does

#### Scenario: Inside a comment or a string
- **WHEN** the viewer types inside a comment or a text value
- **THEN** no suggestions appear unless the viewer asks for them

### Requirement: Find and replace supports regular expressions
The system SHALL provide find and replace within the query with options for match case, whole word and regular expression, SHALL show the number of matches, and SHALL support capture groups in the replacement text when regular expression is on.

#### Scenario: Regex replace with a capture group
- **WHEN** the viewer finds `\[Total (\w+)\]` with regular expression on and replaces all with `[Net $1]`
- **THEN** every match is replaced with the captured word carried into the replacement

#### Scenario: Match count
- **WHEN** the viewer enters a search term that occurs five times
- **THEN** the find control shows which match is current and that there are five

#### Scenario: Tooltips of the find control
- **WHEN** the viewer rests the pointer on a button of the find control, such as its close button, and then clicks the button
- **THEN** the button's tooltip is shown in full, over the view's header rather than cut off by it, and the click reaches the button

### Requirement: Lines can be moved and edited with several cursors
The system SHALL let the viewer move the current line or selected lines up and down, and add cursors on the lines above or below so that several lines are edited at once. Each action SHALL be available on the editor's standard key and on a Ctrl-based alias.

#### Scenario: Moving a line
- **WHEN** the viewer presses Alt+Down or Ctrl+Down with the cursor on a line
- **THEN** that line swaps places with the line below

#### Scenario: Editing three lines at once
- **WHEN** the viewer presses Ctrl+Alt+Down or Ctrl+Shift+Down twice and then types
- **THEN** the typed text is inserted at the same column on all three lines

### Requirement: Common editing commands have keyboard shortcuts
The system SHALL provide keyboard shortcuts to run the query, save, format, toggle a comment, fold and unfold, add the next match to the selection, and open a searchable list of all editor commands.

#### Scenario: Running from the keyboard
- **WHEN** the viewer presses Ctrl+Enter in the editor
- **THEN** the query runs as if Run had been clicked

#### Scenario: Toggling a comment
- **WHEN** the viewer selects two lines and presses Ctrl+/
- **THEN** both lines are commented, and pressing it again uncomments them

#### Scenario: Saving and formatting from the keyboard
- **WHEN** the viewer presses Ctrl+S or Shift+Alt+F in the editor
- **THEN** the query is saved as the Save button saves it, or formatted as the Format button formats it

#### Scenario: Finding and the command list from the keyboard
- **WHEN** the viewer presses Ctrl+F, Ctrl+H or F1 in the editor
- **THEN** find, replace or the searchable list of every editor command opens

#### Scenario: Adding the next match to the selection
- **WHEN** the viewer selects a word and presses Ctrl+D
- **THEN** the next occurrence of the word is selected as well, with a cursor of its own

### Requirement: Editing commands are on the ribbon
The system SHALL offer Format, Comment, Uncomment, Find, Replace and Command palette on the Home tab of the ribbon. Each SHALL act on the DAX editor and return focus to it. They SHALL be unavailable while the editor is not on screen.

#### Scenario: Find from the ribbon
- **WHEN** the viewer chooses Find on the ribbon
- **THEN** the editor's find control opens with focus in it

#### Scenario: Comment from the ribbon
- **WHEN** the viewer selects two lines in the editor and chooses Comment on the ribbon
- **THEN** both lines are commented and focus is back in the editor

#### Scenario: The DAX view is off
- **WHEN** DAX query view is turned off
- **THEN** the editing buttons of the ribbon are unavailable

### Requirement: The Help tab lists the keyboard shortcuts
The system SHALL list every keyboard shortcut of the editor, with what it does, from the Help tab of the ribbon.

#### Scenario: Opening the list
- **WHEN** the viewer chooses Keyboard shortcuts on the Help tab
- **THEN** a list opens that gives each key and its action, covering running and saving, find and replace, lines, several cursors, folding, completion, text size and general editing

### Requirement: Each open query keeps its own editing state
The system SHALL keep, for each open query, its own undo history, cursor, scroll position and folded blocks, and SHALL bring them back when the viewer returns to its tab. A change made to the query outside the editor, such as by the builder, SHALL be applied to the text as one edit that can be undone.

#### Scenario: Returning to a tab
- **WHEN** the viewer folds a block and moves the cursor in one tab, switches to another tab and comes back
- **THEN** the block is still folded and the cursor is where it was

#### Scenario: Undo belongs to the tab
- **WHEN** the viewer edits two queries and presses Ctrl+Z in one of them
- **THEN** only that query's last edit is undone

#### Scenario: A change from the builder
- **WHEN** the builder regenerates the DAX while the editor is showing the query
- **THEN** the editor shows the new text, the cursor is kept, and the change can be undone

### Requirement: The query can be edited when the code editor cannot be used
The system SHALL load the code editor from the app itself, on first use, and never from another site. If it cannot be loaded, the system SHALL show the query in a plain text box in which it can still be read, edited and run, and SHALL say so. An earlier version shown read-only SHALL NOT be editable in either.

#### Scenario: The code editor fails to load
- **WHEN** the code editor cannot be loaded
- **THEN** a plain text box holds the query, a message says the code editor could not be loaded and that reloading the page tries again, and Run still runs the text

#### Scenario: An earlier version
- **WHEN** the tab shows a read-only earlier version of a saved query
- **THEN** the query text cannot be changed

### Requirement: Editor text can be zoomed
The system SHALL let the viewer make the editor text larger or smaller and reset it, using Ctrl+Plus, Ctrl+Minus and Ctrl+0 while the editor has focus, or Ctrl with the mouse wheel over the editor. The same three commands SHALL be listed in the editor's command palette. Only the editor text SHALL change size. The text size is changed from the editor only: no other part of the app has a control for it.

#### Scenario: Zooming with the keyboard
- **WHEN** the editor has focus and the viewer presses Ctrl+Plus
- **THEN** the editor text gets larger and the rest of the app does not change size

#### Scenario: Focus elsewhere
- **WHEN** focus is outside the editor and the viewer presses Ctrl+Plus
- **THEN** the app does not intercept the key

#### Scenario: How far the text can be zoomed
- **WHEN** the viewer keeps zooming in or out
- **THEN** the text size changes in steps of 10% and stops at 300% and at 50%

#### Scenario: Resetting the size
- **WHEN** the editor has focus and the viewer presses Ctrl+0
- **THEN** the text is back at 100%

#### Scenario: Zooming with the wheel
- **WHEN** the viewer holds Ctrl and turns the mouse wheel over the editor
- **THEN** the editor text changes size, the page does not zoom and the editor does not scroll

### Requirement: Format Query tidies the DAX through an external service
The system SHALL provide a Format command that replaces the query text with a formatted version obtained from an external formatting service. Before the first use the system SHALL tell the viewer that the query text is sent outside Fabric and obtain their agreement. The system SHALL stop waiting for the service after 20 seconds. If formatting fails the query text SHALL be left unchanged.

#### Scenario: First use
- **WHEN** the viewer chooses Format for the first time
- **THEN** the app explains that the query text will be sent to an external service and formats only if the viewer agrees

#### Scenario: Formatting succeeds
- **WHEN** the service returns the formatted query
- **THEN** the editor shows the formatted text and the change can be undone

#### Scenario: Formatting fails
- **WHEN** the service cannot be reached or reports an error
- **THEN** the query text is unchanged and a message says formatting failed and why

#### Scenario: The service does not answer
- **WHEN** the service has not answered 20 seconds after the query was sent
- **THEN** the app stops waiting, the query text is unchanged, a message says the service did not answer in time, and Format can be chosen again

#### Scenario: The service reports a syntax error
- **WHEN** the service cannot read the query and its reason runs to more than 160 characters
- **THEN** the message gives the first 160 characters of the reason, with the line and column where the service gives them, and the query text is unchanged

#### Scenario: The query changes while it is being formatted
- **WHEN** the viewer edits the query before the formatted text arrives
- **THEN** the formatted text is not applied, the viewer's edit is kept, and a message says why

### Requirement: The Format consent says what is sent
The system SHALL say, when it asks the viewer to agree to Format, that the whole text of the query is sent to a service outside Fabric, including any measure definitions and filter values written in it, and that query results are not sent. The system SHALL ask each viewer once.

#### Scenario: What the consent says
- **WHEN** the viewer is asked to agree to Format
- **THEN** the explanation names the service, says it is outside Fabric, says the whole text of the query is sent including any measure definitions and filter values written in it, and says query results are not sent

#### Scenario: Agreement is remembered
- **WHEN** the viewer has agreed once and chooses Format again
- **THEN** the query is formatted without asking again

#### Scenario: The viewer declines
- **WHEN** the viewer does not agree
- **THEN** nothing is sent, the query text is unchanged, and the viewer is asked again the next time they choose Format

### Requirement: A deployment can turn Format off
The system SHALL let the person deploying the app turn Format off for that deployment, so that the app makes no call outside Fabric. With Format off, the ribbon button SHALL be unavailable and say that formatting is turned off, and the keyboard shortcut and the command palette entry SHALL do nothing, and the Platform checks SHALL skip their call to the formatting service. Format SHALL be on unless the deployment turns it off.

#### Scenario: The ribbon button with Format off
- **WHEN** the deployment has Format off and the viewer looks at the Format button
- **THEN** the button is unavailable and says that formatting is turned off for this app

#### Scenario: The key and the command palette with Format off
- **WHEN** the deployment has Format off and the viewer presses the Format shortcut or chooses Format Query from the command palette
- **THEN** nothing is asked, nothing is sent and the query text is unchanged

#### Scenario: Platform checks with Format off
- **WHEN** the deployment has Format off and a viewer runs the Platform checks
- **THEN** the check of the formatting service is reported as skipped and no call is made to it

#### Scenario: A deployment that says nothing about Format
- **WHEN** the deployment does not turn Format off
- **THEN** Format is available from the button, the key and the command palette

### Requirement: A measure's text from the model is shown as text and code
The system SHALL describe a measure when the viewer rests the pointer on a reference to it in the query, and in the details of a measure in the completion list. The measure's name, table and description SHALL be shown as plain text, and its format string and expression as code, exactly as the model has them, so that nothing in them becomes a link, an image or formatting.

#### Scenario: Resting on a measure
- **WHEN** the viewer rests the pointer on a reference to a model measure in the query
- **THEN** a card shows the measure's name and table, its description and format string where it has them, and its expression where the model returns it

#### Scenario: A description that holds markup
- **WHEN** a measure's description holds a Markdown link, an image or HTML
- **THEN** the card and the details in the completion list show the description as written, with no link, no image and no formatting

#### Scenario: A column's or a table's description that holds markup
- **WHEN** the completion list shows the details of a column or a table whose description holds a Markdown link, an image or HTML
- **THEN** the description is shown as written, with no link, no image and no formatting

#### Scenario: An expression that holds backticks
- **WHEN** a measure's expression holds a run of backticks followed by Markdown
- **THEN** the whole expression is shown as one block of code and none of it is interpreted

### Requirement: The editor loads no outside image and makes no link
The system SHALL NOT load an image from another site in a hover or in the details of a suggestion, and SHALL NOT turn a web address written in the query into a link. This SHALL hold in the DAX editor and where the expression of a query measure is written.

#### Scenario: An image named in text from the model
- **WHEN** text shown in a hover or in the details of a suggestion names an image on another site
- **THEN** the image is not loaded

#### Scenario: A web address in the query
- **WHEN** the query text holds a web address, for example in a comment
- **THEN** it is shown as text and is not a link

### Requirement: The editor's icons are drawn wherever the app runs
The system SHALL draw the editor's icons, such as the fold markers and the buttons of the find control, wherever the app runs, including the deployed app, where every file the app loads needs the viewer's session.

#### Scenario: Fold markers in the deployed app
- **WHEN** the viewer opens the DAX editor in the deployed app
- **THEN** the fold markers and the buttons of the find control are drawn as icons, not as empty boxes
