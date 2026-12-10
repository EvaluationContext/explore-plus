# src/results

Implements query-results: the result grid, value formatting, in-place sort and filter, and the result visual.

Requirements are in `openspec/specs/query-results/`, and the visual's in `openspec/specs/result-visual/`.

The visual never combines values itself. A chart that uses every column of the query is drawn from the result. One that leaves a column out sends a query of its own, written in `visual-query.ts` from the query as it last ran, and is drawn from the rows the model returns for it.
