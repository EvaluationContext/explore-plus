---
template: home.html
description: Explore+ is a community Fabric App, a Fabric-native way to explore a Power BI semantic model and take the result to Excel
hide:
  - navigation
  - toc
---

# :explore-logo: Explore+

A DAX query builder and editor for Power BI semantic models. Export to Excel, and open the workbook in the builder again. Nothing to install: it is a [Fabric App](https://learn.microsoft.com/en-us/fabric/apps/overview).

It is a community project and not a Microsoft product. It is a work in progress: see [Limits](reference/limits.md).

![Explore+ with the builder beside the DAX editor, and the result as a table and a chart](assets/screenshots/builder-dax.png)

<div class="grid cards" markdown>

-   :material-playlist-plus:{ .lg .middle } __Builder__

    ---

    Pick fields, filters and a sort order, and the builder writes the DAX. You do not need to write DAX to start.

    [:octicons-arrow-right-24: Building a Query](using/builder.md)

-   :material-code-brackets:{ .lg .middle } __DAX editor__

    ---

    Edit the query by hand, with completion from the model.

    [:octicons-arrow-right-24: The DAX Editor](using/editor.md)

-   :material-sitemap-outline:{ .lg .middle } __Model view__

    ---

    Tables and relationships, with what the query uses highlighted.

    [:octicons-arrow-right-24: The Screen](using/screen.md#model-view)

-   :material-chart-bar:{ .lg .middle } __Table or visual__

    ---

    Sort and filter the rows, or chart them. A chart's values come from the model.

    [:octicons-arrow-right-24: Results and Visuals](using/results.md)

-   :material-history:{ .lg .middle } __History__

    ---

    A saved query keeps its five previous versions, in your browser. No database, by design, so it runs in a Pro workspace too.

    [:octicons-arrow-right-24: Saved Queries](using/saved-queries.md)

-   :material-swap-horizontal:{ .lg .middle } __Excel, both ways__

    ---

    Export a query as a table Excel refreshes from the model, and open it in the app again to change it.

    [:octicons-arrow-right-24: Excel](using/excel.md)

</div>

[Try it](try-it.md) in your browser. To run it yourself, [get started](get-started/index.md).
