import { describe, expect, it } from "vitest";
import type { BuilderFilter, BuilderState, FilterOperator, FilterValue, OutputItem } from "@/builder/types";
import type { ModelMetadata, QueryResult } from "../types";
import { fixtures } from "./index";
import { synthesizeResult } from "./synthesize";

const fixture = fixtures.retailSales;
const metadata: ModelMetadata = { tables: fixture.tables, relationships: fixture.relationships, definitionsReadable: true };

const col = (table: string, name: string): OutputItem => ({ kind: "column", table, name });
const measure = (name: string): OutputItem => ({ kind: "measure", name });
const filter = (table: string, column: string, operator: FilterOperator, ...values: FilterValue[]): BuilderFilter => ({ table, column, operator, values });

function run(state: Partial<BuilderState>): QueryResult {
    return synthesizeResult({ items: [], filters: [], measures: [], sort: [], ...state }, fixture, metadata);
}

function valuesOf(result: QueryResult, name: string): unknown[] {
    const index = result.columns.findIndex((c) => c.name === name);
    expect(index, `column ${name}`).toBeGreaterThanOrEqual(0);
    return result.rows.map((row) => row[index]);
}

describe("synthesizeResult", () => {
    it("names columns as Power BI does and takes their types from metadata", () => {
        const result = run({
            items: [col("Date", "Year"), col("Product", "Category"), col("Date", "Date"), measure("Total Sales"), measure("Margin %"), measure("Order Count"), measure("Basket Size")],
            measures: [{ table: "Sales", name: "Basket Size", expression: "DIVIDE ( [Total Sales], [Order Count] )", kind: "new" }],
        });
        expect(result.columns).toEqual([
            { name: "Date[Year]", dataType: "int64" },
            { name: "Product[Category]", dataType: "string" },
            { name: "Date[Date]", dataType: "dateTime" },
            { name: "[Total Sales]", dataType: "decimal" },
            { name: "[Margin %]", dataType: "double" },
            { name: "[Order Count]", dataType: "int64" },
            { name: "[Basket Size]", dataType: "double" },
        ]);
        expect(result.rows.every((row) => row.length === 7)).toBe(true);
    });

    it("puts group-by columns before measures, as SUMMARIZECOLUMNS does", () => {
        const result = run({ items: [measure("Total Sales"), col("Product", "Category")] });
        expect(result.columns.map((c) => c.name)).toEqual(["Product[Category]", "[Total Sales]"]);
    });

    it("cross-joins columns of different tables", () => {
        const result = run({ items: [col("Date", "Year"), col("Product", "Category"), measure("Total Sales")] });
        expect(result.rows).toHaveLength(3 * 5);
        expect(result.rows.slice(0, 6).map((row) => row.slice(0, 2))).toEqual([
            [2024, "Electronics"],
            [2024, "Furniture"],
            [2024, "Clothing"],
            [2024, "Grocery"],
            [2024, "Toys"],
            [2025, "Electronics"],
        ]);
    });

    it("keeps only the combinations that exist within one table", () => {
        const result = run({ items: [col("Product", "Category"), col("Date", "Year"), col("Product", "Brand")] });
        const pairs = new Set(result.rows.map((row) => `${String(row[0])}/${String(row[2])}`));
        expect([...pairs]).toEqual(["Electronics/Contoso", "Electronics/Litware", "Furniture/Fabrikam", "Clothing/Northwind", "Grocery/Contoso", "Toys/Litware"]);
        expect(result.rows).toHaveLength(6 * 3);
    });

    it("restricts rows with a filter on an output column", () => {
        const result = run({
            items: [col("Date", "Year"), col("Product", "Category"), measure("Total Sales")],
            filters: [filter("Date", "Year", "in", 2025, 2026)],
        });
        expect(new Set(valuesOf(result, "Date[Year]"))).toEqual(new Set([2025, 2026]));
        expect(result.rows).toHaveLength(2 * 5);
    });

    it("restricts rows with a filter on a column that is not in the output", () => {
        const result = run({ items: [col("Product", "Category"), measure("Total Sales")], filters: [filter("Product", "Brand", "is", "Contoso")] });
        expect(result.columns.map((c) => c.name)).toEqual(["Product[Category]", "[Total Sales]"]);
        expect(valuesOf(result, "Product[Category]")).toEqual(["Electronics", "Grocery"]);
    });

    it("applies every filter on a table together", () => {
        const result = run({
            items: [col("Product", "Product")],
            filters: [filter("Product", "Category", "in", "Electronics", "Furniture"), filter("Product", "Unit Cost", "lt", 200)],
        });
        expect(valuesOf(result, "Product[Product]")).toEqual(["Headphones", "Desk"]);
    });

    it("leaves the rows alone when the filter is on a table with no output column", () => {
        const items = [col("Date", "Year"), measure("Total Sales")];
        expect(run({ items, filters: [filter("Product", "Category", "is", "Toys")] })).toEqual(run({ items }));
    });

    it.each<[string, BuilderFilter, string[]]>([
        ["in", filter("Product", "Category", "in", "Toys", "Grocery"), ["Coffee", "Building Blocks"]],
        ["notIn", filter("Product", "Category", "notIn", "Electronics", "Furniture", "Clothing"), ["Coffee", "Building Blocks"]],
        ["is, ignoring case as DAX does", filter("Product", "Brand", "is", "fabrikam"), ["Sofa", "Desk"]],
        ["contains", filter("Product", "Product", "contains", "CK"), ["Jacket", "Building Blocks"]],
        ["startsWith", filter("Product", "Product", "startsWith", "s"), ["Sofa"]],
        ["gt", filter("Product", "Unit Cost", "gt", 380), ["Laptop 14"]],
        ["lte", filter("Product", "Unit Cost", "lte", 17), ["Coffee", "Building Blocks"]],
        ["between, inclusive", filter("Product", "Unit Cost", "between", 29, 45), ["Headphones", "Jacket", "Trainers"]],
        ["is with a number typed as text", filter("Product", "ProductKey", "is", "3"), ["Sofa"]],
    ])("filters with %s", (_name, productFilter, expected) => {
        expect(valuesOf(run({ items: [col("Product", "Product")], filters: [productFilter] }), "Product[Product]")).toEqual(expected);
    });

    it.each<[string, BuilderFilter, string[]]>([
        ["between", filter("Date", "Date", "between", "2025-04-01", "2025-10-01"), ["2025-04-01", "2025-07-01", "2025-10-01"]],
        ["gt", filter("Date", "Date", "gt", "2026-07-01"), ["2026-10-01"]],
    ])("compares dates as ISO strings with %s", (_name, dateFilter, expected) => {
        expect(valuesOf(run({ items: [col("Date", "Date")], filters: [dateFilter] }), "Date[Date]")).toEqual(expected);
    });

    it("treats a missing value as blank", () => {
        const withBlank = { ...fixture, rows: { ...fixture.rows, Store: [...fixture.rows.Store, { StoreKey: 5, Store: "Pop-up", Region: null, Format: "Stall" }] } };
        const stores = (storeFilter: BuilderFilter) =>
            synthesizeResult({ items: [col("Store", "Store")], filters: [storeFilter], measures: [], sort: [] }, withBlank, metadata).rows.map((row) => row[0]);
        expect(stores(filter("Store", "Region", "isBlank"))).toEqual(["Pop-up"]);
        expect(stores(filter("Store", "Region", "isNotBlank"))).toEqual(["Leeds", "Manchester", "Bristol", "Online"]);
        expect(stores(filter("Store", "Region", "isNot", "North"))).toEqual(["Bristol", "Online", "Pop-up"]);
        expect(stores(filter("Store", "Region", "lt", "Z"))).toEqual(["Leeds", "Manchester", "Bristol", "Online"]);
    });

    it("does not restrict on a filter that has no value yet", () => {
        const items = [col("Product", "Product")];
        for (const incomplete of [filter("Product", "Brand", "in"), filter("Product", "Brand", "is"), filter("Product", "Unit Cost", "between", 10)]) {
            expect(run({ items, filters: [incomplete] }).rows).toHaveLength(8);
        }
    });

    it("gives different measures and different groups different numbers", () => {
        const result = run({ items: [col("Product", "Category"), measure("Total Sales"), measure("Total Cost")] });
        expect(new Set(valuesOf(result, "[Total Sales]")).size).toBe(5);
        expect(valuesOf(result, "[Total Sales]")).not.toEqual(valuesOf(result, "[Total Cost]"));
    });

    it("keeps a group's numbers when the query's columns are reordered or filtered", () => {
        const a = run({ items: [col("Date", "Year"), col("Product", "Category"), measure("Total Sales")] });
        const b = run({ items: [col("Product", "Category"), col("Date", "Year"), measure("Total Sales")], filters: [filter("Date", "Year", "is", 2026)] });
        const total = (result: QueryResult, year: number, category: string) =>
            result.rows.find((row) => row.includes(year) && row.includes(category))![2];
        expect(total(b, 2026, "Toys")).toBe(total(a, 2026, "Toys"));
        expect(total(b, 2026, "Grocery")).toBe(total(a, 2026, "Grocery"));
    });

    it("sorts by a column and then by a measure within it", () => {
        const result = run({
            items: [col("Date", "Year"), col("Product", "Category"), measure("Total Sales")],
            sort: [
                { item: col("Date", "Year"), direction: "desc" },
                { item: measure("Total Sales"), direction: "desc" },
            ],
        });
        const years = valuesOf(result, "Date[Year]") as number[];
        const totals = valuesOf(result, "[Total Sales]") as number[];
        expect(years).toEqual([...Array<number>(5).fill(2026), ...Array<number>(5).fill(2025), ...Array<number>(5).fill(2024)]);
        for (let i = 1; i < totals.length; i++) {
            if (years[i] === years[i - 1]) expect(totals[i]).toBeLessThanOrEqual(totals[i - 1]);
        }
    });

    it("sorts text ascending and descending", () => {
        const items = [col("Product", "Category")];
        expect(valuesOf(run({ items, sort: [{ item: items[0], direction: "asc" }] }), "Product[Category]")).toEqual(["Clothing", "Electronics", "Furniture", "Grocery", "Toys"]);
        expect(valuesOf(run({ items, sort: [{ item: items[0], direction: "desc" }] }), "Product[Category]")).toEqual(["Toys", "Grocery", "Furniture", "Electronics", "Clothing"]);
    });

    it("ignores a sort on something that is not in the output", () => {
        const items = [col("Product", "Category")];
        expect(run({ items, sort: [{ item: col("Product", "Brand"), direction: "desc" }] })).toEqual(run({ items }));
    });

    it("returns one row when there are only measures", () => {
        const result = run({ items: [measure("Total Sales"), measure("Margin %")], filters: [filter("Date", "Year", "is", 2026)] });
        expect(result.columns.map((c) => c.name)).toEqual(["[Total Sales]", "[Margin %]"]);
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].every((value) => typeof value === "number")).toBe(true);
    });

    it("scales measures by format string and data type", () => {
        const result = run({
            items: [col("Date", "Date"), col("Product", "Product"), measure("Margin %"), measure("Sales YoY %"), measure("Order Count"), measure("Total Sales"), measure("Ad hoc")],
            measures: [{ table: "Sales", name: "Ad hoc", expression: "1", kind: "new" }],
        });
        expect(result.rows).toHaveLength(12 * 8);
        for (const name of ["[Margin %]", "[Sales YoY %]"]) {
            const percents = valuesOf(result, name) as number[];
            expect(percents.every((v) => v >= 0 && v <= 1)).toBe(true);
            // Spread across the range, not bunched at one end.
            expect(Math.min(...percents)).toBeLessThan(0.2);
            expect(Math.max(...percents)).toBeGreaterThan(0.8);
        }
        const counts = valuesOf(result, "[Order Count]") as number[];
        expect(counts.every((v) => Number.isInteger(v) && v > 0)).toBe(true);
        for (const name of ["[Total Sales]", "[Ad hoc]"]) {
            expect((valuesOf(result, name) as number[]).every((v) => v >= 1_000 && v <= 5_000_000)).toBe(true);
        }
    });
});
