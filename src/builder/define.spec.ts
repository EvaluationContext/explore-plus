import { describe, expect, it } from "vitest";
import type { ModelMetadata } from "@/model/types";
import { defineAndExpandMeasure, defineDependentMeasures, defineMeasure, expandExpression, insertDefinitions } from "./define";
import { generateDax } from "./generate";
import { isBuilderDax } from "./parse";
import type { MeasureLookup } from "./references";
import { metadata } from "./spec-fixtures";
import { EMPTY_BUILDER, type BuilderState, type QueryMeasure } from "./types";

const TOTAL_SALES = "SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] )";
const SALES_PY = "CALCULATE ( [Total Sales], SAMEPERIODLASTYEAR ( 'Date'[Date] ) )";
const SALES_YOY = "DIVIDE ( [Total Sales] - [Sales PY], [Sales PY] )";

/** The model as a viewer without permission to read definitions sees it. */
const withoutDefinitions: ModelMetadata = {
    ...metadata,
    definitionsReadable: false,
    tables: metadata.tables.map((table) => ({ ...table, measures: table.measures.map((measure) => ({ ...measure, expression: undefined })) })),
};

const byYear: BuilderState = {
    ...EMPTY_BUILDER,
    items: [
        { kind: "column", table: "Date", name: "Year" },
        { kind: "measure", name: "Sales YoY %" },
    ],
};

function lookupIn(expressions: Record<string, string>): MeasureLookup {
    return (name) => (name in expressions ? { table: "Sales", expression: expressions[name] } : undefined);
}

describe("defineMeasure", () => {
    it("adds the model's own expression, so the query means what it did before", () => {
        const state = defineMeasure(byYear, metadata, "Sales PY");
        expect(state.measures).toEqual([{ table: "Sales", name: "Sales PY", expression: SALES_PY, kind: "dependency" }]);
        expect({ ...state, measures: [] }).toEqual(byYear);
        expect(generateDax(state, metadata)).toBe(`DEFINE\n    MEASURE 'Sales'[Sales PY] =\n        ${SALES_PY}\n\n${generateDax(byYear, metadata)}`);
        expect(isBuilderDax(generateDax(state, metadata), metadata)).toBe(true);
    });

    it("changes nothing when the query already defines the measure", () => {
        const overridden: BuilderState = { ...byYear, measures: [{ table: "Sales", name: "Sales PY", expression: "0", kind: "override" }] };
        expect(defineMeasure(overridden, metadata, "Sales PY")).toBe(overridden);
        const once = defineMeasure(byYear, metadata, "Sales PY");
        expect(defineMeasure(once, metadata, "Sales PY")).toBe(once);
    });

    it("says so when the measure does not exist or the model does not show its definition", () => {
        expect(() => defineMeasure(byYear, metadata, "Profit")).toThrow("Measure [Profit] does not exist in the model.");
        expect(() => defineMeasure(byYear, withoutDefinitions, "Sales PY")).toThrow("The definition of measure [Sales PY] is not available from the model.");
    });
});

describe("defineDependentMeasures", () => {
    it("defines a three-level chain, each measure once, as dependencies", () => {
        const state = defineDependentMeasures(byYear, metadata, "Sales YoY %");
        expect(state.measures).toEqual([
            { table: "Sales", name: "Sales YoY %", expression: SALES_YOY, kind: "dependency" },
            { table: "Sales", name: "Total Sales", expression: TOTAL_SALES, kind: "dependency" },
            { table: "Sales", name: "Sales PY", expression: SALES_PY, kind: "dependency" },
        ]);
        expect(isBuilderDax(generateDax(state, metadata), metadata)).toBe(true);
    });

    it("leaves measures the query already defines as they are and adds the rest", () => {
        const override: QueryMeasure = { table: "Sales", name: "Sales PY", expression: "[Total Sales] * 0.9", kind: "override" };
        const state = defineDependentMeasures({ ...byYear, measures: [override] }, metadata, "Sales YoY %");
        expect(state.measures).toEqual([
            override,
            { table: "Sales", name: "Sales YoY %", expression: SALES_YOY, kind: "dependency" },
            { table: "Sales", name: "Total Sales", expression: TOTAL_SALES, kind: "dependency" },
        ]);
    });

    it("follows the query's definition of a measure, not the model's", () => {
        const override: QueryMeasure = { table: "Sales", name: "Sales PY", expression: "[Order Count] * 100", kind: "override" };
        const state = defineDependentMeasures({ ...byYear, measures: [override] }, metadata, "Sales PY");
        expect(state.measures.map((m) => m.name)).toEqual(["Sales PY", "Order Count"]);
    });

    it("defines the measures a query-only measure depends on", () => {
        const created: QueryMeasure = { table: "Sales", name: "Margin per Order", expression: "DIVIDE ( [Margin], [Order Count] )", kind: "new" };
        const state = defineDependentMeasures({ ...byYear, measures: [created] }, metadata, "Margin per Order");
        expect(state.measures.map((m) => `${m.name}: ${m.kind}`)).toEqual([
            "Margin per Order: new",
            "Margin: dependency",
            "Total Sales: dependency",
            "Total Cost: dependency",
            "Order Count: dependency",
        ]);
    });

    it("changes nothing when everything is already defined", () => {
        const defined = defineDependentMeasures(byYear, metadata, "Sales YoY %");
        expect(defineDependentMeasures(defined, metadata, "Sales YoY %")).toBe(defined);
        expect(defineDependentMeasures(defined, metadata, "Sales PY")).toBe(defined);
    });

    it("says so when the measure does not exist or its definition is not shown", () => {
        expect(() => defineDependentMeasures(byYear, metadata, "Profit")).toThrow("Measure [Profit] does not exist in the model.");
        expect(() => defineDependentMeasures(byYear, withoutDefinitions, "Sales YoY %")).toThrow("The definition of measure [Sales YoY %] is not available from the model.");
    });
});

describe("expandExpression", () => {
    const names = new Set(["A", "B", "C"]);

    it("writes a referenced measure out inside CALCULATE", () => {
        expect(expandExpression("[B] * 2", lookupIn({ B: "SUM ( Sales[Quantity] )" }), names)).toBe("CALCULATE ( SUM ( Sales[Quantity] ) ) * 2");
    });

    it("expands the measures a referenced measure refers to", () => {
        const lookup = lookupIn({ B: "[C] + 1", C: "COUNTROWS ( Sales )" });
        expect(expandExpression("DIVIDE ( [B], [C] )", lookup, names)).toBe("DIVIDE ( CALCULATE ( CALCULATE ( COUNTROWS ( Sales ) ) + 1 ), CALCULATE ( COUNTROWS ( Sales ) ) )");
    });

    it("leaves strings, comments and columns alone", () => {
        const expression = `"[B]" & [B] // [B]\n& Sales[B] /* [B] */`;
        expect(expandExpression(expression, lookupIn({ B: "1" }), names)).toBe(`"[B]" & CALCULATE ( 1 ) // [B]\n& Sales[B] /* [B] */`);
    });

    it("keeps the layout around the references", () => {
        expect(expandExpression("VAR b =\n    [B]\nRETURN b", lookupIn({ B: "  1  " }), names)).toBe("VAR b =\n    CALCULATE ( 1 )\nRETURN b");
    });

    it("closes the CALCULATE on a new line when the expression ends in a line comment", () => {
        expect(expandExpression("[B] + 1", lookupIn({ B: "2 // two" }), names)).toBe("CALCULATE ( 2 // two\n) + 1");
    });

    it("stops when the expansion would be far longer than any query", () => {
        // Each measure refers to the next one twice, so the text doubles at every level: 2^40 references.
        const chain = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`M${i}`, i === 39 ? "1" : `[M${i + 1}] + [M${i + 1}]`]));
        expect(() => expandExpression("[M0]", lookupIn(chain), new Set(Object.keys(chain)))).toThrow(/the expanded expression is too long/);
    });

    it("names the measure whose definition is not available", () => {
        expect(() => expandExpression("[B] + 1", lookupIn({ B: "[C]" }), names)).toThrow("Cannot expand measure [C]: its definition is not available.");
    });

    it("names the measure that refers to itself", () => {
        const lookup = lookupIn({ A: "[B]", B: "[A] + 1" });
        expect(() => expandExpression("[A]", lookup, names)).toThrow("Cannot expand measure [A]: it refers to itself, directly or through other measures.");
    });
});

describe("defineAndExpandMeasure", () => {
    const expandedTotalSales = `CALCULATE ( ${TOTAL_SALES} )`;
    const expandedSalesPy = `CALCULATE ( CALCULATE ( ${expandedTotalSales}, SAMEPERIODLASTYEAR ( 'Date'[Date] ) ) )`;

    it("defines the one measure with every reference written out, as an override", () => {
        const state = defineAndExpandMeasure(byYear, metadata, "Sales YoY %");
        const expression = `DIVIDE ( ${expandedTotalSales} - ${expandedSalesPy}, ${expandedSalesPy} )`;
        expect(state.measures).toEqual([{ table: "Sales", name: "Sales YoY %", expression, kind: "override" }]);
        expect(isBuilderDax(generateDax(state, metadata), metadata)).toBe(true);
        expect(expression).toBe(
            "DIVIDE ( CALCULATE ( SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] ) ) - CALCULATE ( CALCULATE ( CALCULATE ( SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] ) ), SAMEPERIODLASTYEAR ( 'Date'[Date] ) ) ), CALCULATE ( CALCULATE ( CALCULATE ( SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] ) ), SAMEPERIODLASTYEAR ( 'Date'[Date] ) ) ) )",
        );
    });

    it("uses the query's definitions where it has them", () => {
        const override: QueryMeasure = { table: "Sales", name: "Total Sales", expression: "SUM ( Sales[Quantity] )", kind: "override" };
        const state = defineAndExpandMeasure({ ...byYear, measures: [override] }, metadata, "Sales PY");
        expect(state.measures).toEqual([
            override,
            { table: "Sales", name: "Sales PY", expression: "CALCULATE ( CALCULATE ( SUM ( Sales[Quantity] ) ), SAMEPERIODLASTYEAR ( 'Date'[Date] ) )", kind: "override" },
        ]);
    });

    it("replaces the query's own definition of the measure, in place", () => {
        const measures: QueryMeasure[] = [
            { table: "Sales", name: "Margin", expression: "[Total Sales] - [Order Count]", kind: "override" },
            { table: "Sales", name: "Order Count", expression: "42", kind: "override" },
        ];
        const state = defineAndExpandMeasure({ ...byYear, measures }, metadata, "Margin");
        expect(state.measures).toEqual([{ table: "Sales", name: "Margin", expression: `${expandedTotalSales} - CALCULATE ( 42 )`, kind: "override" }, measures[1]]);
    });

    it("keeps a query-only measure a new measure", () => {
        const created: QueryMeasure = { table: "Sales", name: "Orders x2", expression: "[Order Count] * 2", kind: "new" };
        const state = defineAndExpandMeasure({ ...byYear, measures: [created] }, metadata, "Orders x2");
        expect(state.measures).toEqual([{ ...created, expression: "CALCULATE ( COUNTROWS ( Sales ) ) * 2" }]);
    });

    it("says which measure cannot be written out", () => {
        const partly: ModelMetadata = {
            ...metadata,
            tables: metadata.tables.map((table) => ({
                ...table,
                measures: table.measures.map((measure) => (measure.name === "Total Cost" ? { ...measure, expression: undefined } : measure)),
            })),
        };
        expect(() => defineAndExpandMeasure(byYear, partly, "Margin %")).toThrow("Cannot expand measure [Total Cost]: its definition is not available.");
    });

    it("stops at a measure that refers to itself", () => {
        const loop: QueryMeasure[] = [
            { table: "Sales", name: "Margin", expression: "[Margin %] * [Total Sales]", kind: "override" },
            { table: "Sales", name: "Loop", expression: "[Loop] + 1", kind: "new" },
        ];
        expect(() => defineAndExpandMeasure({ ...byYear, measures: loop }, metadata, "Margin %")).toThrow("Cannot expand measure [Margin %]: it refers to itself");
        expect(() => defineAndExpandMeasure({ ...byYear, measures: loop }, metadata, "Loop")).toThrow("Cannot expand measure [Loop]: it refers to itself");
    });
});

describe("insertDefinitions", () => {
    const margin: QueryMeasure = { table: "Sales", name: "Margin", expression: "[Total Sales] - [Total Cost]", kind: "dependency" };
    const budget: QueryMeasure = { table: "Cost Centre", name: "Budget", expression: "SUM (\n    'Cost Centre'[Budget [GBP]]]\n)", kind: "dependency" };

    it("puts a DEFINE block and a blank line above a query that has none", () => {
        expect(insertDefinitions("EVALUATE TOPN ( 10, Sales )", [margin, budget])).toBe(`DEFINE
    MEASURE 'Sales'[Margin] =
        [Total Sales] - [Total Cost]
    MEASURE 'Cost Centre'[Budget] =
        SUM (
            'Cost Centre'[Budget [GBP]]]
        )

EVALUATE TOPN ( 10, Sales )`);
    });

    it("adds to the DEFINE block a query starts with, right after the keyword", () => {
        const dax = `// top products
DEFINE
    MEASURE Sales[Units] = SUM ( Sales[Quantity] )
    VAR threshold = 10

EVALUATE
FILTER ( VALUES ( 'Product'[Product] ), [Units] > threshold )`;
        expect(insertDefinitions(dax, [margin])).toBe(`// top products
DEFINE
    MEASURE 'Sales'[Margin] =
        [Total Sales] - [Total Cost]
    MEASURE Sales[Units] = SUM ( Sales[Quantity] )
    VAR threshold = 10

EVALUATE
FILTER ( VALUES ( 'Product'[Product] ), [Units] > threshold )`);
    });

    it("moves whatever shares the DEFINE line below the new definitions", () => {
        const commented: QueryMeasure = { ...margin, expression: "[Total Sales] - [Total Cost] // net" };
        expect(insertDefinitions("define MEASURE Sales[Units] = 1\nEVALUATE { [Units] }", [commented])).toBe(
            "define\n    MEASURE 'Sales'[Margin] =\n        [Total Sales] - [Total Cost] // net\n    MEASURE Sales[Units] = 1\nEVALUATE { [Units] }",
        );
    });

    it("does not take a DEFINE in a comment or string for a DEFINE block", () => {
        const dax = `-- DEFINE nothing\nEVALUATE { "DEFINE" }`;
        expect(insertDefinitions(dax, [margin])).toBe(`DEFINE\n    MEASURE 'Sales'[Margin] =\n        [Total Sales] - [Total Cost]\n\n${dax}`);
    });

    it("skips measures the query already defines, and repeats", () => {
        const dax = "DEFINE\n    MEASURE 'Sales'[Margin] = 1\nEVALUATE { [Margin] }";
        expect(insertDefinitions(dax, [margin])).toBe(dax);
        expect(insertDefinitions(dax, [margin, budget, budget])).toBe(
            "DEFINE\n    MEASURE 'Cost Centre'[Budget] =\n        SUM (\n            'Cost Centre'[Budget [GBP]]]\n        )\n    MEASURE 'Sales'[Margin] = 1\nEVALUATE { [Margin] }",
        );
        expect(insertDefinitions("EVALUATE Sales", [])).toBe("EVALUATE Sales");
    });

    it("writes definitions the same way the builder does", () => {
        const state = defineDependentMeasures(byYear, metadata, "Sales YoY %");
        expect(insertDefinitions(generateDax(byYear, metadata), state.measures)).toBe(generateDax(state, metadata));
    });
});
