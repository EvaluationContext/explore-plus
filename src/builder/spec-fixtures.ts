import { fixtures } from "@/model/fixture";
import { column, measure, table } from "@/model/fixture/types";
import type { ModelMetadata } from "@/model/types";
import type { BuilderFilter, BuilderState } from "./types";

/**
 * Shared by the builder's specs: the retail model, plus two tables whose names need quoting
 * and escaping and which have the boolean and double columns the retail model lacks.
 */
export const metadata: ModelMetadata = {
    tables: [
        ...fixtures.retailSales.tables,
        table(
            "Cost Centre",
            [
                column("Cost Centre", "Name", "string"),
                column("Cost Centre", "Is Active", "boolean"),
                column("Cost Centre", "Budget [GBP]", "decimal"),
                column("Cost Centre", "Weight", "double"),
            ],
            [measure("Cost Centre", "Budget", "decimal", "SUM ( 'Cost Centre'[Budget [GBP]]] )", "#,0")],
        ),
        table("Buyer's Notes", [column("Buyer's Notes", "Note", "string")]),
    ],
    relationships: fixtures.retailSales.relationships,
    definitionsReadable: true,
};

export interface Shape {
    readonly name: string;
    readonly state: BuilderState;
    readonly dax: string;
}

export const golden: Shape = {
    name: "columns, a filter, query measures and a sort",
    state: {
        items: [
            { kind: "column", table: "Date", name: "Year" },
            { kind: "column", table: "Product", name: "Category" },
            { kind: "measure", name: "Total Sales" },
            { kind: "measure", name: "Margin %" },
        ],
        filters: [{ table: "Date", column: "Year", operator: "in", values: [2025, 2026] }],
        measures: [
            { table: "Sales", name: "Margin %", expression: "DIVIDE ( [Margin], [Total Sales], 0 )", kind: "override" },
            { table: "Sales", name: "Margin", expression: "[Total Sales] - [Total Cost]", kind: "dependency" },
        ],
        sort: [
            { item: { kind: "column", table: "Date", name: "Year" }, direction: "desc" },
            { item: { kind: "measure", name: "Total Sales" }, direction: "desc" },
        ],
    },
    dax: `DEFINE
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
ORDER BY 'Date'[Year] DESC, [Total Sales] DESC`,
};

export const shapes: readonly Shape[] = [
    golden,
    {
        name: "columns only",
        state: {
            items: [
                { kind: "column", table: "Product", name: "Category" },
                { kind: "column", table: "Product", name: "Brand" },
            ],
            filters: [],
            measures: [],
            sort: [],
        },
        dax: `EVALUATE
SUMMARIZECOLUMNS (
    'Product'[Category],
    'Product'[Brand]
)`,
    },
    {
        name: "measures only",
        state: {
            items: [
                { kind: "measure", name: "Total Sales" },
                { kind: "measure", name: "Order Count" },
            ],
            filters: [],
            measures: [],
            sort: [],
        },
        dax: `EVALUATE
SUMMARIZECOLUMNS (
    "Total Sales", [Total Sales],
    "Order Count", [Order Count]
)`,
    },
    {
        name: "ORDER BY without DEFINE, ascending",
        state: {
            items: [
                { kind: "column", table: "Date", name: "Year" },
                { kind: "measure", name: "Total Sales" },
            ],
            filters: [],
            measures: [],
            sort: [{ item: { kind: "column", table: "Date", name: "Year" }, direction: "asc" }],
        },
        dax: `EVALUATE
SUMMARIZECOLUMNS (
    'Date'[Year],
    "Total Sales", [Total Sales]
)
ORDER BY 'Date'[Year] ASC`,
    },
    {
        name: "DEFINE without ORDER BY, a table name with a space and a multi-line expression",
        state: {
            items: [
                { kind: "column", table: "Cost Centre", name: "Name" },
                { kind: "measure", name: "Budget per Order" },
            ],
            filters: [],
            measures: [{ table: "Cost Centre", name: "Budget per Order", expression: "DIVIDE (\n    [Budget],\n\n    [Order Count] // all stores\n)", kind: "new" }],
            sort: [],
        },
        dax: `DEFINE
    MEASURE 'Cost Centre'[Budget per Order] =
        DIVIDE (
            [Budget],

            [Order Count] // all stores
        )

EVALUATE
SUMMARIZECOLUMNS (
    'Cost Centre'[Name],
    "Budget per Order", [Budget per Order]
)`,
    },
    {
        name: "names that need escaping",
        state: {
            items: [
                { kind: "column", table: "Buyer's Notes", name: "Note" },
                { kind: "column", table: "Cost Centre", name: "Budget [GBP]" },
                { kind: "measure", name: 'Net "Plan" [GBP]' },
            ],
            filters: [{ table: "Cost Centre", column: "Budget [GBP]", operator: "gt", values: [0] }],
            measures: [{ table: "Buyer's Notes", name: 'Net "Plan" [GBP]', expression: "SUM ( 'Cost Centre'[Budget [GBP]]] )", kind: "new" }],
            sort: [{ item: { kind: "measure", name: 'Net "Plan" [GBP]' }, direction: "desc" }],
        },
        dax: `DEFINE
    MEASURE 'Buyer''s Notes'[Net "Plan" [GBP]]] =
        SUM ( 'Cost Centre'[Budget [GBP]]] )

EVALUATE
SUMMARIZECOLUMNS (
    'Buyer''s Notes'[Note],
    'Cost Centre'[Budget [GBP]]],
    KEEPFILTERS ( FILTER ( ALL ( 'Cost Centre'[Budget [GBP]]] ), 'Cost Centre'[Budget [GBP]]] > 0 ) ),
    "Net ""Plan"" [GBP]", [Net "Plan" [GBP]]]
)
ORDER BY [Net "Plan" [GBP]]] DESC`,
    },
    {
        name: "query measures with nothing in the output",
        state: {
            items: [],
            filters: [],
            measures: golden.state.measures,
            sort: [],
        },
        dax: `DEFINE
    MEASURE 'Sales'[Margin %] =
        DIVIDE ( [Margin], [Total Sales], 0 )
    MEASURE 'Sales'[Margin] =
        [Total Sales] - [Total Cost]`,
    },
];

export interface FilterCase {
    readonly name: string;
    readonly filter: BuilderFilter;
    /** The filter as an argument of SUMMARIZECOLUMNS. */
    readonly dax: string;
}

function keepFilters(column: string, predicate: string): string {
    return `KEEPFILTERS ( FILTER ( ALL ( ${column} ), ${predicate} ) )`;
}

/** One case for every operator and, between them, every data type a literal can take. */
export const filterCases: readonly FilterCase[] = [
    {
        name: "in, string",
        filter: { table: "Product", column: "Category", operator: "in", values: ["Electronics", "Toys", "Grocery"] },
        dax: `TREATAS ( { "Electronics", "Toys", "Grocery" }, 'Product'[Category] )`,
    },
    {
        name: "in, dateTime",
        filter: { table: "Date", column: "Date", operator: "in", values: ["2026-01-01", "2026-04-01"] },
        dax: `TREATAS ( { DATE ( 2026, 1, 1 ), DATE ( 2026, 4, 1 ) }, 'Date'[Date] )`,
    },
    {
        name: "in, decimal",
        filter: { table: "Product", column: "Unit Cost", operator: "in", values: [4.2, 17] },
        dax: `TREATAS ( { 4.2, 17 }, 'Product'[Unit Cost] )`,
    },
    {
        name: "notIn, int64",
        filter: { table: "Date", column: "Year", operator: "notIn", values: [2024, 2025] },
        dax: keepFilters("'Date'[Year]", "NOT ( 'Date'[Year] IN { 2024, 2025 } )"),
    },
    {
        name: "is, string with a quote in it",
        filter: { table: "Product", column: "Product", operator: "is", values: ['Laptop 14"'] },
        dax: keepFilters("'Product'[Product]", `'Product'[Product] = "Laptop 14"""`),
    },
    {
        name: "is, boolean",
        filter: { table: "Cost Centre", column: "Is Active", operator: "is", values: [true] },
        dax: keepFilters("'Cost Centre'[Is Active]", "'Cost Centre'[Is Active] = TRUE"),
    },
    {
        name: "isNot, boolean",
        filter: { table: "Cost Centre", column: "Is Active", operator: "isNot", values: [false] },
        dax: keepFilters("'Cost Centre'[Is Active]", "'Cost Centre'[Is Active] <> FALSE"),
    },
    {
        name: "isNot, dateTime",
        filter: { table: "Sales", column: "OrderDate", operator: "isNot", values: ["2026-01-31"] },
        dax: keepFilters("'Sales'[OrderDate]", "'Sales'[OrderDate] <> DATE ( 2026, 1, 31 )"),
    },
    {
        name: "contains",
        filter: { table: "Product", column: "Product", operator: "contains", values: ["top"] },
        dax: keepFilters("'Product'[Product]", `CONTAINSSTRING ( 'Product'[Product], "top" )`),
    },
    {
        name: "startsWith",
        filter: { table: "Customer", column: "Customer", operator: "startsWith", values: ["Ada"] },
        dax: keepFilters("'Customer'[Customer]", `LEFT ( 'Customer'[Customer], 3 ) = "Ada"`),
    },
    {
        name: "isBlank",
        filter: { table: "Store", column: "Region", operator: "isBlank", values: [] },
        dax: keepFilters("'Store'[Region]", "ISBLANK ( 'Store'[Region] )"),
    },
    {
        name: "isNotBlank",
        filter: { table: "Store", column: "Region", operator: "isNotBlank", values: [] },
        dax: keepFilters("'Store'[Region]", "NOT ISBLANK ( 'Store'[Region] )"),
    },
    {
        name: "gt, decimal",
        filter: { table: "Product", column: "Unit Cost", operator: "gt", values: [99.5] },
        dax: keepFilters("'Product'[Unit Cost]", "'Product'[Unit Cost] > 99.5"),
    },
    {
        name: "gte, int64",
        filter: { table: "Sales", column: "Quantity", operator: "gte", values: [10] },
        dax: keepFilters("'Sales'[Quantity]", "'Sales'[Quantity] >= 10"),
    },
    {
        name: "lt, negative double",
        filter: { table: "Cost Centre", column: "Weight", operator: "lt", values: [-0.25] },
        dax: keepFilters("'Cost Centre'[Weight]", "'Cost Centre'[Weight] < -0.25"),
    },
    {
        name: "lte, dateTime",
        filter: { table: "Date", column: "Date", operator: "lte", values: ["2026-01-31"] },
        dax: keepFilters("'Date'[Date]", "'Date'[Date] <= DATE ( 2026, 1, 31 )"),
    },
    {
        name: "between, int64",
        filter: { table: "Date", column: "Month Number", operator: "between", values: [4, 9] },
        dax: keepFilters("'Date'[Month Number]", "'Date'[Month Number] >= 4 && 'Date'[Month Number] <= 9"),
    },
    {
        name: "between, dateTime",
        filter: { table: "Sales", column: "OrderDate", operator: "between", values: ["2025-01-01", "2025-12-31"] },
        dax: keepFilters("'Sales'[OrderDate]", "'Sales'[OrderDate] >= DATE ( 2025, 1, 1 ) && 'Sales'[OrderDate] <= DATE ( 2025, 12, 31 )"),
    },
];

/** A query with one output column and the filter, which is the last argument and so on a line of its own. */
export function stateWithFilter(filter: BuilderFilter): BuilderState {
    return { items: [{ kind: "column", table: "Product", name: "Category" }], filters: [filter], measures: [], sort: [] };
}
