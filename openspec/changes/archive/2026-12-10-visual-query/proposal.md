# Proposal

## Why

The result visual draws from the rows the query returned. That is only right when the query is at exactly the grain the visual shows. When it is not, the app combines values itself, and a value combined by the app is not the model's value:

- A line by year-quarter over a result that also has the date shows several points per quarter.
- A column or bar chart in the same case stacks one bar segment per row, which reads as a sum.
- The matrix adds the values that fall in one cell.

A sum is wrong for any measure that is not additive: a ratio, an average, a distinct count, a closing balance.

Only the model can say what a measure is at a given grain. So a visual that shows a different grain from the query has to ask the model.

## What Changes

- **The app never combines measure values.** Every value on a visual is one the model returned for exactly that point.
- **The visual has its own fields**, chosen from the query's columns and measures: an axis, an optional legend and the values.
- **When the visual's fields are the query's fields, it draws from the result.** No second query.
- **When the visual leaves out some of the query's columns, it sends its own query**: the same filters and query measures, grouped by the visual's columns only. The generator that writes the builder's DAX writes it. The viewer can see that DAX and open it as a query of its own.
- **A hand-written query is charted as it is, or not at all.** If each point of the chart has one row, it is drawn. If not, the visual says which columns make the result more detailed than the chart.
- **The matrix is removed**, because it adds. A matrix with a hierarchy on rows and totals computed by the model was part of this proposal and was taken out on 10 December 2026; it is left for a change of its own.
- **BREAKING for viewers**: a chart that used to draw several marks per point now either asks the model for the right grain or explains why it cannot draw. The grid's in-place sort and filter no longer change the visual once it has its own query.

## Capabilities

### New Capabilities
- `result-visual`: what the visual shows, which fields it uses, when it asks the model for its own rows, and what happens for a hand-written query.

### Modified Capabilities

None in the archived specs. The visual requirements in the open `explore-plus-poc` change (`query-results`: "Results can be shown as a visual" and "Visual fields are mapped automatically and can be changed") are replaced by this change's `result-visual` spec; they are removed from that change when this one is applied.

## Impact

- **Code**: `src/results` (visual mapping, the visual, the visual's own query, and the matrix taken out), the store (a second run per tab for the visual, its state and cancel), the layout settings (the divider between the table and the visual, and Auto refresh), saved query content (the visual's fields). The builder's generator and the fixture client answer the visual's query as they are, because it is in the builder's form.
- **Queries against the model**: one more request per run when the visual is on and uses fewer columns than the query, and one each time the viewer refreshes the visual after changing its fields. They count towards the same per-user rate limit.
- **Specs and docs**: `result-visual` spec here; `docs/using/results.md`.
- **Out of scope**: a matrix, numeric columns as values with a chosen aggregation ("Sum of Quantity"), sorting an axis by a model's sort-by column, small multiples, re-evaluating measures over a hand-written query's rows, exporting the visual's rows.
