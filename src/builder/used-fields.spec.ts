import { describe, expect, it } from "vitest";
import type { QueryContent } from "@/queries/types";
import { golden, metadata } from "./spec-fixtures";
import { EMPTY_BUILDER, type BuilderState } from "./types";
import { usedFields } from "./used-fields";

function attached(builder: BuilderState | null): QueryContent {
    return { dax: "", builder, attached: true, rowLimit: 1000, visual: null };
}

function detached(dax: string, builder: BuilderState | null = null): QueryContent {
    return { dax, builder, attached: false, rowLimit: 1000, visual: null };
}

const sorted = (set: ReadonlySet<string>) => [...set].sort();

describe("usedFields for an attached query", () => {
    it("is empty for an empty builder and for no builder at all", () => {
        for (const content of [attached(EMPTY_BUILDER), attached(null)]) {
            const used = usedFields(content, metadata);
            expect(used.tables.size + used.columns.size + used.measures.size).toBe(0);
        }
    });

    it("reads output items, filters and the measures that query measures refer to", () => {
        const used = usedFields(attached(golden.state), metadata);
        expect(sorted(used.columns)).toEqual(["Date[Year]", "Product[Category]"]);
        // Margin and Total Cost are not in the output: the query's definitions refer to them.
        expect(sorted(used.measures)).toEqual(["Margin", "Margin %", "Total Cost", "Total Sales"]);
        expect(sorted(used.tables)).toEqual(["Date", "Product", "Sales"]);
    });

    it("counts a filter column that is not in the output", () => {
        const used = usedFields(
            attached({ ...EMPTY_BUILDER, items: [{ kind: "measure", name: "Order Count" }], filters: [{ table: "Store", column: "Region", operator: "is", values: ["North"] }] }),
            metadata,
        );
        expect(sorted(used.columns)).toEqual(["Store[Region]"]);
        expect(sorted(used.tables)).toEqual(["Sales", "Store"]);
    });

    it("places a query-only measure on the table its definition names", () => {
        const used = usedFields(
            attached({ ...EMPTY_BUILDER, items: [{ kind: "measure", name: "Units" }], measures: [{ table: "Product", name: "Units", expression: "SUM ( Sales[Quantity] )", kind: "new" }] }),
            metadata,
        );
        expect(sorted(used.measures)).toEqual(["Units"]);
        expect(sorted(used.tables)).toEqual(["Product"]);
    });

    it("does not read the DAX text, and works without metadata", () => {
        const content: QueryContent = { ...attached({ ...EMPTY_BUILDER, items: [{ kind: "measure", name: "Margin" }, { kind: "column", table: "Date", name: "Year" }] }), dax: "EVALUATE Store" };
        const used = usedFields(content, null);
        expect(sorted(used.columns)).toEqual(["Date[Year]"]);
        expect(sorted(used.measures)).toEqual(["Margin"]);
        // Without metadata the measure's table is not known.
        expect(sorted(used.tables)).toEqual(["Date"]);
    });
});

describe("usedFields for a detached query", () => {
    it("finds qualified columns and unqualified measures in the text", () => {
        const used = usedFields(detached("EVALUATE FILTER ( SUMMARIZECOLUMNS ( 'Product'[Brand], Date[Year], \"Sales\", [Total Sales] ), [Margin %] > 0.2 )"), metadata);
        expect(sorted(used.columns)).toEqual(["Date[Year]", "Product[Brand]"]);
        expect(sorted(used.measures)).toEqual(["Margin %", "Total Sales"]);
        expect(sorted(used.tables)).toEqual(["Date", "Product", "Sales"]);
    });

    it("ignores the builder's last state", () => {
        const used = usedFields(detached("EVALUATE VALUES ( Store[Region] )", golden.state), metadata);
        expect(sorted(used.columns)).toEqual(["Store[Region]"]);
        expect(used.measures.size).toBe(0);
    });

    it("ignores names the model does not have, and names inside strings and comments", () => {
        const dax = `EVALUATE // 'Product'[Brand] and [Margin]
            ROW ( "x", "[Total Sales]", "y", Sales[Nope], "z", [Not A Measure], "h", Sales[UnitPrice2] ) /* Date[Year] */`;
        const used = usedFields(detached(dax), metadata);
        expect(used.tables.size + used.columns.size + used.measures.size).toBe(0);
    });

    it("takes a bracketed name after a table as a column, never as a measure", () => {
        // Product[Product] is a column; a measure name qualified by a table that has no such column is left alone.
        const used = usedFields(detached("EVALUATE ROW ( \"a\", MAX ( Product[Product] ), \"b\", Product[Margin] )"), metadata);
        expect(sorted(used.columns)).toEqual(["Product[Product]"]);
        expect(used.measures.size).toBe(0);
    });

    it("reads a measure after RETURN, NOT, IN and BY as unqualified", () => {
        const used = usedFields(detached("DEFINE VAR x = 1 EVALUATE ROW ( \"a\", VAR y = 2 RETURN [Margin] ) ORDER BY [Total Cost]"), metadata);
        expect(sorted(used.measures)).toEqual(["Margin", "Total Cost"]);
    });

    it("matches names without regard to case and reports them as the model spells them", () => {
        const used = usedFields(detached("evaluate summarizecolumns ( 'product'[CATEGORY], \"s\", [total sales] )"), metadata);
        expect(sorted(used.columns)).toEqual(["Product[Category]"]);
        expect(sorted(used.measures)).toEqual(["Total Sales"]);
    });

    it("handles names that need quoting and escaping", () => {
        const used = usedFields(detached("EVALUATE SUMMARIZECOLUMNS ( 'Cost Centre'[Budget [GBP]]], 'Buyer''s Notes'[Note] )"), metadata);
        expect(sorted(used.columns)).toEqual(["Buyer's Notes[Note]", "Cost Centre[Budget [GBP]]"]);
    });

    it("is empty without metadata", () => {
        const used = usedFields(detached("EVALUATE VALUES ( Store[Region] )"), null);
        expect(used.tables.size + used.columns.size + used.measures.size).toBe(0);
    });
});
