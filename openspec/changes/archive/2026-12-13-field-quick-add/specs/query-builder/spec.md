# Spec Delta

## MODIFIED Requirements

### Requirement: The Define commands are reached from the ribbon and the Data pane
The system SHALL offer the three Define commands and New query measure in a Define measure menu on the ribbon. A Define command chosen there SHALL then ask which model measure it is for, from a searchable list. The system SHALL also offer Define measure on each measure in the Data pane, and all three Define commands in the menu of a measure in the Data pane and the model view, each acting on that measure.

#### Scenario: Choosing the measure
- **WHEN** the viewer chooses a Define command on the ribbon
- **THEN** a list of the model's measures with their tables opens, which can be searched and from which the viewer can go back to the commands, and choosing a measure runs the command on it

#### Scenario: Define from the Data pane
- **WHEN** the viewer chooses Define on a measure in the Data pane
- **THEN** the query gains a definition of that measure with the model's expression

#### Scenario: Commands on an earlier version
- **WHEN** the tab shows a read-only earlier version
- **THEN** the Define commands and New query measure are unavailable and say the version is read-only

#### Scenario: Measure the query already defines
- **WHEN** the viewer runs Define measure on a measure the query already defines
- **THEN** the query is unchanged

#### Scenario: Define from a measure's menu
- **WHEN** the viewer chooses Define dependent measures in the menu of a measure in the Data pane or the model view
- **THEN** the query gains definitions of that measure and of every measure it refers to, without a list of measures being shown

### Requirement: Builder generates the DAX query
The system SHALL generate a formatted DAX query from the builder that returns the chosen columns and measures with the filters and sort applied, and SHALL regenerate it whenever the builder changes while the two are in sync. When the builder defines query measures but has no columns or measures in its output, the system SHALL generate the DEFINE block of those measures alone, and Run SHALL be unavailable until the output has a column or measure.

#### Scenario: Builder change regenerates DAX
- **WHEN** the builder and DAX are in sync and the viewer adds a measure in the builder
- **THEN** the DAX shown in the editor is replaced by a query that includes the new measure

#### Scenario: Empty builder
- **WHEN** the builder has no columns or measures and defines no query measures
- **THEN** no DAX is generated and Run is unavailable for the builder

#### Scenario: Query measures with nothing in the output
- **WHEN** the builder has no columns or measures and the viewer defines a measure with Define or edits the expression of a query measure
- **THEN** the DAX is the DEFINE block holding the query measures as they now are, the query stays generated from the builder, and Run is unavailable until a column or measure is added to the output

#### Scenario: The form of the generated query
- **WHEN** the builder holds columns, filters, measures, query measures and a sort
- **THEN** the DAX defines each query measure first, with its table's name in quotes, then evaluates one summary that lists the columns, the filters and the measures by name, in that order, and ends with the sort

#### Scenario: Every generated form is valid DAX
- **WHEN** a query the builder generated with at least one column or measure in its output is run against a real model, whatever the mix of columns, measures, sort, query measures and filter operators on text, whole number, decimal number, date and true/false columns
- **THEN** the model accepts it without a DAX error
