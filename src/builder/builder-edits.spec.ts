import { describe, expect, it } from "vitest";
import {
    canMove,
    moveItem,
    parseList,
    parseValue,
    removeItem,
    removeMeasure,
    searchTables,
    unsortedItems,
    upsertMeasure,
    withOperator,
} from "./builder-edits";
import { golden, metadata } from "./spec-fixtures";
import { EMPTY_BUILDER, type BuilderState, type OutputItem } from "./types";

const year: OutputItem = { kind: "column", table: "Date", name: "Year" };
const category: OutputItem = { kind: "column", table: "Product", name: "Category" };
const sales: OutputItem = { kind: "measure", name: "Total Sales" };
const margin: OutputItem = { kind: "measure", name: "Margin %" };

describe("reordering output items", () => {
    const items = [year, category, sales, margin];

    it("moves a column among the columns and a measure among the measures", () => {
        expect(moveItem(items, 1, 0)).toEqual([category, year, sales, margin]);
        expect(moveItem(items, 2, 3)).toEqual([year, category, margin, sales]);
    });

    it("does not move a column past a measure", () => {
        expect(canMove(items, 1, 2)).toBe(false);
        expect(moveItem(items, 1, 2)).toBe(items);
        expect(canMove(items, 0, -1)).toBe(false);
        expect(canMove(items, 3, 4)).toBe(false);
    });
});

describe("removing an output item", () => {
    it("removes its sort and leaves the rest", () => {
        const next = removeItem(golden.state, year);
        expect(next.items).toEqual([category, sales, margin]);
        expect(next.sort).toEqual([{ item: sales, direction: "desc" }]);
        expect(unsortedItems(next)).toEqual([category, margin]);
    });
});

describe("query measures", () => {
    it("adds a new measure, to the output only when asked", () => {
        const measure = { table: "Sales", name: "Units", expression: "SUM ( Sales[Quantity] )", kind: "new" } as const;
        expect(upsertMeasure(EMPTY_BUILDER, measure, false)).toEqual({ ...EMPTY_BUILDER, measures: [measure] });
        const added = upsertMeasure(EMPTY_BUILDER, measure, true);
        expect(added.items).toEqual([{ kind: "measure", name: "Units" }]);
        // Asking again does not list it twice.
        expect(upsertMeasure(added, measure, true).items).toHaveLength(1);
    });

    it("replaces an existing definition in place", () => {
        const next = upsertMeasure(golden.state, { table: "Sales", name: "Margin %", expression: "1", kind: "override" }, false);
        expect(next.measures.map((m) => m.name)).toEqual(["Margin %", "Margin"]);
        expect(next.measures[0].expression).toBe("1");
        expect(next.items).toBe(golden.state.items);
    });

    it("removing an override leaves the model measure in the output", () => {
        const next = removeMeasure(golden.state, "Margin %", metadata);
        expect(next.measures.map((m) => m.name)).toEqual(["Margin"]);
        expect(next.items).toEqual(golden.state.items);
    });

    it("removing a query-only measure takes it out of the output and the sort", () => {
        const units: OutputItem = { kind: "measure", name: "Units" };
        const state: BuilderState = {
            items: [year, units],
            filters: [],
            measures: [{ table: "Sales", name: "Units", expression: "SUM ( Sales[Quantity] )", kind: "new" }],
            sort: [{ item: units, direction: "desc" }],
        };
        expect(removeMeasure(state, "Units", metadata)).toEqual({ items: [year], filters: [], measures: [], sort: [] });
    });
});

describe("filter values", () => {
    it("keeps as many values as the new operator takes", () => {
        const filter = { table: "Date", column: "Year", operator: "in", values: [2024, 2025, 2026] } as const;
        expect(withOperator(filter, "notIn").values).toEqual([2024, 2025, 2026]);
        expect(withOperator(filter, "between").values).toEqual([2024, 2025]);
        expect(withOperator(filter, "gt").values).toEqual([2024]);
        expect(withOperator(filter, "isBlank").values).toEqual([]);
    });

    it("stores numbers as numbers, dates as ISO strings and booleans as booleans", () => {
        expect(parseValue(" 2026 ", "int64")).toBe(2026);
        expect(parseValue("-1.5", "decimal")).toBe(-1.5);
        expect(parseValue("abc", "double")).toBeNull();
        expect(parseValue("2026-02-28", "dateTime")).toBe("2026-02-28");
        expect(parseValue("2026-02-31", "dateTime")).toBeNull();
        expect(parseValue("28/02/2026", "dateTime")).toBeNull();
        expect(parseValue("TRUE", "boolean")).toBe(true);
        expect(parseValue("false", "boolean")).toBe(false);
        expect(parseValue("2026", "string")).toBe("2026");
        expect(parseValue("", "string")).toBeNull();
        expect(parseValue(" ", "int64")).toBeNull();
    });

    it("reads a list one value per line, skipping blank lines and reporting what is not a value", () => {
        expect(parseList("Contoso\n\n  Litware  \r\nNorthwind\n", "string")).toEqual({ values: ["Contoso", "Litware", "Northwind"], rejected: [] });
        expect(parseList("2025\nlast year\n2026", "int64")).toEqual({ values: [2025, 2026], rejected: ["last year"] });
    });
});

describe("searching fields", () => {
    const names = (text: string) => searchTables(metadata.tables, text).map((t) => `${t.name}: ${[...t.measures, ...t.columns].map((f) => f.name).join(", ")}`);

    it("keeps only matching fields, ignoring case, and every table for an empty search", () => {
        expect(names("BRAND")).toEqual(["Product: Brand"]);
        expect(names("margin")).toEqual(["Sales: Margin, Margin %"]);
        expect(names("zzz")).toEqual([]);
        expect(searchTables(metadata.tables, "  ")).toBe(metadata.tables);
    });

    it("keeps every field of a table whose own name matches", () => {
        const store = searchTables(metadata.tables, "store").find((t) => t.name === "Store");
        expect(store?.columns.map((c) => c.name)).toEqual(["StoreKey", "Store", "Region", "Format"]);
        // Sales matches through its StoreKey column only.
        expect(names("store")).toContain("Sales: StoreKey");
    });
});
