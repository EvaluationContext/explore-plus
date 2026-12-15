# Spec Delta

## MODIFIED Requirements

### Requirement: The model applies the row limit where the app can ask it to
For a query the builder wrote, the deployed app SHALL have the model itself stop at the row limit, so that the rest of the result is never fetched, without changing the query the viewer sees or saves. A Linked table exported from that query SHALL hold it with the same limit applied. For any other query, whose whole result is fetched, it SHALL tell the viewer how many rows the model returned.

#### Scenario: A builder query that would return more rows than the limit
- **WHEN** the viewer runs a query the builder wrote, in the deployed app, and it would return more rows than the limit
- **THEN** the model returns the rows the whole result would have started with, in the query's own order, and no more than the limit apart from rows that tie with the last one

#### Scenario: What the viewer sees of a builder query
- **WHEN** a builder query has been run with the limit applied by the model
- **THEN** the DAX in the editor, in a saved query and in Recent runs is the query as the builder wrote it, with no limit in it

#### Scenario: A hand-written query that returns more rows than the limit
- **WHEN** the viewer runs a query they wrote by hand, in the deployed app, and the model returns more rows than the limit
- **THEN** the result is cut at the limit, and Messages and the note on the results say how many rows the model returned
