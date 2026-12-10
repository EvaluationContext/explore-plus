# Tasks

Tests are few and chosen for signal: one test per behaviour a viewer depends on, at one level only.

## 1. Stop showing combined values

- [x] 1.1 Detect when the rows a chart would draw from hold more than one row for an axis and legend combination, and name the result columns that cause it; verify with a unit test over a result by date and year-quarter
- [x] 1.2 Make column, bar and line charts refuse to draw in that case and say which columns make the result more detailed and what to do; verify a browser test of a chart by year-quarter over a query that also has the date
- [x] 1.3 Remove the matrix that adds values, with its settings, tests and docs; verify a saved query that had a matrix opens with a chart type and no error
- [x] 1.4 Remove the visual requirements from the `explore-plus-poc` change's `query-results` spec, which this change's `result-visual` spec replaces; verify both changes validate

## 2. Visual queries for charts

- [x] 2.1 Bring the visual back into the results: take out the switch in `src/results` that turned it off, restore the browser tests that drive the visual, and remove the "table only for now" requirement from the `explore-plus-poc` change's `query-results` spec; verify the Visual switch is offered again, a saved query that had the visual on opens with it on, and the restored browser tests pass
- [x] 2.2 Generate the visual's query from the builder's state as the query last ran: the visual's columns only, every filter, every query measure, the visual's measures, in the query's order where the visual has the sorted field and then by the axis and the legend; verify a unit test of the generated DAX and that it parses back as builder DAX
- [x] 2.3 Run the generated form against a real model, including a query with a filter and an overriding query measure; verify the visual's values equal the same measure queried directly at that grain (they do, against a model from the command line, and the form with the row limit applied by the model runs too; not yet run in a deployed app)
- [x] 2.4 Hold the visual's run beside the tab's run in the store, with the query as it ran: its rows, state, failure, cancel, and whether it is out of date after a change of fields; verify a unit test of run, a change marking it out of date, Refresh, cancel and failure
- [x] 2.5 Draw from the result when the visual uses every column of the query, and from the visual's rows otherwise; verify no request is made in the first case
- [x] 2.6 Limit the visual's field pickers to the query's fields, keep type and fields with the query, and state the visual's grain on it; verify the fields survive a save and reopen
- [x] 2.7 Run the visual's query after Run, when the Visual is turned on and on Refresh, never on a change of fields alone; list its runs in Messages and keep them out of recent runs; verify a browser test of a chart by quarter over a query by date showing one point per quarter
- [x] 2.8 Add View query and Open as a query; verify the opened tab holds the visual's DAX, is attached to the builder and has not run
- [x] 2.9 For a hand-written query, chart at its own grain or explain why not; verify both cases
- [x] 2.10 Make the fixture client answer a visual's query, which it does unchanged because the query is in the builder's form; verify the browser tests above run in fixture mode
- [x] 2.11 Put the visual back in the docs, once the owner has tried it in a deployed app: `docs/using/results.md`, the pages that say results are a table only, the site's home page, the README, the screenshots and the changelog, in its 0.1.0 entry because that version had not been tagged; verify the docs build and no page says a result is a table only

## 2a. Refinements from the first deployed run

- [x] 2.12 Offer stacked column and stacked bar charts that stack the legend's values only, give several values a stack each, and start a chart with a legend stacked; verify a unit test of the stacked chart's form with one value, with two, and with no legend
- [x] 2.13 Put a divider between the table and the visual and keep its position for the viewer; verify a unit test of the limits and a browser test of a drag
- [x] 2.14 Draw charts after Power BI's Fluent 2 base theme: its colours, solid pale gridlines for the values only, no axis lines or axis titles, slim bars, smooth lines, the legend along the bottom with round markers and no title, and K, M and bn on the value axis; verify by looking at each chart type in fixture mode, and a unit test of the value axis labels and of the axes having no title
- [x] 2.15 Make Refresh a button in the visual's header, and add an Auto refresh switch kept for the viewer, with a later request overtaking an earlier one; verify a browser test that a change of legend fetches at once with it on and that it is still on after a reload, and a unit test that an overtaken answer is dropped
- [x] 2.16 Give fixture mode recorded answers for the demo's sample query at each coarser grain, so a chart there agrees with the table beside it; verify a unit test that the app's own query for each grain and choice of values matches a recording, and that margin % by category is the group's own and not a sum
- [x] 2.17 Keep the changelog at one version: fold the visual into the 0.1.0 entry, which had no tag, put `package.json` back to 0.1.0, and say the version is tagged and has no GitHub release; verify the docs build, `package.json` reads 0.1.0 and the changelog has one entry
