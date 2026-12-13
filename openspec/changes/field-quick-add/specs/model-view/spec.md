# Spec Delta

## ADDED Requirements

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
