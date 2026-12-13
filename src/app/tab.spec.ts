import { describe, expect, it } from "vitest";
import type { BuilderState } from "@/builder/types";
import { fixtures } from "@/model/fixture";
import type { ModelMetadata } from "@/model/types";
import { contentAfterBuilderUpdate, contentAfterDaxEdit, createTab, EMPTY_CONTENT, hasQueryToRun, isDirty, nextQueryName, normalizeItems } from "./tab";

const metadata: ModelMetadata = { tables: fixtures.retailSales.tables, relationships: fixtures.retailSales.relationships, definitionsReadable: true };

const builder: BuilderState = {
    items: [
        { kind: "measure", name: "Total Sales" },
        { kind: "column", table: "Product", name: "Category" },
    ],
    filters: [],
    measures: [],
    sort: [],
};

describe("tab content", () => {
    it("keeps columns ahead of measures, preserving order within each", () => {
        expect(normalizeItems([
            { kind: "measure", name: "B" },
            { kind: "column", table: "T", name: "y" },
            { kind: "measure", name: "A" },
            { kind: "column", table: "T", name: "x" },
        ])).toEqual([
            { kind: "column", table: "T", name: "y" },
            { kind: "column", table: "T", name: "x" },
            { kind: "measure", name: "B" },
            { kind: "measure", name: "A" },
        ]);
    });

    it("regenerates the DAX and attaches when the builder changes", () => {
        const content = contentAfterBuilderUpdate(EMPTY_CONTENT, builder, metadata);
        expect(content.attached).toBe(true);
        expect(content.builder!.items[0]).toEqual({ kind: "column", table: "Product", name: "Category" });
        expect(content.dax).toContain("SUMMARIZECOLUMNS");
        expect(content.dax).toContain(`"Total Sales", [Total Sales]`);
    });

    it("detaches on a hand edit the builder cannot represent, keeping the builder's last state", () => {
        const attached = contentAfterBuilderUpdate(EMPTY_CONTENT, builder, metadata);
        const edited = contentAfterDaxEdit(attached, "EVALUATE TOPN ( 10, Sales )", metadata);
        expect(edited.attached).toBe(false);
        expect(edited.builder).toEqual(attached.builder);
    });

    it("re-attaches and updates the builder when the edited text is still in the builder's form", () => {
        const attached = contentAfterBuilderUpdate(EMPTY_CONTENT, builder, metadata);
        const withBrand = attached.dax.replace("'Product'[Category],", "'Product'[Category],\n    'Product'[Brand],");
        const edited = contentAfterDaxEdit({ ...attached, attached: false }, withBrand, metadata);
        expect(edited.attached).toBe(true);
        expect(edited.builder!.items).toContainEqual({ kind: "column", table: "Product", name: "Brand" });
    });

    it("treats any text as hand-written while metadata is unavailable", () => {
        const attached = contentAfterBuilderUpdate(EMPTY_CONTENT, builder, metadata);
        expect(contentAfterDaxEdit(attached, attached.dax + " ", null).attached).toBe(false);
    });

    it("stays attached when an empty query is left empty", () => {
        expect(contentAfterDaxEdit(EMPTY_CONTENT, "  ", metadata).attached).toBe(true);
    });

    it("with nothing in the output, writes the query measures, and an edit to their text keeps the waiting filters", () => {
        const waiting: BuilderState = {
            items: [],
            filters: [{ table: "Product", column: "Category", operator: "in", values: ["Bikes"] }],
            measures: [{ table: "Sales", name: "Total Sales", expression: "SUM ( Sales[Quantity] )", kind: "override" }],
            sort: [],
        };
        const attached = contentAfterBuilderUpdate(EMPTY_CONTENT, waiting, metadata);
        expect(attached.dax).toBe("DEFINE\n    MEASURE 'Sales'[Total Sales] =\n        SUM ( Sales[Quantity] )");

        const edited = contentAfterDaxEdit(attached, attached.dax.replace("Quantity", "UnitPrice"), metadata);
        expect(edited.attached).toBe(true);
        expect(edited.builder).toEqual({ ...waiting, measures: [{ ...waiting.measures[0], expression: "SUM ( Sales[UnitPrice] )" }] });
        // Only the definitions, so there is nothing to run until the output has something in it
        expect(hasQueryToRun(edited)).toBe(false);
        expect(hasQueryToRun(contentAfterBuilderUpdate(EMPTY_CONTENT, { ...waiting, items: builder.items }, metadata))).toBe(true);
        expect(hasQueryToRun({ ...edited, attached: false })).toBe(true);
    });
});

describe("tabs", () => {
    it("names new queries past the highest number in use", () => {
        expect(nextQueryName([])).toBe("Query 1");
        expect(nextQueryName([createTab("Query 1"), createTab("Margin by category"), createTab("Query 4")])).toBe("Query 5");
    });

    it("marks an unsaved query dirty once it has DAX, and a saved one when it differs from what was saved", () => {
        const empty = createTab("Query 1");
        expect(isDirty(empty)).toBe(false);
        expect(isDirty({ ...empty, content: { ...EMPTY_CONTENT, dax: "EVALUATE Sales" } })).toBe(true);

        const saved = createTab("Saved", { savedQueryId: "q1", content: EMPTY_CONTENT, savedContent: EMPTY_CONTENT });
        expect(isDirty(saved)).toBe(false);
        expect(isDirty({ ...saved, content: { ...EMPTY_CONTENT, rowLimit: 5 } })).toBe(true);
        expect(isDirty({ ...saved, readOnly: true, content: { ...EMPTY_CONTENT, rowLimit: 5 } })).toBe(false);
    });
});
