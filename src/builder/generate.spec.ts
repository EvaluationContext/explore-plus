import { describe, expect, it } from "vitest";
import { formatMeasure, generateDax } from "./generate";
import { golden, metadata, shapes } from "./spec-fixtures";
import { EMPTY_BUILDER, type BuilderState } from "./types";

describe("generateDax", () => {
    it("generates nothing for an empty builder", () => {
        expect(generateDax(EMPTY_BUILDER, metadata)).toBe("");
        expect(generateDax({ ...golden.state, items: [], measures: [] }, metadata)).toBe("");
    });

    it("with nothing in the output, writes only the query measures, leaving out the filters and the sort", () => {
        expect(generateDax({ ...golden.state, items: [] }, metadata)).toBe(shapes.at(-1)!.dax);
    });

    it.each(shapes)("generates the query for $name", ({ state, dax }) => {
        expect(generateDax(state, metadata)).toBe(dax);
    });

    it("writes the group-by columns, then the filters, then the measures, whatever order the items are in", () => {
        const state: BuilderState = {
            ...golden.state,
            items: [golden.state.items[2], golden.state.items[0], golden.state.items[3], golden.state.items[1]],
        };
        expect(generateDax(state, metadata)).toBe(golden.dax);
    });

    it("leaves out a sort on something that is not in the output", () => {
        const state: BuilderState = {
            items: [{ kind: "column", table: "Date", name: "Year" }],
            filters: [],
            measures: [],
            sort: [
                { item: { kind: "measure", name: "Total Sales" }, direction: "desc" },
                { item: { kind: "column", table: "Product", name: "Brand" }, direction: "asc" },
            ],
        };
        expect(generateDax(state, metadata)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Year]\n)");
    });

    it("with a row limit, has the model keep the first rows in the query's own order", () => {
        expect(generateDax(golden.state, metadata, 1000)).toBe(
            [
                "DEFINE",
                "    MEASURE 'Sales'[Margin %] =",
                "        DIVIDE ( [Margin], [Total Sales], 0 )",
                "    MEASURE 'Sales'[Margin] =",
                "        [Total Sales] - [Total Cost]",
                "",
                "EVALUATE",
                "TOPN (",
                "    1000,",
                "    SUMMARIZECOLUMNS (",
                "        'Date'[Year],",
                "        'Product'[Category],",
                "        TREATAS ( { 2025, 2026 }, 'Date'[Year] ),",
                '        "Total Sales", [Total Sales],',
                '        "Margin %", [Margin %]',
                "    ),",
                "    'Date'[Year], DESC,",
                "    [Total Sales], DESC",
                ")",
                "ORDER BY 'Date'[Year] DESC, [Total Sales] DESC",
            ].join("\n"),
        );
    });
});

describe("formatMeasure", () => {
    it("indents every line of a multi-line expression and trims the space around it", () => {
        const expression = "\r\nVAR total = [Total Sales]\r\nRETURN\r\n    total * 2\r\n";
        expect(formatMeasure({ table: "Sales", name: "Double", expression, kind: "new" })).toBe(
            "    MEASURE 'Sales'[Double] =\n        VAR total = [Total Sales]\n        RETURN\n            total * 2",
        );
    });

    it("does not indent a line break that is inside a string", () => {
        const expression = 'IF (\n    [Margin] < 0,\n    "Loss\nmaking"\n)';
        expect(formatMeasure({ table: "Sales", name: "Label", expression, kind: "new" })).toBe(
            "    MEASURE 'Sales'[Label] =\n" + '        IF (\n            [Margin] < 0,\n            "Loss\nmaking"\n        )',
        );
    });
});
