import { describe, expect, it } from "vitest";
import { extractMeasureRefs, findMeasureRefs, resolveDependencies, type MeasureLookup } from "./references";

const NAMES = new Set(["Total Sales", "Total Cost", "Margin", "Quantity", "Year", "Net [GBP]"]);

function lookupIn(expressions: Record<string, string>): MeasureLookup {
    return (name) => (name in expressions ? { table: "Sales", expression: expressions[name] } : undefined);
}

describe("extractMeasureRefs", () => {
    it("lists each referenced measure once, in order of first appearance", () => {
        expect(extractMeasureRefs("DIVIDE ( [Margin] - [Total Cost], [Total Sales] ) + [Margin]", NAMES)).toEqual(["Margin", "Total Cost", "Total Sales"]);
    });

    it("ignores bracketed names that are not measures", () => {
        expect(extractMeasureRefs("[Total Sales] + [Something Else]", NAMES)).toEqual(["Total Sales"]);
    });

    it("ignores references inside strings", () => {
        expect(extractMeasureRefs(`"[Margin] is " & [Total Sales] & " less ""[Total Cost]"""`, NAMES)).toEqual(["Total Sales"]);
    });

    it("ignores references inside comments", () => {
        const expression = "[Total Sales] // not [Margin]\n-- nor [Total Cost]\n/* nor\n[Quantity] */ + 1";
        expect(extractMeasureRefs(expression, NAMES)).toEqual(["Total Sales"]);
    });

    it("ignores a name qualified by a table, which is a column", () => {
        expect(extractMeasureRefs("SUMX ( Sales, Sales[Quantity] * [Total Sales] )", NAMES)).toEqual(["Total Sales"]);
        expect(extractMeasureRefs("CALCULATE ( [Margin], 'Date'[Year] = 2026 )", NAMES)).toEqual(["Margin"]);
    });

    it("ignores whitespace and comments between a table and its column", () => {
        expect(extractMeasureRefs("Sales [Quantity] + 'Date'\n  [Year] + Sales /* the */ [Margin]", NAMES)).toEqual([]);
    });

    it("does not take a keyword before a reference for its table", () => {
        expect(extractMeasureRefs("VAR sales = [Total Sales] RETURN [Margin] + IF ( NOT [Quantity] IN { 1 }, 1 )", NAMES)).toEqual(["Total Sales", "Margin", "Quantity"]);
        expect(extractMeasureRefs("EVALUATE Sales ORDER BY [Total Cost] DESC", NAMES)).toEqual(["Total Cost"]);
    });

    it("reads a name with an escaped bracket", () => {
        expect(extractMeasureRefs("[Net [GBP]]] * 2", NAMES)).toEqual(["Net [GBP]"]);
    });

    it("reports where each reference is", () => {
        expect(findMeasureRefs("1 + [Margin] + [Margin]", NAMES)).toEqual([
            { name: "Margin", start: 4, end: 12 },
            { name: "Margin", start: 15, end: 23 },
        ]);
    });
});

describe("resolveDependencies", () => {
    const names = new Set(["A", "B", "C", "D"]);

    it("lists the measure first and then everything it depends on, each once", () => {
        const lookup = lookupIn({ A: "[B] + [C]", B: "[C] * 2", C: "SUM ( Sales[Quantity] )" });
        expect(resolveDependencies("A", lookup, names)).toEqual(["A", "B", "C"]);
    });

    it("goes depth first, in order of first appearance", () => {
        const lookup = lookupIn({ A: "[B] + [D]", B: "[C]", C: "1", D: "[C]" });
        expect(resolveDependencies("A", lookup, names)).toEqual(["A", "B", "C", "D"]);
    });

    it("stops at a cycle", () => {
        const lookup = lookupIn({ A: "[B]", B: "[C]", C: "[A] + [B]" });
        expect(resolveDependencies("A", lookup, names)).toEqual(["A", "B", "C"]);
        expect(resolveDependencies("A", lookupIn({ A: "[A] + 1" }), names)).toEqual(["A"]);
    });

    it("keeps a measure whose definition is not available, without looking further", () => {
        expect(resolveDependencies("A", lookupIn({ A: "[B] + [C]", C: "[D]" }), names)).toEqual(["A", "B", "C", "D"]);
        expect(resolveDependencies("A", lookupIn({}), names)).toEqual(["A"]);
    });
});
