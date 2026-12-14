---
description: Build a DAX query in Explore+ by choosing columns, measures, filters and a sort order, and keep the builder and the DAX connected
tags:
  - builder
  - measures
---

# Building a Query

Pick :material-table-column: fields, :material-filter-outline: filters, :material-function-variant: query measures and a :material-swap-vertical: sort order. The builder writes the DAX and shows it in the editor.

=== "Builder"

    ![The builder on the left and the DAX it generates on the right](../assets/screenshots/builder-dax.png)

=== "DAX"

    ```dax
    DEFINE
        MEASURE 'Sales'[Margin %] =
            DIVIDE ( [Margin], [Total Sales], 0 )
        MEASURE 'Sales'[Margin] =
            [Total Sales] - [Total Cost]

    EVALUATE
    SUMMARIZECOLUMNS (
        'Date'[Year],
        'Product'[Category],
        TREATAS ( { 2025, 2026 }, 'Date'[Year] ),
        "Total Sales", [Total Sales],
        "Margin %", [Margin %]
    )
    ORDER BY 'Date'[Year] DESC, [Total Sales] DESC
    ```

## Columns and Measures

These are the fields the query returns, in order.

- Add a field with :material-plus: **Add**, by ticking it in the Data pane, or by dragging it from the Data pane or the model diagram.
- Reorder or remove items. The result columns follow the list.

## Filters

Filter on any column, whether or not it is in the output. Add one with **Add**, or drag a column onto the list.

- The operators depend on the column's data type. **Between** is for numbers and dates.
- **In** and **Not in** take a list. Type the values, or use :material-checkbox-marked-outline: **Pick values** to tick them from the column's own values.

![The Pick values list of an In filter, with two years ticked](../assets/screenshots/pick-values.png)

## Sort

Choose which output columns to sort by, each one's direction, and their order.

## Builder and DAX

The notice above the canvas says which state the query is in.

![A query generated from the builder stays that way while edits keep the builder's form. An edit the builder cannot show leaves the builder out of date, and Regenerate from builder goes back](../assets/diagrams/builder-states.svg)

| Notice | What it means |
|---|---|
| This query is generated from the builder | Every change in the builder rewrites the DAX. |
| The builder is out of date | You edited the DAX in a way the builder cannot show. The builder keeps its last state and stops rewriting your text. |
| This query is DAX only | The DAX was written by hand and has no builder behind it. |

In the last two the query is DAX only: the builder cannot change it.

- An edit that keeps the DAX in the builder's own form does not detach it: the builder updates to match.
- To go back, choose :material-refresh: **Regenerate from builder**. Explore+ asks first, because your hand edits are replaced.
- Run always executes the DAX shown, not what the builder would write.

## Query Measures

A query measure is defined in the query's `#!dax DEFINE` block. It exists only in the query and never changes the model.

- :material-plus: **New** creates a measure with a name and an expression. The expression box has the DAX editor's completion.
- Define a model measure in the query and change its expression, and the builder marks it as a **Query override**. The model's measure is unchanged.
- Query measures show in the DAX as soon as they are defined, even with nothing in the output. The DAX is then the `#!dax DEFINE` block alone, which has nothing to evaluate, so **Run** and the **Linked table** export wait until a column or measure is in the output.

### Define Measure

:material-function-variant: **Define measure** brings a model measure's own definition into the query, from the ribbon or from a measure in the Data pane. All three commands are also in a measure's menu, in the Data pane and the model view: right-click the measure, and the command runs on it without asking which measure.

![The Define measure menu on the ribbon](../assets/screenshots/define-measure.png)

| Command | Adds to the query |
|---|---|
| :material-function-variant: Define measure | The measure, with the model's expression. |
| :material-function-variant: Define dependent measures | The measure and every measure it refers to. |
| :material-function-variant: Define and expand measure | One definition, with the measures it refers to written out inside it. |

For `Margin %` in the demo's Retail Sales model, each command adds:

=== "Define measure"

    ```dax
    DEFINE
        MEASURE 'Sales'[Margin %] =
            DIVIDE ( [Margin], [Total Sales] )
    ```

=== "Define dependent measures"

    ```dax
    DEFINE
        MEASURE 'Sales'[Margin %] =
            DIVIDE ( [Margin], [Total Sales] )
        MEASURE 'Sales'[Margin] =
            [Total Sales] - [Total Cost]
        MEASURE 'Sales'[Total Sales] =
            SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] )
        MEASURE 'Sales'[Total Cost] =
            SUMX ( Sales, Sales[Quantity] * RELATED ( 'Product'[Unit Cost] ) )
    ```

=== "Define and expand measure"

    ```dax
    DEFINE
        MEASURE 'Sales'[Margin %] =
            DIVIDE ( CALCULATE ( CALCULATE ( SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] ) ) - CALCULATE ( SUMX ( Sales, Sales[Quantity] * RELATED ( 'Product'[Unit Cost] ) ) ) ), CALCULATE ( SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] ) ) )
    ```

These need the measure's expression, which a model only returns to viewers with write permission ([permissions](../reference/permissions.md)).
