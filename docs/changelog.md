---
description: What each version of Explore+ holds, newest first
tags:
  - releases
hide:
  - navigation
---

# Changelog

Versions are numbered `<major>.<minor>.<patch>`. Explore+ is not published as a package: you [deploy it](get-started/index.md) from a clone of the [repository](https://github.com/EvaluationContext/explore-plus), so a version is a state of its `main` branch, and the number is the `version` in `package.json`.

## Unreleased

These changes are on `main` and not yet in a numbered version.

### :material-download-outline: Installing

- :material-shield-check-outline: **The Rayfin CLI's `tar` package is moved to a fixed version.** The CLI only uses it to unpack project templates, and it is not in the app. The CLI's other packages are left as Rayfin ships them. [Clone and Install](get-started/index.md#clone-and-install).

## 0.3.0 - December 2026

:fontawesome-brands-github: [Source on GitHub](https://github.com/EvaluationContext/explore-plus) · :material-rocket-launch-outline: [Install in Fabric](get-started/index.md)

This version is about the Linked table export. Its query can be edited in Excel and keeps the row limit, and Excel's Power BI pane lists the table. It is tagged [`0.3.0`](https://github.com/EvaluationContext/explore-plus/tree/0.3.0) in the repository, and has not been published as a GitHub release.

### :material-microsoft-excel: Excel

- :material-pencil-outline: **Edit a linked table's query in Excel.** Editing it from the table failed with a driver error. It now works. [Export](using/excel.md#export) · :octicons-issue-opened-16: [Issue #12](https://github.com/EvaluationContext/explore-plus/issues/12).
- :material-table-row-height: **Linked tables keep the row limit.** A builder query is exported with its row limit, so Excel fetches no more rows than the results show. [Export](using/excel.md#export) · :octicons-issue-opened-16: [Issue #13](https://github.com/EvaluationContext/explore-plus/issues/13).
- :material-refresh: **Linked tables refresh in the foreground.** Excel waits for the rows before it carries on. [Export](using/excel.md#export).
- :material-link-variant: **Linked tables show in Excel's Power BI pane.** A query of columns and model measures is listed there, and its fields can be changed in the pane. [Export](using/excel.md#export) · :octicons-issue-opened-16: [Issue #14](https://github.com/EvaluationContext/explore-plus/issues/14).

## 0.2.0 - December 2026

:fontawesome-brands-github: [Source on GitHub](https://github.com/EvaluationContext/explore-plus) · :material-rocket-launch-outline: [Install in Fabric](get-started/index.md)

This version is mostly about deploying. You now list your semantic models in one file and run one command, which checks them and names anything that is wrong. `npm install` works with a corporate npm registry, and a field can be added with a double-click or from its menu. It is tagged [`0.2.0`](https://github.com/EvaluationContext/explore-plus/tree/0.2.0) in the repository, and has not been published as a GitHub release.

### :material-download-outline: Installing

- :material-domain: **`npm install` works with a corporate npm registry.** Every version in the lockfile is at least 7 days old, so that your organisation's registry has had time to take it in. Install in Fabric says what to do when the registry does not have a version yet, or when the network gives a certificate error. [Clone and Install](get-started/index.md#clone-and-install).
- :material-shield-check-outline: **Packages with known vulnerabilities are moved to fixed versions.** That covers `dompurify`, which comes with the DAX editor, and `unzipper`, `uuid` and `glob`, which come with the Excel library. Only `dompurify` is in the app itself; the others are in its tooling. The Rayfin CLI's own packages are left as Rayfin ships them. [Pull request #9](https://github.com/EvaluationContext/explore-plus/pull/9).

### :material-rocket-launch-outline: Deployment

- :material-file-document-edit-outline: **Semantic models are listed in one file.** You list them in `rayfin/models.yml`, which git ignores, and `npm run models` checks each entry, looks it up in Fabric, fills in the names you left out and writes the connectors. When something is wrong it names the model and the key to fix, and writes nothing. [Register Semantic Models](get-started/models.md).
- :material-format-list-checks: **Every deployment build checks the list first.** The build stops when `rayfin/models.yml` is missing or malformed, or was changed without running `npm run models`, and says what to fix. [Deployment Check](get-started/models.md#deployment-check).
- :material-swap-horizontal: **A deployment made with 0.1.0 moves over by itself.** If your clone lists its models in `RAYFIN_PUBLIC_MODELS` in `rayfin/.env`, the first run of `npm run models` makes `rayfin/models.yml` from that list. [Moving From `RAYFIN_PUBLIC_MODELS`](get-started/models.md#moving-from-rayfin_public_models).
- :material-lock-outline: **The tests catch a tenant's id about to be committed.** `npm test` fails on a workspace or model id in a tracked file, or in a new file git does not ignore, and names the file and the line. The repository ships with no connector of its own. [Invariants](contributing/index.md#invariants).

### :material-cursor-default-click-outline: Adding Fields

- :material-gesture-double-tap: **Double-click a field to add it.** In the Data pane or the model view, a double-click adds a field to the builder, or into the DAX editor at its cursor when the query is DAX only. [Data Pane](using/screen.md#data-pane).
- :material-menu: **A field's menu.** Right-click a field, or use the menu key, for Add to builder, Add to DAX query and, on a measure, all three Define commands, which act on that measure. [Define Measure](using/builder.md#define-measure).

### :material-playlist-plus: Query Builder

- :material-function-variant: **A query measure shows in the DAX as soon as it is defined.** The builder's query measures and the DAX's `DEFINE` block are kept in step, even with nothing in the output. [Query Measures](using/builder.md#query-measures).

### :material-code-brackets: DAX Editor

- :material-palette-outline: **The right-click menu stands out.** It has a background, dividers and a shadow, where before it showed over the query text with none. [The DAX Editor](using/editor.md).

### :material-database-outline: Model Picker

- :material-playlist-remove: **The picker says when no model is registered.** It no longer says that no models match the search. [Unavailable Semantic Models](get-started/models.md#unavailable-semantic-models).
- :material-message-alert-outline: **A refused model shows the service's own message.** It is under the Build permission hint, so a tenant setting that is off can be told apart from a missing permission, and every unavailable model offers Retry. [Unavailable Semantic Models](get-started/models.md#unavailable-semantic-models).

## 0.1.0 - December 2026

:fontawesome-brands-github: [Source on GitHub](https://github.com/EvaluationContext/explore-plus) · :material-play-circle-outline: [Try it in your browser](try-it.md) · :material-rocket-launch-outline: [Install in Fabric](get-started/index.md)

The first public version. Explore+ was built privately before this; that work is folded into one entry, so this page says what Explore+ is, not what it was. It is tagged [`0.1.0`](https://github.com/EvaluationContext/explore-plus/tree/0.1.0) in the repository, and has not been published as a GitHub release. What has and has not been confirmed in a deployed app is listed under [Platform Checks](reference/limits.md#platform-checks).

### :material-playlist-plus: Query Builder

- :material-playlist-plus: **A builder that writes the DAX.** Tick fields in the Data pane, add filters and a sort order, and the builder writes the query and shows it in the editor. A filter can be on any column, in the output or not, and **Pick values** ticks values from the column itself. [Building a Query](using/builder.md).
- :material-swap-horizontal: **The builder and the DAX stay connected.** An edit that keeps the DAX in the builder's own form updates the builder. Any other edit makes the query DAX only: the builder keeps its last state and stops rewriting your text. Run always executes the DAX shown. [Builder and DAX](using/builder.md#builder-and-dax).
- :material-function-variant: **Query measures, and Define measure.** A measure defined in a query exists only there and never changes the model. Define measure, Define dependent measures and Define and expand measure bring a model measure's own definition into the query, which needs write permission on the model. [Query Measures](using/builder.md#query-measures).

### :material-code-brackets: DAX Editor

- :material-code-brackets: **Monaco, with completion from the model.** Tables, columns, measures and DAX functions complete as you type. Folding, find and replace with regular expressions, several cursors and line moves work as they do in Power BI's DAX query view. The editor is served by the app itself and loads nothing from another site. [The DAX Editor](using/editor.md).
- :material-format-indent-increase: **Format, through DAX Formatter.** Format tidies the query and can be undone. It sends the query's text outside Fabric, so Explore+ asks before the first use, and a deployment can turn it off with `RAYFIN_PUBLIC_FORMAT=off` in `rayfin/.env`. [Format](using/editor.md#format).

### :material-table: Results

- :material-account-outline: **Every query runs as you.** Explore+ only runs DAX queries, under your own permission on the model, and cannot change a model. That results follow each viewer's own access is documented for the connector and has not been checked with a second viewer. [Permissions](reference/permissions.md).
- :material-table-row-height: **A row limit, applied by the model where it can be.** 1,000 rows unless you change it, set per query. For a query the builder wrote, the model stops at the limit. A query written by hand is fetched whole and cut in the app, which says how many rows came back. [Row Limit](using/results.md#row-limit).
- :material-filter-outline: **Sort and filter in place.** Each column sorts and filters the rows already returned, without running the query again, and **Add to query** moves a sort or filter into the builder. Values are shown with the model's format strings. [Sort and Filter](using/results.md#sort-and-filter).
- :material-alert-circle-outline: **Failures by kind.** A query error shows the model's own message, and a result that is too large, a network failure and a timeout each say what they are. The previous result stays on screen until a new query succeeds. [Failures](using/results.md#failures).

### :material-chart-bar: Visual

- :material-chart-bar: **A chart beside the table.** Stacked column, clustered column, stacked bar, clustered bar and line, with the axis, the legend and the values chosen from the query's own fields. Table and Visual show either or both, with a divider between them to drag. The type and the fields are saved with the query. [The Visual](using/results.md#the-visual).
- :material-database-check-outline: **Values come from the model.** A chart that uses every column of the query is drawn from the rows in the table. One that leaves a column out asks the model for rows of its own, with the query's filters and query measures, so a ratio or an average is right at the chart's grain. A stacked chart stacks the legend's values and writes no total on them. [Chart Values](using/results.md#chart-values).
- :material-refresh: **Refresh, and Auto refresh.** The chart's query runs after Run and when Visual is turned on. A change of its fields waits for Refresh, unless Auto refresh is on. It is off to begin with, because each fetch is a query against the model. [Refresh](using/results.md#refresh).
- :material-eye-outline: **The chart's query is yours to see.** View query shows the DAX the chart sent, and Open as a query puts it in a new tab. Messages lists the chart's runs apart from the query's. [Refresh](using/results.md#refresh).
- :material-palette-outline: **Drawn as Power BI draws a chart.** The colours, gridlines, bars, lines and legend follow the Fluent 2 theme of a new Power BI report. [The Visual](using/results.md#the-visual).
- :material-pencil-outline: **A hand-written query is charted from its own rows.** It needs one row for each point of the chart, and the visual says which columns are in the way when it has more. [Hand-Written Queries](using/results.md#hand-written-queries).

### :material-history: Saved Queries

- :material-content-save-outline: **Named queries with their earlier versions.** Save a query with a name and a description. Saving over it keeps what it was before, up to five versions, and your recent runs are listed beside your saved queries. [Saved Queries](using/saved-queries.md).
- :material-database-off-outline: **Kept in your browser, with no database.** That keeps the app's capacity cost low and lets it run in a Power BI Pro workspace. Clearing the browser's data deletes saved queries, and they do not follow you to another browser. They are kept apart by who is signed in. [Storage](using/saved-queries.md#storage).

### :material-microsoft-excel: Excel

- :material-export: **Four ways out.** Copy to clipboard, a Static workbook with a copy of the result, a Linked table workbook that runs the query from Excel, and a PivotTable connected to the model as Analyze in Excel gives. [Export](using/excel.md#export).
- :material-import: **And a way back.** Open from Excel reads the query out of a Linked table workbook and restores the builder with it, so a query sent to Excel can be changed in Explore+ again. [Open from Excel](using/excel.md#open-from-excel).

### :material-sitemap-outline: Screen and Model View

- :material-dock-left: **Everything you pick from is on the left.** The model picker, saved queries and the model's fields are in two panes. The builder, the DAX and the model sit side by side in any combination, with the result below and a tab for each open query. [The Screen](using/screen.md).
- :material-sitemap-outline: **The model beside the query.** A diagram of the model's tables and relationships, with what the current query uses highlighted. Fields can be dragged from it into the builder or the editor. [Model View](using/screen.md#model-view).

### :material-rocket-launch-outline: Deployment

- :material-rocket-launch-outline: **A Fabric App you deploy yourself.** Clone the repository, register the semantic models it may query and deploy with the Rayfin CLI, to a workspace that is Pro or on a capacity. The app has no database and no functions. [Install in Fabric](get-started/index.md).
- :material-format-list-checks: **Only the models you register.** Each semantic model is a connector that runs as the signed-in viewer. A model a viewer cannot query is listed as unavailable, with the reason. [Register Semantic Models](get-started/models.md).
- :material-lock-outline: **Nothing about your tenant in the repository.** Workspace and model ids live in `rayfin/.env`, which git ignores, and sign-in is accepted only from the deployed app's own address. [Allow Sign-In](get-started/index.md#allow-sign-in).
- :material-clipboard-check-outline: **Platform checks, off unless you turn them on.** A deployment can offer checks on the Help tab that report what the platform allows. They query every registered model, so they are for the person deploying the app. [Platform Checks](reference/limits.md#platform-checks).

### :material-book-open-variant: Documentation and Repository

- :material-play-circle-outline: **A demo that runs in the page.** The site embeds the app itself, on made-up data and connected to nothing. [Try It](try-it.md).
- :material-source-pull: **Contributions through pull requests.** A pull request is checked by lint, the type check, the unit tests, the documentation build and the browser tests before it can be merged. The licence is MIT. [Contributing](contributing/index.md).
