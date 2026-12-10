# Spec Delta

## ADDED Requirements

### Requirement: The demo's sample query is charted with numbers that agree with its table
The demo SHALL answer a visual's own query for its sample query, by year, by category and with no column, from recorded results worked out from the sample query's rows: total sales added up, and margin % as the margin of the whole group over its sales. For any other query the demo's numbers stay made up.

#### Scenario: A chart by category beside the table by year and category
- **WHEN** a visitor runs the demo's sample query, turns the Visual on and charts total sales by category alone
- **THEN** each category's value is the sum of its two years in the table

#### Scenario: A measure that does not add up
- **WHEN** the visitor charts margin % by category alone
- **THEN** each category's value is the margin of both years over the sales of both years, not the sum of the two years' margin %
