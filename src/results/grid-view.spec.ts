import { describe, expect, it } from "vitest";
import type { QueryResult } from "@/model/types";
import { formatValue } from "./format";
import { applyGridView } from "./grid-view";
import { EMPTY_GRID_VIEW } from "./types";

const result: QueryResult = {
    columns: [
        { name: "Product[Category]", dataType: "string" },
        { name: "[Total Sales]", dataType: "decimal" },
        { name: "[Margin %]", dataType: "double" },
    ],
    rows: [
        ["Toys", 300, 0.351],
        ["electronics", 4800, 0.312],
        [null, 1200, null],
        ["Clothing", null, 0.425],
        ["Furniture", 1200, 0.278],
    ],
};

const formatters = [
    (v: unknown) => formatValue(v, "string"),
    (v: unknown) => formatValue(v, "decimal", "#,0"),
    (v: unknown) => formatValue(v, "double", "0.0%"),
];

const categories = (rows: readonly (readonly unknown[])[]) => rows.map((row) => row[0]);

describe("applyGridView", () => {
    it("returns every row in the original order when there is no sort or filter", () => {
        const view = applyGridView(result, EMPTY_GRID_VIEW, formatters);
        expect(view.rows).toEqual(result.rows);
        expect(view.totalRows).toBe(5);
    });

    it("sorts numbers numerically, with blanks last in both directions", () => {
        const asc = applyGridView(result, { sort: { column: "[Total Sales]", direction: "asc" }, filters: [] }, formatters);
        expect(asc.rows.map((row) => row[1])).toEqual([300, 1200, 1200, 4800, null]);
        const desc = applyGridView(result, { sort: { column: "[Total Sales]", direction: "desc" }, filters: [] }, formatters);
        expect(desc.rows.map((row) => row[1])).toEqual([4800, 1200, 1200, 300, null]);
    });

    it("keeps rows with equal values in their original order, in both directions", () => {
        const asc = applyGridView(result, { sort: { column: "[Total Sales]", direction: "asc" }, filters: [] }, formatters);
        const desc = applyGridView(result, { sort: { column: "[Total Sales]", direction: "desc" }, filters: [] }, formatters);
        const tied = (rows: readonly (readonly unknown[])[]) => categories(rows.filter((row) => row[1] === 1200));
        expect(tied(asc.rows)).toEqual([null, "Furniture"]);
        expect(tied(desc.rows)).toEqual([null, "Furniture"]);
    });

    it("sorts strings ignoring case, with blanks last in both directions", () => {
        const asc = applyGridView(result, { sort: { column: "Product[Category]", direction: "asc" }, filters: [] }, formatters);
        expect(categories(asc.rows)).toEqual(["Clothing", "electronics", "Furniture", "Toys", null]);
        const desc = applyGridView(result, { sort: { column: "Product[Category]", direction: "desc" }, filters: [] }, formatters);
        expect(categories(desc.rows)).toEqual(["Toys", "Furniture", "electronics", "Clothing", null]);
    });

    it("does not reorder the result it was given", () => {
        const before = result.rows.map((row) => [...row]);
        applyGridView(result, { sort: { column: "[Total Sales]", direction: "desc" }, filters: [] }, formatters);
        expect(result.rows).toEqual(before);
    });

    it("hides rows whose displayed value is excluded", () => {
        const view = applyGridView(result, { sort: null, filters: [{ column: "[Total Sales]", excluded: ["1,200"] }] }, formatters);
        expect(categories(view.rows)).toEqual(["Toys", "electronics", "Clothing"]);
    });

    it("filters blanks by their empty displayed text", () => {
        const view = applyGridView(result, { sort: null, filters: [{ column: "[Margin %]", excluded: ["", "35.1%"] }] }, formatters);
        expect(categories(view.rows)).toEqual(["electronics", "Clothing", "Furniture"]);
    });

    it("applies several filters and a sort together", () => {
        const view = applyGridView(
            result,
            {
                sort: { column: "[Margin %]", direction: "desc" },
                filters: [
                    { column: "Product[Category]", excluded: ["Toys"] },
                    { column: "[Total Sales]", excluded: ["4,800"] },
                ],
            },
            formatters,
        );
        expect(categories(view.rows)).toEqual(["Clothing", "Furniture", null]);
    });

    it("reports the rows returned by the query, not the rows left after filtering", () => {
        const view = applyGridView(result, { sort: null, filters: [{ column: "Product[Category]", excluded: ["Toys", "Clothing"] }] }, formatters);
        expect(view.rows).toHaveLength(3);
        expect(view.totalRows).toBe(5);
    });

    it("ignores a sort or filter on a column that is not in the result", () => {
        const view = applyGridView(result, { sort: { column: "[Gone]", direction: "desc" }, filters: [{ column: "Store[Region]", excluded: ["Toys"] }] }, formatters);
        expect(view.rows).toEqual(result.rows);
    });
});
