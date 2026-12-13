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
