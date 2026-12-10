# Design

## Context

- The builder holds the query as state (columns, measures, filters, query measures, sort) and one generator writes `DEFINE ... EVALUATE SUMMARIZECOLUMNS ( columns, filters, "Name", [Measure] ) ORDER BY ...` from it. A query the viewer edited by hand is "detached": the app has its DAX and its result, not its state.
- Before this change the visual mapped result columns to an axis, a legend and values, and drew every row. The charts drew one mark per row. The matrix added the values that landed in the same cell.
- The connector runs one `EVALUATE` per request, as the signed-in viewer, with a row limit. It has no cancel; the app stops waiting.
- Fabric's Explore item and Power BI visuals each send their own query for what they show.

## Goals / Non-Goals

**Goals:**
- No number on a visual that the model did not compute for that point.
- A chart at a coarser grain than the query without the viewer rewriting the query.
- Nothing hidden: the DAX behind the visual can be seen and taken away as a query.

**Non-Goals:**
- A report canvas, several visuals per query, or formatting options.
- Implicit measures: a numeric column summed, averaged or counted by the visual.
- Charting a hand-written query at a grain other than its own.
- A matrix. See decision 6.

## Decisions

1. **The rule: the app never combines measure values.** It is the one rule everything else follows from. It rules out summing, averaging or picking "the first" when several rows share a point.

2. **The visual's fields are a subset of the query's fields.** Axis and legend are chosen from the query's columns, values from its measures. The visual cannot use a field the query does not have. This keeps one mental model: the visual is the same question, asked with fewer columns. Alternative considered: a visual with wells of its own, independent of the query, as in Explore. Rejected for now: it makes the visual a second query builder and the table and the visual two unrelated things.

3. **Same fields, same rows.** When the visual uses every column of the query, it draws from the result already on screen. No request is made. This is the common case straight after building a query.

4. **Fewer columns, its own query.** When the visual leaves out one or more of the query's columns, the app generates the visual's query from the builder's state as it was when the query last ran: the visual's columns only, every filter, every query measure in `DEFINE`, the visual's measures. Writing it from the run, and not from the builder as it is now, keeps the visual and the table answers to the same question; a query changed since then shows in both after the next Run. The visual's query is ordered as the query is sorted, for every sorted field the visual still has, and then by the axis and the legend. So a query sorted by sales is charted in that order, and where the row limit cuts the rows off, the ones kept are the first in that order. It is the same generator, so the DAX has the same form the builder's has and is covered by the same checks against a real model. Alternative considered: grouping the returned rows in the browser. Rejected by decision 1.

5. **A hand-written query is charted as it is.** The app has no state to regenerate from. If every axis and legend combination occurs on one row, the chart is drawn from the result. If not, the visual does not draw; it names the columns that make the result more detailed and says what to do (add one as the legend, or query at the chart's grain). Alternative considered: wrapping the hand-written query's rows as a filter inside a new `SUMMARIZECOLUMNS` so the model re-evaluates the measures. It works only when every column keeps its link to the model and every value is a measure; it is left for later.

6. **No matrix in this change.** The proposal had a third stage: a matrix whose rows are an ordered list of the query's columns, with subtotals and a grand total asked of the model (`ROLLUPADDISSUBTOTAL`), so that totals are right for measures that do not add up. The owner took it out of this change on 10 December 2026, with the charts built and in use. It is left for a change of its own. What that change will have to settle: its query is not in the builder's form, so the model does not apply the row limit to it, fixture mode cannot answer it, and it cannot be opened as a builder query, none of which the charts had to solve.

7. **The matrix that adds is removed.** It went in the first stage, because it showed wrong numbers. A saved query that names it opens as a chart.

8. **When the visual's query runs.** With Run, straight after the query's own result arrives; and when the viewer presses Refresh on the visual. Changing the visual's fields or type does not run anything: the visual says it is out of date and offers Refresh, and keeps showing what it had, marked as such, where the type can still draw it. Turning the Visual on while a result is showing runs it once: the switch asks for the visual, and costs what Refresh costs. A change that the rows in hand already cover, such as another chart type or one value fewer, is drawn at once. Cancel stops waiting for both. A failure of the visual's query leaves the table as it is and is reported on the visual and in Messages. Alternative considered: running at once on every change. Rejected by the owner: each change would be a request against a production model, and several changes are usually made before the visual is wanted.

9. **The visual's query is shown, not hidden.** The visual has "View query", which shows its DAX, and "Open as a query", which opens it in a new tab attached to the builder. Its runs are listed in Messages with their duration and row count. They are not added to recent runs.

10. **The grid's in-place sort and filter stay with the grid.** They act on rows already returned. Once the visual has rows of its own they cannot apply to it. "Add to query" moves a sort or filter into the query, and then both follow it. When the visual draws from the result (decision 3) it follows the in-place filter as today.

11. **Row limit.** The visual's query is sent with the row limit of the run. It is in the builder's form, so the deployed model client has the model apply the limit, as it does for the query itself. A visual whose rows were cut off says so, as the grid does.

12. **Saved with the query.** The visual's type and fields are saved with the query, as its settings are now. Opening a saved query does not run anything; the visual draws after the next Run.

13. **Fixture mode.** The fixture client already synthesises a result from builder state, so it answers a visual's query the same way.

## Stages

1. **Stop showing wrong numbers.** Charts refuse to draw when several rows share a point and say why; the matrix is removed. Small, and correct on its own.
2. **Visual queries for charts.** Decisions 2 to 4 and 8 to 12 for column, bar and line charts.

Each stage can ship without the next. A third stage, the matrix, was taken out of this change (decision 6).

**10 December 2026: stage 2 is built and the visual is back in the results.** The visual was out of the results from 9 December, at the owner's request, until stage 2 was built. It is back with column, bar and line charts. The owner tried it in a deployed app that day and asked for the refinements below. The docs, the site's home page, the README and the screenshots then took the visual back. It is part of version 0.1.0 in the changelog: that version had not been tagged when the visual was built, so the owner had it folded in, and the tag `0.1.0` was made after. The link preview image still shows a result as a table going to Excel, which is still true of the app.

## Risks / Trade-offs

- **More requests against the model.** One per run with the visual on at a coarser grain, and one per Refresh. Mitigation: none is made when the fields match (decision 3); nothing runs until the viewer asks (decision 8); requests share the existing per-user rate limit handling.
- **Two results on screen that are not the same rows.** The table can show dates while the chart shows quarters. Mitigation: the visual states its grain ("by Year Quarter") and offers its query.
- **A hand-written query gets less.** It is charted only at its own grain. Accepted for now (decision 5).
- **Axis order.** A text axis such as a month name sorts alphabetically unless the model's sort-by column is used. Out of scope here; noted for later.
- **The name `matrix` in saved queries.** Stage 1 removed the matrix, and a saved query that names it opens as a column chart without the stored value being rewritten. A later matrix stored under the same name would read such an old setting, in its axis and legend shape, as its own. It has to be stored under a name of its own, or check the shape.
- **Stage 1 went by rows, stage 2 goes by columns.** Until the visual had a query of its own, a chart was drawn whenever each point had one row among the rows it drew from, which included a result filtered in place down to one row per point. From stage 2 the test is whether the visual uses every column of the query, and the test by rows remains for a hand-written query.

## Decided by the owner

- Stage 1 goes ahead first.
- A change to the visual's fields waits for a Refresh; it does not run at once.
- The matrix was wanted in the form first proposed, and was then taken out of this change on 10 December 2026 (decision 6).
- Numeric columns as values with a chosen aggregation stay out of scope.

## Refined by the owner, 10 December 2026

After trying stage 2 in a deployed app the owner asked for these, and they are built:

- **Stacked charts.** With the date on the legend the owner expected one bar per quarter with a part for each date, not a column for each date. Stacked column and stacked bar are offered beside the clustered ones, and a chart with a legend starts stacked, as a Power BI column chart does. Decision 1 still holds: each part is a value the model returned, the app writes no total on a stack, and only the legend's values are stacked. Two measures are never laid on one another, because that would read as their sum; each has a stack of its own. The height of a stack is the eye adding the parts, as in Power BI, and means something only for a measure that adds up. The clustered chart is there for the others.
- **A divider between the table and the visual**, dragged or moved with the arrow keys, its position kept for the viewer with the rest of the layout.
- **Charts in the manner of Power BI's own.** The owner named the reference: the Fluent 2 base theme that Power BI gives a new report (`Fluent2-CY26SU11`). From it come the data colours, all thirty-two in order; solid gridlines in its pale grey, for the values only; no axis lines, ticks or axis titles; bars that take half of each category's width, with two pixels between the parts of a stack; smooth lines three pixels thick, without markers; and a legend along the bottom with no title. The theme file is not copied into the repository, only these values. Two things are not taken from it. Its text is sized for a report page, 10.5 point labels under a 15 point title, and the chart here keeps the app's own smaller sizes in the same order. Its title font, DIN, is not one the app can serve, so the title is in the app's font. K, M and bn on the value axis are Power BI's display units, not the theme's. The owner called this a good first iteration, with room to improve later.
- **Refresh as a button**, in the visual's header, filled like Run while the chart is waiting for rows.
- **Auto refresh**, a switch beside Refresh. This qualifies decision 8, in which the owner chose that a change of fields waits for Refresh: that is still how it starts, and a viewer who wants each change to fetch at once can turn Auto refresh on. It is the viewer's setting, kept with the layout and not with the query, because it is about how the viewer works against the model. With it on, a second change can arrive while the rows for the first are on their way; the later request wins and the earlier answer is dropped unseen.

One fault was found on the way. The owner's chart did not offer Refresh after its legend was removed. A query typed or pasted before the model's metadata has arrived cannot be told from hand-written DAX, so it was held as DAX only, and stayed so once the metadata was in; a hand-written query gets no query of its own for the visual. The app now reads such a query again when the metadata arrives, and the query a result was run from with it. That is the likely cause and is fixed; it has not been confirmed as the cause in the deployed app. The requirement is in the `explore-plus-poc` change's `query-builder` spec.

## Taken as proposed, open to change

On 10 December 2026 the owner asked for stage 2 to be built and deployed so that it can be refined in use. Three points the design had left open were taken as proposed:

- The visual's query is written from the query as it last ran, not from the builder as it is now (decision 4).
- The visual's rows keep the query's sort where the visual has the sorted field, and are then ordered by the axis and the legend (decision 4).
- Turning the Visual on while a result is showing runs the visual's query once (decision 8).
