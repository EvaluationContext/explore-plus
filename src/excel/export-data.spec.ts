import { describe, expect, it } from "vitest";
import { fixtures } from "@/model/fixture";
import type { ModelMetadata } from "@/model/types";
import { EMPTY_GRID_VIEW } from "@/results/types";
import { buildExportData, exportClipboardText } from "./export-data";

const metadata: ModelMetadata = { tables: fixtures.retailSales.tables, relationships: fixtures.retailSales.relationships, definitionsReadable: true };
/** Year, Category, Total Sales and Margin % for 2026 and 2025: ten rows. */
const recorded = fixtures.retailSales.recordings[0].result;

describe("buildExportData", () => {
    it("describes each column with the grid's header, its data type and the model's format string", () => {
        const data = buildExportData(recorded, EMPTY_GRID_VIEW, metadata);
        expect(data.columns).toEqual([
            { header: "Year", dataType: "int64", formatString: "0" },
            { header: "Category", dataType: "string" },
            { header: "Total Sales", dataType: "decimal", formatString: "#,0" },
            { header: "Margin %", dataType: "double", formatString: "0.0%" },
        ]);
        expect(data.rows).toEqual(recorded.rows);
    });

    it("keeps the result names and has no format strings when the model's metadata is not available", () => {
        const data = buildExportData(recorded, EMPTY_GRID_VIEW, null);
        expect(data.columns).toEqual([
            { header: "Date[Year]", dataType: "int64" },
            { header: "Product[Category]", dataType: "string" },
            { header: "[Total Sales]", dataType: "decimal" },
            { header: "[Margin %]", dataType: "double" },
        ]);
    });

    it("leaves out rows hidden by an in-place filter, which compares the displayed text", () => {
        const data = buildExportData(recorded, { sort: null, filters: [{ column: "Date[Year]", excluded: ["2025"] }, { column: "[Margin %]", excluded: ["31.2%"] }] }, metadata);
        expect(data.rows).toHaveLength(4);
        expect(data.rows.every((row) => row[0] === 2026 && row[3] !== 0.312)).toBe(true);
    });

    it("applies the in-place sort", () => {
        const data = buildExportData(recorded, { sort: { column: "[Total Sales]", direction: "asc" }, filters: [] }, metadata);
        const sales = data.rows.map((row) => row[2] as number);
        expect(sales).toEqual([...sales].sort((a, b) => a - b));
        expect(sales).not.toEqual(recorded.rows.map((row) => row[2]));
    });
});

describe("exportClipboardText", () => {
    it("writes the headers and the raw values, one line per row", () => {
        const lines = exportClipboardText(buildExportData(recorded, EMPTY_GRID_VIEW, metadata)).split("\r\n");
        expect(lines).toHaveLength(11);
        expect(lines[0]).toBe("Year\tCategory\tTotal Sales\tMargin %");
        // No thousands separator and no percent sign: Excel reads both as numbers.
        expect(lines[1]).toBe("2026\tElectronics\t4812300\t0.312");
    });

    it("marks a header or a text value that starts like a formula, so Excel does not run it", () => {
        const data = { columns: [{ header: "=Sneaky", dataType: "string" as const }, { header: "n", dataType: "int64" as const }], rows: [["=1+1", -5]] };
        expect(exportClipboardText(data)).toBe("'=Sneaky\tn\r\n'=1+1\t-5");
    });

    it("writes only the headers when every row is filtered out", () => {
        const data = buildExportData(recorded, { sort: null, filters: [{ column: "Date[Year]", excluded: ["2025", "2026"] }] }, metadata);
        expect(exportClipboardText(data)).toBe("Year\tCategory\tTotal Sales\tMargin %");
    });
});
