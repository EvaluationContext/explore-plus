import { describe, expect, it } from "vitest";
import { parseBuilderDax } from "@/builder/parse";
import { golden, metadata } from "@/builder/spec-fixtures";
import { normalizeDax } from "@/builder/tokenizer";
import { fixtures } from "@/model/fixture";
import type { VisualSettings } from "./types";
import { visualQuery, visualSource, type RanQuery, type VisualRun } from "./visual-query";

// Sales and margin by year and category, for two years, sorted by year and then by sales, largest first.
const ran: RanQuery = { dax: golden.dax, builder: golden.state, attached: true, rowLimit: 1000 };

const settings = (overrides: Partial<VisualSettings>): VisualSettings => ({
    showTable: true,
    showVisual: true,
    type: "column",
    axis: "Product[Category]",
    legend: null,
    values: ["[Total Sales]"],
    ...overrides,
});

describe("visualQuery", () => {
    it("asks for the query that ran with the visual's columns only: every filter and query measure, in the query's order and then by the axis", () => {
        const query = visualQuery(settings({}), ran, metadata)!;
        expect(query.dax).toBe(`DEFINE
    MEASURE 'Sales'[Margin %] =
        DIVIDE ( [Margin], [Total Sales], 0 )
    MEASURE 'Sales'[Margin] =
        [Total Sales] - [Total Cost]

EVALUATE
SUMMARIZECOLUMNS (
    'Product'[Category],
    TREATAS ( { 2025, 2026 }, 'Date'[Year] ),
    "Total Sales", [Total Sales]
)
ORDER BY [Total Sales] DESC, 'Product'[Category] ASC`);
        expect(query.fields).toEqual({ columns: ["Product[Category]"], values: ["[Total Sales]"] });

        // It is in the builder's own form, which is what lets the model apply the row limit to it and lets it open attached to the builder.
        expect(parseBuilderDax(query.dax, metadata)).toMatchObject({ items: [{ kind: "column", table: "Product", name: "Category" }, { kind: "measure", name: "Total Sales" }], filters: golden.state.filters });
    });

    it("is answered from a recording in fixture mode, at every grain of the demo's query, so the chart agrees with the table", () => {
        const recorded = fixtures.retailSales.recordings.map((recording) => normalizeDax(recording.dax));
        for (const axis of ["Date[Year]", "Product[Category]", null]) {
            for (const values of [["[Total Sales]"], ["[Margin %]"], ["[Total Sales]", "[Margin %]"]]) {
                const query = visualQuery(settings({ axis, values }), ran, metadata)!;
                expect(recorded, query.dax).toContain(normalizeDax(query.dax));
            }
        }
        // Sales add up across the two years; margin % is the group's own, not the sum of the years'.
        const byCategory = fixtures.retailSales.recordings.find((recording) => normalizeDax(recording.dax) === normalizeDax(visualQuery(settings({ values: ["[Total Sales]", "[Margin %]"] }), ran, metadata)!.dax))!;
        expect(byCategory.result.rows[0]).toEqual(["Electronics", 4812300 + 4390640, 0.309]);
    });

    it("needs no query when the visual uses every column of the query, has no value, or the query was written by hand", () => {
        expect(visualQuery(settings({ axis: "Date[Year]", legend: "Product[Category]" }), ran, metadata)).toBeNull();
        expect(visualQuery(settings({ values: [] }), ran, metadata)).toBeNull();
        expect(visualQuery(settings({}), { ...ran, attached: false }, metadata)).toBeNull();
    });
});

describe("visualSource", () => {
    const byCategory = visualQuery(settings({ values: ["[Total Sales]", "[Margin %]"] }), ran, metadata)!;
    const answered: VisualRun = { ...byCategory, running: false, outcome: { status: "success", result: { columns: [], rows: [] }, rowLimitReached: false, durationMs: 1 } };

    it("draws from the rows in hand after a change they cover, and is out of date after one they do not", () => {
        expect(visualSource(null, null)).toBe("result");
        expect(visualSource(byCategory, null)).toBe("stale");
        expect(visualSource(byCategory, { ...answered, running: true })).toBe("running");
        expect(visualSource(byCategory, answered)).toBe("own");

        // One value fewer is in the rows already; another column is not.
        expect(visualSource(visualQuery(settings({ type: "line" }), ran, metadata), answered)).toBe("own");
        expect(visualSource(visualQuery(settings({ axis: "Date[Year]" }), ran, metadata), answered)).toBe("stale");
    });

    it("shows a failure only for the query that failed", () => {
        const failed: VisualRun = { ...byCategory, running: false, outcome: { status: "error", failure: { kind: "service", message: "No." }, durationMs: 1 } };
        expect(visualSource(byCategory, failed)).toBe("failed");
        expect(visualSource(visualQuery(settings({ axis: "Date[Year]" }), ran, metadata), failed)).toBe("stale");
    });
});
