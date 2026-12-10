import { describe, expect, it } from "vitest";
import { readBuilderState } from "./read-state";
import { EMPTY_BUILDER, type BuilderState } from "./types";

const state: BuilderState = {
    items: [
        { kind: "column", table: "Date", name: "Year" },
        { kind: "measure", name: "Total Sales" },
    ],
    filters: [
        { table: "Product", column: "Category", operator: "in", values: ["Toys", "Games"] },
        { table: "Sales", column: "Quantity", operator: "between", values: [1, 10] },
        { table: "Product", column: "Is Active", operator: "is", values: [true] },
        { table: "Product", column: "Brand", operator: "isBlank", values: [] },
    ],
    measures: [{ table: "Sales", name: "Margin", expression: "[Total Sales] - [Total Cost]", kind: "new" }],
    sort: [{ item: { kind: "measure", name: "Total Sales" }, direction: "desc" }],
};

function withChange(change: (copy: Record<string, unknown[]>) => void): unknown {
    const copy = JSON.parse(JSON.stringify(state)) as Record<string, unknown[]>;
    change(copy);
    return copy;
}

describe("readBuilderState", () => {
    it("reads state the builder wrote, unchanged", () => {
        expect(readBuilderState(JSON.parse(JSON.stringify(state)))).toEqual(state);
        expect(readBuilderState({ items: [], filters: [], measures: [], sort: [] })).toEqual(EMPTY_BUILDER);
    });

    it("drops keys it does not know", () => {
        const read = readBuilderState(withChange((copy) => {
            copy.extra = [1];
            (copy.items[0] as Record<string, unknown>).onClick = "x";
            (copy.filters[0] as Record<string, unknown>).__proto__ = { polluted: true };
        }));
        expect(read).toEqual(state);
    });

    it.each<[string, unknown]>([
        ["null", null],
        ["a list", []],
        ["a missing list", { items: [], filters: [], measures: [] }],
        ["a list that is not one", { items: {}, filters: [], measures: [], sort: [] }],
        ["an empty entry", withChange((copy) => { copy.items = [null]; })],
        ["an unknown kind of item", withChange((copy) => { copy.items = [{ kind: "table", name: "Sales" }]; })],
        ["a column without its table", withChange((copy) => { copy.items = [{ kind: "column", name: "Year" }]; })],
        ["a name that is not text", withChange((copy) => { copy.items = [{ kind: "measure", name: 5 }]; })],
        ["an unknown operator", withChange((copy) => { (copy.filters[0] as Record<string, unknown>).operator = "matches"; })],
        ["a filter value that is an object", withChange((copy) => { (copy.filters[0] as Record<string, unknown>).values = [{ toString: "x" }]; })],
        ["a filter without values", withChange((copy) => { delete (copy.filters[0] as Record<string, unknown>).values; })],
        ["a measure without an expression", withChange((copy) => { delete (copy.measures[0] as Record<string, unknown>).expression; })],
        ["an unknown kind of measure", withChange((copy) => { (copy.measures[0] as Record<string, unknown>).kind = "model"; })],
        ["an unknown sort direction", withChange((copy) => { (copy.sort[0] as Record<string, unknown>).direction = "up"; })],
        ["a sort on nothing", withChange((copy) => { (copy.sort[0] as Record<string, unknown>).item = null; })],
        ["a name far longer than any model's", withChange((copy) => { copy.items = [{ kind: "measure", name: "x".repeat(1_001) }]; })],
        ["more entries than any query has", withChange((copy) => { copy.items = Array.from({ length: 1_001 }, () => ({ kind: "measure", name: "M" })); })],
    ])("refuses %s", (_, value) => {
        expect(readBuilderState(value)).toBeNull();
    });
});
