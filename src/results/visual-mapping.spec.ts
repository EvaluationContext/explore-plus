// @vitest-environment node
// Vega-Lite probes for a canvas when it loads, which jsdom reports as not implemented.
import { describe, expect, it } from "vitest";
import { compile, type TopLevelSpec } from "vega-lite";
import { fixtures } from "@/model/fixture";
import type { ResultColumn } from "@/model/types";
import { matchModelObject } from "./format";
import type { VisualSettings } from "./types";
import { canChart, defaultVisualSettings, detailBeyondChart, toVegaLiteSpec } from "./visual-mapping";

const { columns, rows } = fixtures.retailSales.recordings[0].result;
const metadata = { tables: fixtures.retailSales.tables, relationships: fixtures.retailSales.relationships, definitionsReadable: true };
const labels = (name: string) => matchModelObject(name, metadata).label;
const formatStrings = (name: string) => matchModelObject(name, metadata).formatString;

const settings = (overrides: Partial<VisualSettings>): VisualSettings => ({
    showTable: true,
    showVisual: true,
    type: "column",
    axis: "Product[Category]",
    legend: null,
    values: ["[Total Sales]"],
    ...overrides,
});

interface Spec {
    $schema: string;
    data: { values: Record<string, unknown>[] };
    mark: { type: string };
    encoding: Record<string, { field: string; type?: string; title?: string | null; axis?: { title?: null; format?: string } } | undefined>;
}

function specFor(overrides: Partial<VisualSettings>, cols: readonly ResultColumn[] = columns, data: readonly (readonly unknown[])[] = rows): Spec {
    const spec = toVegaLiteSpec(settings(overrides), cols, data, labels);
    expect(spec).not.toBeNull();
    return spec as Spec;
}

/** Compiles the spec with Vega-Lite itself and returns what it warned about. */
function vegaLiteWarnings(spec: Spec): string[] {
    const warnings: string[] = [];
    const logger = {
        level: () => logger,
        error: (...args: unknown[]) => (warnings.push(args.join(" ")), logger),
        warn: (...args: unknown[]) => (warnings.push(args.join(" ")), logger),
        info: () => logger,
        debug: () => logger,
    };
    compile(spec as unknown as TopLevelSpec, { logger: logger as never });
    return warnings;
}

describe("defaultVisualSettings", () => {
    it("maps the first column to the axis, the second to the legend and the measures to values, and starts stacked when there is a legend", () => {
        expect(defaultVisualSettings(columns)).toEqual({
            showTable: true,
            showVisual: false,
            type: "stackedColumn",
            axis: "Date[Year]",
            legend: "Product[Category]",
            values: ["[Total Sales]", "[Margin %]"],
        });
    });

    it("leaves unmapped what the result does not have: a legend, an axis or a value", () => {
        const category: ResultColumn = { name: "Product[Category]", dataType: "string" };
        const sales: ResultColumn = { name: "[Total Sales]", dataType: "decimal" };
        expect(defaultVisualSettings([category, sales])).toMatchObject({ type: "column", axis: "Product[Category]", legend: null, values: ["[Total Sales]"] });
        expect(defaultVisualSettings([sales])).toMatchObject({ axis: null, legend: null, values: ["[Total Sales]"] });
        expect(defaultVisualSettings([category])).toMatchObject({ axis: "Product[Category]", legend: null, values: [] });
    });

    it("falls back to the numeric columns as values when the result has no measures", () => {
        const mapped = defaultVisualSettings([
            { name: "Product[Product]", dataType: "string" },
            { name: "Product[Brand]", dataType: "string" },
            { name: "Product[Unit Cost]", dataType: "decimal" },
        ]);
        expect(mapped).toMatchObject({ axis: "Product[Product]", legend: "Product[Brand]", values: ["Product[Unit Cost]"] });
    });
});

describe("canChart", () => {
    it("needs one numeric column", () => {
        expect(
            canChart([
                { name: "Product[Category]", dataType: "string" },
                { name: "Date[Date]", dataType: "dateTime" },
            ]),
        ).toBe(false);
        expect(canChart(columns)).toBe(true);
    });
});

describe("toVegaLiteSpec", () => {
    const year2026 = rows.filter((row) => row[0] === 2026);

    it("never uses a result column name, with its brackets and dots, as a field name", () => {
        const spec = specFor({ legend: "Date[Year]", values: ["[Total Sales]", "[Margin %]"] });
        for (const datum of spec.data.values) expect(Object.keys(datum).every((key) => /^[a-z]+$/.test(key))).toBe(true);
    });

    it("draws a column chart without a legend as vertical bars", () => {
        const spec = specFor({ type: "column" }, columns, year2026);
        expect(spec.mark.type).toBe("bar");
        expect(spec.encoding.x).toMatchObject({ field: "category", type: "nominal", title: "Category" });
        expect(spec.encoding.y).toMatchObject({ field: "value", type: "quantitative", title: "Total Sales" });
        expect(spec.encoding.color).toBeUndefined();
        expect(spec.encoding.xOffset).toBeUndefined();
        expect(spec.data.values).toHaveLength(5);
        expect(spec.data.values[0]).toEqual({ category: "Electronics", value: 4812300 });
        expect(vegaLiteWarnings(spec)).toEqual([]);
    });

    it("draws a column chart with a legend as grouped bars", () => {
        const spec = specFor({ type: "column", legend: "Date[Year]" });
        expect(spec.mark.type).toBe("bar");
        expect(spec.encoding.x).toMatchObject({ field: "category", type: "nominal" });
        expect(spec.encoding.xOffset).toMatchObject({ field: "series" });
        expect(spec.encoding.color).toMatchObject({ field: "series", type: "nominal", title: "Year" });
        expect(spec.data.values).toHaveLength(10);
        expect(spec.data.values[0]).toEqual({ category: "Electronics", series: 2026, value: 4812300 });
        expect(vegaLiteWarnings(spec)).toEqual([]);
    });

    it("stacks the legend's values in one bar, and gives each of several values a bar of its own", () => {
        const spec = specFor({ type: "stackedColumn", legend: "Date[Year]" });
        expect(spec.mark.type).toBe("bar");
        expect(spec.encoding.color).toMatchObject({ field: "series", title: "Year" });
        // No offset, so the two years of a category are laid end to end, in the order of the rows.
        expect(spec.encoding.xOffset).toBeUndefined();
        expect(spec.encoding.order).toMatchObject({ field: "position" });
        expect(spec.data.values[0]).toEqual({ category: "Electronics", series: 2026, value: 4812300, position: 0 });
        expect(vegaLiteWarnings(spec)).toEqual([]);

        // One measure on top of another would read as their sum, so each measure has its own stack.
        const two = specFor({ type: "stackedBar", legend: "Date[Year]", values: ["[Total Sales]", "[Margin %]"] });
        expect(two.encoding.yOffset).toMatchObject({ field: "measure" });
        expect(two.data.values[1]).toMatchObject({ category: "Electronics", series: 2026, measure: "Margin %", value: 0.312 });
        expect(vegaLiteWarnings(two)).toEqual([]);

        // With no legend there is nothing to stack: the chart is the clustered one.
        const none = specFor({ type: "stackedColumn", values: ["[Total Sales]", "[Margin %]"] });
        expect(none.encoding.xOffset).toMatchObject({ field: "series" });
        expect(none.encoding.order).toBeUndefined();
    });

    it("draws a bar chart with a legend as grouped horizontal bars", () => {
        const spec = specFor({ type: "bar", legend: "Date[Year]" });
        expect(spec.mark.type).toBe("bar");
        expect(spec.encoding.y).toMatchObject({ field: "category", type: "nominal", title: "Category" });
        expect(spec.encoding.x).toMatchObject({ field: "value", type: "quantitative", title: "Total Sales" });
        expect(spec.encoding.yOffset).toMatchObject({ field: "series" });
        expect(spec.encoding.xOffset).toBeUndefined();
        expect(spec.encoding.color).toMatchObject({ field: "series", title: "Year" });
        expect(spec.data.values).toHaveLength(10);
        expect(vegaLiteWarnings(spec)).toEqual([]);
    });

    it("draws a line chart with a legend as one line per series, with no offset", () => {
        const spec = specFor({ type: "line", legend: "Date[Year]" });
        expect(spec.mark.type).toBe("line");
        expect(spec.encoding.color).toMatchObject({ field: "series", title: "Year" });
        expect(spec.encoding.xOffset).toBeUndefined();
        expect(spec.data.values).toHaveLength(10);
        expect(vegaLiteWarnings(spec)).toEqual([]);
    });

    it("folds several values into one series per measure", () => {
        const spec = specFor({ values: ["[Total Sales]", "[Margin %]"] }, columns, year2026);
        expect(spec.data.values).toHaveLength(10);
        expect(spec.data.values.slice(0, 2)).toEqual([
            { category: "Electronics", series: "Total Sales", value: 4812300 },
            { category: "Electronics", series: "Margin %", value: 0.312 },
        ]);
        expect(spec.encoding.y?.title).toBeNull();
        expect(spec.encoding.color).toMatchObject({ field: "series", title: null });
        expect(vegaLiteWarnings(spec)).toEqual([]);
    });

    it("names a series by legend value and measure when both vary", () => {
        const spec = specFor({ legend: "Date[Year]", values: ["[Total Sales]", "[Margin %]"] });
        expect(spec.data.values[1]).toEqual({ category: "Electronics", series: "2026 · Margin %", value: 0.312 });
    });

    describe("value axis labels", () => {
        const formatted = (overrides: Partial<VisualSettings>, data: readonly (readonly unknown[])[] = rows) => {
            const spec = toVegaLiteSpec(settings(overrides), columns, data, labels, formatStrings) as Spec;
            expect(vegaLiteWarnings(spec)).toEqual([]);
            return spec;
        };

        it("shortens large values, on whichever axis carries them", () => {
            // Shortened by size, and written as Power BI writes thousands and billions. Neither axis has a title.
            expect(formatted({}).encoding.y?.axis).toEqual({ title: null, format: "~s", labelExpr: "replace(replace(datum.label, 'k', 'K'), 'G', 'bn')" });
            expect(formatted({ type: "bar" }).encoding.x?.axis).toMatchObject({ format: "~s" });
            expect(formatted({ type: "bar" }).encoding.y?.axis).toEqual({ title: null });
        });

        it("keeps a percentage measure as a percentage", () => {
            expect(formatted({ values: ["[Margin %]"] }).encoding.y?.axis).toEqual({ title: null, format: "~%" });
        });

        it("leaves small values to Vega's own labels", () => {
            const small = rows.map((row) => [row[0], row[1], Number(row[2]) / 1000, row[3]]);
            expect(formatted({}, small).encoding.y?.axis).toEqual({ title: null });
        });

        it("goes by size when a percentage shares the axis with another measure", () => {
            expect(formatted({ values: ["[Total Sales]", "[Margin %]"] }).encoding.y?.axis).toMatchObject({ format: "~s" });
        });
    });

    it("puts the measures on the axis when no axis is mapped", () => {
        const measures: ResultColumn[] = [
            { name: "[Total Sales]", dataType: "decimal" },
            { name: "[Total Cost]", dataType: "decimal" },
        ];
        const spec = specFor({ axis: null, values: ["[Total Sales]", "[Total Cost]"] }, measures, [[100, 60]]);
        expect(spec.data.values).toEqual([
            { category: "Total Sales", value: 100 },
            { category: "Total Cost", value: 60 },
        ]);
        expect(spec.encoding.color).toBeUndefined();
        expect(vegaLiteWarnings(spec)).toEqual([]);
    });

    it("uses a time axis for a line over dates, and plain date labels for bars", () => {
        const daily: ResultColumn[] = [
            { name: "Date[Date]", dataType: "dateTime" },
            { name: "[Total Sales]", dataType: "decimal" },
        ];
        const data = [
            ["2026-01-01T00:00:00", 10],
            ["2026-04-01", 20],
            [null, 5],
        ];
        const line = specFor({ type: "line", axis: "Date[Date]" }, daily, data);
        expect(line.encoding.x).toMatchObject({ type: "temporal", title: "Date" });
        expect(line.data.values).toEqual([
            { category: "2026-01-01T00:00:00", value: 10 },
            { category: "2026-04-01T00:00:00", value: 20 },
        ]);
        expect(vegaLiteWarnings(line)).toEqual([]);

        const column = specFor({ type: "column", axis: "Date[Date]" }, daily, data);
        expect(column.encoding.x).toMatchObject({ type: "nominal" });
        expect(column.data.values.map((d) => d.category)).toEqual(["2026-01-01", "2026-04-01", "(Blank)"]);
    });

    it("leaves out blank values and keeps the order of the rows", () => {
        const spec = specFor({}, columns, [
            [2026, "Toys", null, 0.1],
            [2026, "Grocery", 5, 0.2],
            [2026, "Clothing", 7, 0.3],
        ]);
        expect(spec.data.values).toEqual([
            { category: "Grocery", value: 5 },
            { category: "Clothing", value: 7 },
        ]);
        expect(spec.encoding.x).toMatchObject({ sort: null });
    });

    it("returns null when no numeric value is mapped", () => {
        const none = (overrides: Partial<VisualSettings>) => toVegaLiteSpec(settings(overrides), columns, rows, labels);
        expect(none({ values: [] })).toBeNull();
        expect(none({ values: ["[Not In Result]"] })).toBeNull();
        expect(none({ values: ["Product[Category]"] })).toBeNull();
    });
});

describe("detailBeyondChart", () => {
    // Sales by date, with the quarter each date falls in: more detailed than a chart by quarter.
    const daily: ResultColumn[] = [
        { name: "Date[Date]", dataType: "dateTime" },
        { name: "Date[Year Quarter]", dataType: "string" },
        { name: "[Total Sales]", dataType: "decimal" },
        { name: "[Margin %]", dataType: "double" },
    ];
    const byDate = [
        ["2026-01-01", "2026 Q1", 10, 0.3],
        ["2026-02-01", "2026 Q1", 20, 0.2],
        ["2026-04-01", "2026 Q2", 30, 0.4],
    ];
    const chartOf = (overrides: Partial<VisualSettings>, cols: readonly ResultColumn[] = daily, data: readonly (readonly unknown[])[] = byDate) =>
        detailBeyondChart(settings({ axis: "Date[Year Quarter]", ...overrides }), cols, data);

    it("refuses a chart by quarter over a result by date, and names the date and not the measure left out", () => {
        expect(chartOf({ type: "line" })).toEqual({ points: ["Date[Year Quarter]"], variesBy: ["Date[Date]"], free: "legend" });
    });

    it("finds nothing to refuse when each point has one row", () => {
        // The date as the legend, the date on the axis, and a result at the chart's own grain.
        expect(chartOf({ legend: "Date[Date]" })).toBeNull();
        expect(chartOf({ axis: "Date[Date]" })).toBeNull();
        expect(chartOf({}, [daily[1], daily[2]], [["2026 Q1", 30], ["2026 Q2", 30]])).toBeNull();
        // Filtered in place to one year, the recorded result has one row for each category.
        expect(chartOf({ axis: "Product[Category]" }, columns, rows.filter((row) => row[0] === 2026))).toBeNull();
    });

    it("says there is no room left when the legend is taken, and names nothing when only the values differ", () => {
        const withStore: ResultColumn[] = [...daily.slice(0, 2), { name: "Store[Region]", dataType: "string" }, daily[2]];
        const data = byDate.map((row) => [row[0], row[1], "North", row[2]]);
        expect(chartOf({ legend: "Store[Region]" }, withStore, data)).toEqual({ points: ["Date[Year Quarter]", "Store[Region]"], variesBy: ["Date[Date]"], free: null });

        const repeated = [["2026 Q1", 10], ["2026 Q1", 20]];
        expect(chartOf({}, [daily[1], daily[2]], repeated)).toEqual({ points: ["Date[Year Quarter]"], variesBy: [], free: "legend" });
    });
});
