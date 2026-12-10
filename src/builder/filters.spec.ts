import { describe, expect, it } from "vitest";
import { formatFilter, formatLiteral, generateDax, operatorsFor } from "./generate";
import { parseBuilderDax } from "./parse";
import { filterCases, metadata, stateWithFilter } from "./spec-fixtures";
import type { BuilderFilter, BuilderState } from "./types";

describe("filters in the generated query", () => {
    it.each(filterCases)("writes $name", ({ filter, dax }) => {
        expect(generateDax(stateWithFilter(filter), metadata)).toBe(`EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    ${dax}\n)`);
    });

    it("writes the filters in the order they were added", () => {
        const state: BuilderState = {
            ...stateWithFilter({ table: "Date", column: "Year", operator: "gte", values: [2025] }),
            filters: [
                { table: "Date", column: "Year", operator: "gte", values: [2025] },
                { table: "Product", column: "Brand", operator: "in", values: ["Contoso"] },
            ],
        };
        expect(generateDax(state, metadata).split("\n").slice(3, 5)).toEqual([
            "    KEEPFILTERS ( FILTER ( ALL ( 'Date'[Year] ), 'Date'[Year] >= 2025 ) ),",
            "    TREATAS ( { \"Contoso\" }, 'Product'[Brand] )",
        ]);
    });

    it("leaves out a filter that does not have its values yet", () => {
        const incomplete: BuilderFilter[] = [
            { table: "Product", column: "Brand", operator: "in", values: [] },
            { table: "Product", column: "Brand", operator: "notIn", values: [] },
            { table: "Product", column: "Brand", operator: "is", values: [] },
            { table: "Date", column: "Year", operator: "between", values: [2025] },
        ];
        for (const filter of incomplete) expect(formatFilter(filter, metadata)).toBeNull();
        expect(generateDax({ ...stateWithFilter(incomplete[0]), filters: incomplete }, metadata)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category]\n)");
    });
});

describe("a Contains filter", () => {
    it("finds wildcard characters as typed, and reads back as the same filter", () => {
        // CONTAINSSTRING treats * and ? as wildcards, so "*" alone would match every row of a real model.
        const state = stateWithFilter({ table: "Product", column: "Brand", operator: "contains", values: ["50% off? *new* ~"] });
        const dax = generateDax(state, metadata);
        expect(dax).toContain(`CONTAINSSTRING ( 'Product'[Brand], "50% off~? ~*new~* ~~" )`);
        expect(parseBuilderDax(dax, metadata)?.filters).toEqual(state.filters);
    });
});

describe("formatLiteral", () => {
    it("writes an ISO date as DATE on a date column only", () => {
        expect(formatLiteral("2026-01-31", "dateTime")).toBe("DATE ( 2026, 1, 31 )");
        expect(formatLiteral("2026-12-05", "dateTime")).toBe("DATE ( 2026, 12, 5 )");
        expect(formatLiteral("2026-01-31", "string")).toBe('"2026-01-31"');
    });
});

describe("operatorsFor", () => {
    it("offers text searches for text only, ranges for numbers and dates only, and neither for a boolean or an unknown type", () => {
        expect(operatorsFor("string")).toEqual(["in", "notIn", "is", "isNot", "contains", "startsWith", "isBlank", "isNotBlank"]);
        for (const dataType of ["int64", "double", "decimal", "dateTime"] as const) {
            expect(operatorsFor(dataType)).toEqual(["in", "notIn", "is", "isNot", "gt", "gte", "lt", "lte", "between", "isBlank", "isNotBlank"]);
        }
        expect(operatorsFor("boolean")).toEqual(["is", "isNot", "isBlank", "isNotBlank"]);
        expect(operatorsFor("unknown")).toEqual(["in", "notIn", "is", "isNot", "isBlank", "isNotBlank"]);
    });
});
