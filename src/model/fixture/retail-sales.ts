import { column, manyToOne, measure, table, type ModelFixture, type Recording } from "./types";

/** The model shown in design/mockup.html: a small retail star schema, with a hidden lookup table and two hidden columns. */
const product = [
    { ProductKey: 1, Product: "Laptop 14", Category: "Electronics", Subcategory: "Computers", Brand: "Contoso", "Unit Cost": 620 },
    { ProductKey: 2, Product: "Headphones", Category: "Electronics", Subcategory: "Audio", Brand: "Litware", "Unit Cost": 45 },
    { ProductKey: 3, Product: "Sofa", Category: "Furniture", Subcategory: "Living Room", Brand: "Fabrikam", "Unit Cost": 380 },
    { ProductKey: 4, Product: "Desk", Category: "Furniture", Subcategory: "Office", Brand: "Fabrikam", "Unit Cost": 140 },
    { ProductKey: 5, Product: "Jacket", Category: "Clothing", Subcategory: "Outerwear", Brand: "Northwind", "Unit Cost": 38 },
    { ProductKey: 6, Product: "Trainers", Category: "Clothing", Subcategory: "Footwear", Brand: "Northwind", "Unit Cost": 29 },
    { ProductKey: 7, Product: "Coffee", Category: "Grocery", Subcategory: "Drinks", Brand: "Contoso", "Unit Cost": 4.2 },
    { ProductKey: 8, Product: "Building Blocks", Category: "Toys", Subcategory: "Construction", Brand: "Litware", "Unit Cost": 17 },
];

const date = [2024, 2025, 2026].flatMap((year) =>
    [1, 4, 7, 10].map((month) => ({
        Date: `${year}-${String(month).padStart(2, "0")}-01`,
        Year: year,
        Quarter: `Q${(month + 2) / 3}`,
        Month: ["Jan", "Apr", "Jul", "Oct"][(month - 1) / 3],
        "Month Number": month,
    })),
);

const customer = [
    { CustomerKey: 1, Customer: "Adatum", Segment: "Enterprise", Country: "United Kingdom" },
    { CustomerKey: 2, Customer: "Tailspin", Segment: "Enterprise", Country: "Germany" },
    { CustomerKey: 3, Customer: "Wingtip", Segment: "Small Business", Country: "United Kingdom" },
    { CustomerKey: 4, Customer: "Proseware", Segment: "Small Business", Country: "France" },
    { CustomerKey: 5, Customer: "Lucerne", Segment: "Consumer", Country: "Italy" },
];

const store = [
    { StoreKey: 1, Store: "Leeds", Region: "North", Format: "High Street" },
    { StoreKey: 2, Store: "Manchester", Region: "North", Format: "Retail Park" },
    { StoreKey: 3, Store: "Bristol", Region: "South", Format: "High Street" },
    { StoreKey: 4, Store: "Online", Region: "Online", Format: "Web" },
];

// A lookup the model's author keeps out of the field list: the measures are all in pounds already.
const currency = [
    { CurrencyKey: 1, Currency: "GBP", "Rate to GBP": 1 },
    { CurrencyKey: 2, Currency: "EUR", "Rate to GBP": 0.86 },
];

/** The query in the mockup, with the numbers shown there. */
const MARGIN_BY_CATEGORY = `DEFINE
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
ORDER BY 'Date'[Year] DESC, [Total Sales] DESC`;

/** The rows the mockup's query returns: year, category, total sales and margin %. */
const MARGIN_BY_CATEGORY_ROWS: readonly (readonly [year: number, category: string, sales: number, marginPercent: number])[] = [
    [2026, "Electronics", 4812300, 0.312],
    [2026, "Furniture", 3104870, 0.278],
    [2026, "Clothing", 2296410, 0.425],
    [2026, "Grocery", 1875020, 0.184],
    [2026, "Toys", 962150, 0.351],
    [2025, "Electronics", 4390640, 0.306],
    [2025, "Furniture", 2987300, 0.269],
    [2025, "Clothing", 2410980, 0.417],
    [2025, "Grocery", 1790400, 0.189],
    [2025, "Toys", 884720, 0.338],
];

type Grain = "Year" | "Category" | null;

/**
 * What the model would answer when a visual asks the mockup's query for fewer columns: by year, by category, or
 * with no column at all, for either measure or both. Without these, fixture mode would make numbers up for the
 * visual's query, and a chart by category would not agree with the table by year and category beside it.
 * Total sales add up. Margin % does not: it is the margin of the whole group over its sales, as the model's
 * measure gives it, which is the point of asking the model.
 * The DAX is written as the app writes the visual's query, and a unit test holds the two together.
 */
function coarserAnswers(): Recording[] {
    const measureSets = [["Total Sales"], ["Margin %"], ["Total Sales", "Margin %"]] as const;
    const grains: readonly Grain[] = ["Year", "Category", null];
    return grains.flatMap((grain) =>
        measureSets.map((measures): Recording => {
            const withSales = (measures as readonly string[]).includes("Total Sales");
            const column = grain === "Year" ? "'Date'[Year]" : grain === "Category" ? "'Product'[Category]" : null;
            // The query's own sort where the visual still has the field, then the visual's column.
            const order = [...(grain === "Year" ? ["'Date'[Year] DESC"] : []), ...(withSales ? ["[Total Sales] DESC"] : []), ...(grain === "Category" ? ["'Product'[Category] ASC"] : [])];
            const dax = [
                MARGIN_BY_CATEGORY.slice(0, MARGIN_BY_CATEGORY.indexOf("EVALUATE")),
                "EVALUATE\nSUMMARIZECOLUMNS (",
                [...(column ? [column] : []), "TREATAS ( { 2025, 2026 }, 'Date'[Year] )", ...measures.map((name) => `"${name}", [${name}]`)].map((arg) => `    ${arg}`).join(",\n"),
                ")",
                ...(order.length > 0 ? [`ORDER BY ${order.join(", ")}`] : []),
            ].join("\n");

            const groups = new Map<number | string | null, { sales: number; margin: number }>();
            for (const [year, category, sales, marginPercent] of MARGIN_BY_CATEGORY_ROWS) {
                const key = grain === "Year" ? year : grain === "Category" ? category : null;
                const group = groups.get(key) ?? { sales: 0, margin: 0 };
                groups.set(key, { sales: group.sales + sales, margin: group.margin + sales * marginPercent });
            }
            const totals = [...groups].map(([key, group]) => ({ key, sales: group.sales, marginPercent: Math.round((group.margin / group.sales) * 1000) / 1000 }));
            totals.sort((a, b) => (grain === "Year" ? Number(b.key) - Number(a.key) : 0) || (withSales ? b.sales - a.sales : 0) || String(a.key).localeCompare(String(b.key), "en"));

            return {
                dax,
                result: {
                    columns: [
                        ...(grain === "Year" ? [{ name: "Date[Year]", dataType: "int64" } as const] : grain === "Category" ? [{ name: "Product[Category]", dataType: "string" } as const] : []),
                        ...measures.map((name) => (name === "Total Sales" ? ({ name: "[Total Sales]", dataType: "decimal" } as const) : ({ name: "[Margin %]", dataType: "double" } as const))),
                    ],
                    rows: totals.map((total) => [...(grain === null ? [] : [total.key]), ...measures.map((name) => (name === "Total Sales" ? total.sales : total.marginPercent))]),
                },
            };
        }),
    );
}

export const retailSales: ModelFixture = {
    access: "available",
    tables: [
        table(
            "Sales",
            [
                column("Sales", "OrderDate", "dateTime", "dd/MM/yyyy"),
                column("Sales", "ProductKey", "int64"),
                column("Sales", "CustomerKey", "int64"),
                column("Sales", "StoreKey", "int64"),
                // The common real case: a surrogate key that is hidden, and is one end of a relationship.
                column("Sales", "CurrencyKey", "int64", undefined, true),
                column("Sales", "Quantity", "int64", "#,0"),
                column("Sales", "UnitPrice", "decimal", "#,0.00", true),
            ],
            [
                measure("Sales", "Total Sales", "decimal", "SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] )", "#,0", "Sales value at list price."),
                measure("Sales", "Total Cost", "decimal", "SUMX ( Sales, Sales[Quantity] * RELATED ( 'Product'[Unit Cost] ) )", "#,0"),
                measure("Sales", "Margin", "decimal", "[Total Sales] - [Total Cost]", "#,0"),
                measure("Sales", "Margin %", "double", "DIVIDE ( [Margin], [Total Sales] )", "0.0%", "Margin as a share of sales."),
                measure("Sales", "Sales PY", "decimal", "CALCULATE ( [Total Sales], SAMEPERIODLASTYEAR ( 'Date'[Date] ) )", "#,0"),
                measure("Sales", "Sales YoY %", "double", "DIVIDE ( [Total Sales] - [Sales PY], [Sales PY] )", "0.0%"),
                measure("Sales", "Order Count", "int64", "COUNTROWS ( Sales )", "#,0"),
            ],
        ),
        table("Product", [
            column("Product", "ProductKey", "int64"),
            column("Product", "Product", "string"),
            column("Product", "Category", "string"),
            column("Product", "Subcategory", "string"),
            column("Product", "Brand", "string"),
            column("Product", "Unit Cost", "decimal", "#,0.00"),
        ]),
        table("Date", [
            column("Date", "Date", "dateTime", "dd/MM/yyyy"),
            column("Date", "Year", "int64", "0"),
            column("Date", "Quarter", "string"),
            column("Date", "Month", "string"),
            column("Date", "Month Number", "int64", "0"),
        ]),
        table("Customer", [
            column("Customer", "CustomerKey", "int64"),
            column("Customer", "Customer", "string"),
            column("Customer", "Segment", "string"),
            column("Customer", "Country", "string"),
        ]),
        table("Store", [
            column("Store", "StoreKey", "int64"),
            column("Store", "Store", "string"),
            column("Store", "Region", "string"),
            column("Store", "Format", "string"),
        ]),
        // A hidden table, with a relationship to it. Only the model view shows it.
        table("Currency", [column("Currency", "CurrencyKey", "int64"), column("Currency", "Currency", "string"), column("Currency", "Rate to GBP", "double", "0.00")], [], true),
    ],
    relationships: [
        manyToOne("Sales", "OrderDate", "Date", "Date"),
        manyToOne("Sales", "ProductKey", "Product", "ProductKey"),
        manyToOne("Sales", "CustomerKey", "Customer", "CustomerKey"),
        manyToOne("Sales", "StoreKey", "Store", "StoreKey"),
        manyToOne("Sales", "CurrencyKey", "Currency", "CurrencyKey"),
    ],
    rows: {
        Product: product,
        Date: date,
        Customer: customer,
        Store: store,
        Currency: currency,
        Sales: [
            { OrderDate: "2026-01-01", ProductKey: 1, CustomerKey: 1, StoreKey: 1, CurrencyKey: 1, Quantity: 2, UnitPrice: 899 },
            { OrderDate: "2026-04-01", ProductKey: 3, CustomerKey: 2, StoreKey: 2, CurrencyKey: 1, Quantity: 1, UnitPrice: 540 },
            { OrderDate: "2025-07-01", ProductKey: 5, CustomerKey: 3, StoreKey: 3, CurrencyKey: 1, Quantity: 4, UnitPrice: 65 },
            { OrderDate: "2025-10-01", ProductKey: 7, CustomerKey: 5, StoreKey: 4, CurrencyKey: 2, Quantity: 12, UnitPrice: 5.5 },
        ],
    },
    recordings: [
        {
            dax: MARGIN_BY_CATEGORY,
            result: {
                columns: [
                    { name: "Date[Year]", dataType: "int64" },
                    { name: "Product[Category]", dataType: "string" },
                    { name: "[Total Sales]", dataType: "decimal" },
                    { name: "[Margin %]", dataType: "double" },
                ],
                rows: MARGIN_BY_CATEGORY_ROWS,
            },
        },
        ...coarserAnswers(),
    ],
};
