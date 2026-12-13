# Spec Delta

## MODIFIED Requirements

### Requirement: The Export menu says why an export cannot be used
The system SHALL offer Copy to clipboard, Static, Linked table and PivotTable on the model in an Export menu on the ribbon, each with a line saying what it produces. An export that cannot be used at that moment SHALL stay listed and SHALL say why. A file SHALL be named after the query, or after the model for the PivotTable file, with characters a file name cannot hold removed.

#### Scenario: No result yet
- **WHEN** the query has not returned a result
- **THEN** Copy to clipboard and Static say that there is no result yet and that the query has to be run first

#### Scenario: An empty query
- **WHEN** the query has no text
- **THEN** Linked table says that the query is empty

#### Scenario: A query that only defines measures
- **WHEN** the builder defines query measures and has no columns or measures in its output, so the DAX is the DEFINE block alone
- **THEN** Linked table says that the query only defines measures and that a column or measure has to be added to its output first

#### Scenario: Naming the file
- **WHEN** the viewer exports a query whose name holds a slash or a colon
- **THEN** the file is named after the query without those characters

#### Scenario: An export that fails
- **WHEN** creating a workbook fails
- **THEN** a message says which export failed and why, and a later export that succeeds takes the message away
