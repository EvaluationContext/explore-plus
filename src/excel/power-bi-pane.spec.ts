import { describe, expect, it } from "vitest";
import { golden, metadata } from "@/builder/spec-fixtures";
import type { BuilderState } from "@/builder/types";
import { paneFields } from "./power-bi-pane";

const simple: BuilderState = {
    items: [
        { kind: "measure", name: "Total Sales" },
        { kind: "column", table: "Product", name: "Category" },
        { kind: "measure", name: "Order Count" },
    ],
    filters: [],
    measures: [],
    sort: [],
};

describe("paneFields", () => {
    it("describes columns and the model's measures, columns first, naming each measure's own table", () => {
        expect(paneFields(simple, metadata)).toEqual([
            { EntityName: "Product", PropertyName: "Category", Aggregate: "None" },
            { EntityName: "Sales", PropertyName: "Total Sales", Aggregate: "None", HideTotal: false },
            { EntityName: "Sales", PropertyName: "Order Count", Aggregate: "None", HideTotal: false },
        ]);
    });

    it("describes nothing when the query holds what the pane would drop", () => {
        const filter = { table: "Date", column: "Year", operator: "in", values: [2026] } as const;
        const sort = { item: simple.items[0], direction: "desc" } as const;
        const queries: (BuilderState | null)[] = [
            null,
            { ...simple, items: [] },
            { ...simple, filters: [filter] },
            { ...simple, sort: [sort] },
            // Query measures, which exist only in the query.
            golden.state,
            // A measure the model does not have.
            { ...simple, items: [{ kind: "measure", name: "Not In The Model" }] },
        ];
        for (const query of queries) expect(paneFields(query, metadata), JSON.stringify(query)).toBeNull();
        expect(paneFields(simple, null)).toBeNull();
    });
});
