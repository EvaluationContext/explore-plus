import { describe, expect, it } from "vitest";
import { fixtures } from "@/model/fixture";
import type { ModelMetadata, QueryResult } from "@/model/types";
import { EMPTY_GRID_VIEW, type GridView, type VisualSettings } from "./types";
import {
    builderFiltersFor,
    columnWidths,
    describeColumns,
    describeView,
    excludedFor,
    filterEntries,
    hasAdditions,
    isViewActive,
    MAX_CONTENT_WIDTH,
    MAX_RESIZED_WIDTH,
    MIN_COLUMN_WIDTH,
    queryAdditions,
    reconcileVisual,
    shownParts,
    withColumnWidth,
    withExcluded,
    withSort,
} from "./view-model";

const metadata: ModelMetadata = { tables: fixtures.retailSales.tables, relationships: fixtures.retailSales.relationships, definitionsReadable: true };
const recorded = fixtures.retailSales.recordings[0].result;
const columns = describeColumns(recorded.columns, metadata);
const [year, category, , margin] = columns;

describe("describeColumns", () => {
    it("labels each column from the model and names its type", () => {
        expect(columns.map((c) => [c.label, c.typeLabel, c.numeric])).toEqual([
            ["Year", "Int64", true],
            ["Category", "String", false],
            ["Total Sales", "Decimal", true],
            ["Margin %", "Double", true],
        ]);
        expect(margin.format(0.312)).toBe("31.2%");
        expect(columns.map((c) => c.formatString)).toEqual(["0", undefined, "#,0", "0.0%"]);
    });

    it("falls back to the full result name when two columns would share a label", () => {
        const clash = describeColumns([{ name: "Sales[ProductKey]", dataType: "int64" }, { name: "Product[ProductKey]", dataType: "int64" }, { name: "Date[Year]", dataType: "int64" }], metadata);
        expect(clash.map((c) => c.label)).toEqual(["Sales[ProductKey]", "Product[ProductKey]", "Year"]);
    });
});

describe("columnWidths", () => {
    const names = ["Date[Year]", "Product[Category]", "[Total Sales]"];
    const sizes = { content: [120, 150, 170], minimum: [90, 110, 130] };
    /** A pane with room to spare. */
    const WIDE = 5000;

    it("sizes each column to its content, within the minimum and the maximum, and leaves the spare width empty", () => {
        expect(columnWidths(names, sizes, null, WIDE)).toEqual([120, 150, 170]);
        expect(columnWidths(names, { content: [91.2, 30, 900], minimum: [80, 30, 900] }, null, WIDE)).toEqual([92, MIN_COLUMN_WIDTH, MAX_CONTENT_WIDTH]);
        // Until the pane has been measured there is nothing to fit into.
        expect(columnWidths(names, sizes, null, 0)).toEqual([120, 150, 170]);
    });

    it("gives up spare width to fit a pane a little too narrow, never below what the labels and values need", () => {
        expect(columnWidths(names, sizes, null, 440)).toEqual([120, 150, 170]);
        expect(columnWidths(names, sizes, null, 400)).toEqual([109, 136, 155]);
        expect(columnWidths(names, sizes, null, 330)).toEqual(sizes.minimum);
        // Squeezing would not make them fit, so they stay as wide as their content and the grid scrolls.
        expect(columnWidths(names, sizes, null, 329)).toEqual([120, 150, 170]);
    });

    it("keeps a width set by hand through a new run and a narrow pane, while the others follow their content", () => {
        const dragged = withColumnWidth(null, names, "Product[Category]", 240);
        expect(columnWidths(names, sizes, dragged, WIDE)).toEqual([120, 240, 170]);
        // A new run of the same query measures new values; the dragged column stays as the viewer left it.
        expect(columnWidths(names, { content: [150, 300, 100], minimum: [150, 300, 100] }, dragged, WIDE)).toEqual([150, 240, 100]);
        // The same columns in another order are still the same columns.
        expect(columnWidths([names[1], names[0], names[2]], { content: [150, 120, 170], minimum: [110, 90, 130] }, dragged, WIDE)).toEqual([240, 120, 170]);
        // Only the columns that follow their content are squeezed.
        expect(columnWidths(names, sizes, dragged, 500)).toEqual([107, 240, 153]);
    });

    it("lets a column be dragged past the width it would take by itself, but not to nothing or without end", () => {
        const width = (dragged: number) => columnWidths(names, sizes, withColumnWidth(null, names, "[Total Sales]", dragged), WIDE)[2];
        expect(width(900)).toBe(900);
        expect(width(3)).toBe(MIN_COLUMN_WIDTH);
        expect(width(50_000)).toBe(MAX_RESIZED_WIDTH);
    });

    it("starts again from the content when the result has different columns", () => {
        const dragged = withColumnWidth(null, names, "Date[Year]", 300);
        const other = ["Date[Year]", "[Total Sales]"];
        expect(columnWidths(other, { content: [120, 170], minimum: [90, 130] }, dragged, WIDE)).toEqual([120, 170]);
        // Resizing a column of the new result does not bring the old widths back with it.
        expect(withColumnWidth(dragged, other, "[Total Sales]", 200).widths).toEqual({ "[Total Sales]": 200 });
    });
});

describe("in-place view edits", () => {
    it("adds, replaces and removes a column's hidden values", () => {
        const one = withExcluded(EMPTY_GRID_VIEW, "Date[Year]", ["2025"]);
        expect(excludedFor(one, "Date[Year]")).toEqual(["2025"]);
        expect(excludedFor(one, "Product[Category]")).toEqual([]);

        const two = withExcluded(one, "Date[Year]", ["2026"]);
        expect(two.filters).toEqual([{ column: "Date[Year]", excluded: ["2026"] }]);
        expect(withExcluded(two, "Date[Year]", []).filters).toEqual([]);
    });

    it("says what is applied", () => {
        const sorted = withSort(EMPTY_GRID_VIEW, { column: "Date[Year]", direction: "asc" });
        expect(isViewActive(EMPTY_GRID_VIEW)).toBe(false);
        expect(isViewActive(sorted)).toBe(true);
        expect(describeView(EMPTY_GRID_VIEW)).toBe("");
        expect(describeView(sorted)).toBe("sort");
        expect(describeView(withExcluded(EMPTY_GRID_VIEW, "Date[Year]", ["2025"]))).toBe("filter");
        expect(describeView(withExcluded(sorted, "Date[Year]", ["2025"]))).toBe("sort and filter");
        expect(isViewActive(withSort(sorted, null))).toBe(false);
    });
});

describe("filterEntries", () => {
    it("lists distinct displayed values in value order", () => {
        expect(filterEntries(recorded, category)).toEqual(["Clothing", "Electronics", "Furniture", "Grocery", "Toys"]);
        expect(filterEntries(recorded, year)).toEqual(["2025", "2026"]);
    });

    it("orders numbers by value, merges values that display the same and puts blanks last", () => {
        const result: QueryResult = { columns: [{ name: "[Margin %]", dataType: "double" }], rows: [[null], [0.1004], [0.02], [0.1001]] };
        expect(filterEntries(result, describeColumns(result.columns, metadata)[0])).toEqual(["2.0%", "10.0%", ""]);
    });
});

describe("builderFiltersFor", () => {
    it("turns hidden entries into the raw values to exclude", () => {
        expect(builderFiltersFor(recorded, year, ["2025"])).toEqual([{ table: "Date", column: "Year", operator: "notIn", values: [2025] }]);
        expect(builderFiltersFor(recorded, category, ["Toys", "Grocery"])).toEqual([{ table: "Product", column: "Category", operator: "notIn", values: ["Grocery", "Toys"] }]);
    });

    it("has nothing to add for a measure or when nothing is hidden", () => {
        expect(builderFiltersFor(recorded, margin, ["31.2%"])).toEqual([]);
        expect(builderFiltersFor(recorded, year, [])).toEqual([]);
    });

    it("excludes blanks with their own filter and writes dates without a time", () => {
        const result: QueryResult = {
            columns: [{ name: "Date[Date]", dataType: "dateTime" }],
            rows: [["2026-01-01T00:00:00"], [null], ["2026-04-01T00:00:00"]],
        };
        const [date] = describeColumns(result.columns, null);
        expect(builderFiltersFor(result, date, ["2026-01-01", ""])).toEqual([
            { table: "Date", column: "Date", operator: "notIn", values: ["2026-01-01"] },
            { table: "Date", column: "Date", operator: "isNotBlank", values: [] },
        ]);
        expect(builderFiltersFor(result, date, [""])).toEqual([{ table: "Date", column: "Date", operator: "isNotBlank", values: [] }]);
    });

    it("gives up on a date that has a time of day, which the builder cannot write", () => {
        const result: QueryResult = { columns: [{ name: "Sales[Ordered]", dataType: "dateTime" }], rows: [["2026-01-01T10:30:00"]] };
        const [ordered] = describeColumns(result.columns, null);
        expect(builderFiltersFor(result, ordered, [ordered.format("2026-01-01T10:30:00")])).toEqual([]);
    });
});

describe("queryAdditions", () => {
    const view: GridView = {
        sort: { column: "[Total Sales]", direction: "desc" },
        filters: [{ column: "Date[Year]", excluded: ["2025"] }, { column: "[Margin %]", excluded: ["31.2%"] }],
    };

    it("collects the sort and every filter the builder can take", () => {
        const all = queryAdditions(recorded, columns, view);
        expect(all.sort).toEqual({ item: { kind: "measure", name: "Total Sales" }, direction: "desc" });
        expect(all.filters).toEqual([{ table: "Date", column: "Year", operator: "notIn", values: [2025] }]);
        expect(hasAdditions(all)).toBe(true);
    });

    it("narrows to one column", () => {
        expect(queryAdditions(recorded, columns, view, "Date[Year]")).toEqual({ sort: null, filters: [{ table: "Date", column: "Year", operator: "notIn", values: [2025] }] });
        expect(queryAdditions(recorded, columns, view, "[Total Sales]").filters).toEqual([]);
        expect(hasAdditions(queryAdditions(recorded, columns, view, "[Margin %]"))).toBe(false);
        expect(hasAdditions(queryAdditions(recorded, columns, EMPTY_GRID_VIEW))).toBe(false);
    });
});

describe("shownParts", () => {
    it("shows what the settings say, and the table when they name neither", () => {
        expect(shownParts({ showTable: false, showVisual: true })).toEqual({ showTable: false, showVisual: true });
        expect(shownParts({ showTable: false, showVisual: false })).toEqual({ showTable: true, showVisual: false });
    });
});

describe("reconcileVisual", () => {
    const chosen: VisualSettings = { showTable: false, showVisual: true, type: "line", axis: "Product[Category]", legend: null, values: ["[Margin %]"] };

    it("keeps a chosen mapping that fits the result", () => {
        expect(reconcileVisual(chosen, recorded.columns)).toBe(chosen);
    });

    it("remaps when the result no longer has a chosen column, keeping the type and switches", () => {
        const stale = { ...chosen, legend: "Store[Region]" };
        expect(reconcileVisual(stale, recorded.columns)).toEqual({ ...chosen, axis: "Date[Year]", legend: "Product[Category]", values: ["[Total Sales]", "[Margin %]"] });
    });

    it("maps settings that were switched on before there was a result", () => {
        const early = { ...reconcileVisual(null, []), showVisual: true };
        expect(reconcileVisual(early, recorded.columns)).toMatchObject({ showVisual: true, axis: "Date[Year]", values: ["[Total Sales]", "[Margin %]"] });
    });

    it("leaves chosen settings alone while there is no result", () => {
        expect(reconcileVisual(chosen, [])).toBe(chosen);
    });

    it("opens a query that was saved with the matrix as a chart, keeping its fields", () => {
        // What local storage still holds for a query saved before the matrix was removed.
        const saved = JSON.parse(JSON.stringify({ ...chosen, type: "matrix" })) as VisualSettings;
        // The type a result with these columns starts with: stacked, because it has a column for the legend.
        expect(reconcileVisual(saved, recorded.columns)).toEqual({ ...chosen, type: "stackedColumn" });
        expect(reconcileVisual(saved, []).type).toBe("column");
    });
});
