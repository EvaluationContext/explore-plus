import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildStaticWorkbook, toExcelNumberFormat, type StaticWorkbookInput } from "./xlsx-writer";

async function reopen(bytes: Uint8Array): Promise<ExcelJS.Worksheet> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes.buffer as ArrayBuffer);
    return workbook.worksheets[0];
}

const input: StaticWorkbookInput = {
    sheetName: "Margin by category",
    columns: [
        { header: "Date", dataType: "dateTime", formatString: "dd/MM/yyyy" },
        { header: "Category", dataType: "string" },
        { header: "Total Sales", dataType: "decimal", formatString: "#,0" },
        { header: "Margin %", dataType: "double", formatString: "0.0%" },
        { header: "Orders", dataType: "int64" },
        { header: "In Stock", dataType: "boolean" },
    ],
    rows: [
        ["2026-01-01T00:00:00", "Electronics", 4812300, 0.312, 41, true],
        ["2025-10-01", "=SUM(A1)", 884720.5, null, null, false],
    ],
};

describe("toExcelNumberFormat", () => {
    it("converts numeric format strings", () => {
        expect(toExcelNumberFormat("decimal", "#,0")).toBe("#,##0");
        expect(toExcelNumberFormat("decimal", "#,0.00")).toBe("#,##0.00");
        expect(toExcelNumberFormat("double", "0.0%")).toBe("0.0%");
        expect(toExcelNumberFormat("double", "0%")).toBe("0%");
        expect(toExcelNumberFormat("int64", "0")).toBe("0");
        expect(toExcelNumberFormat("double", "0.00")).toBe("0.00");
        expect(toExcelNumberFormat("double", "#,0.0#")).toBe("#,##0.0#");
    });

    it("quotes currency symbols and other literal text", () => {
        expect(toExcelNumberFormat("decimal", "£#,0.00")).toBe('"£"#,##0.00');
        expect(toExcelNumberFormat("decimal", "\\$#,0.00;(\\$#,0.00)")).toBe('"$"#,##0.00;("$"#,##0.00)');
        expect(toExcelNumberFormat("int64", '0 "units"')).toBe('0 "units"');
    });

    it("converts date patterns", () => {
        expect(toExcelNumberFormat("dateTime", "dd/MM/yyyy")).toBe("dd/mm/yyyy");
        expect(toExcelNumberFormat("dateTime", "dd MMM yyyy HH:mm:ss")).toBe("dd mmm yyyy hh:mm:ss");
        expect(toExcelNumberFormat("dateTime", "yy-M-d")).toBe("yy-m-d");
    });

    it("gives General for a missing or unknown format", () => {
        expect(toExcelNumberFormat("double")).toBe("General");
        expect(toExcelNumberFormat("double", "General Number")).toBe("General");
        expect(toExcelNumberFormat("dateTime", "Long Date")).toBe("General");
        expect(toExcelNumberFormat("string", "#,0")).toBe("General");
    });
});

describe("buildStaticWorkbook", () => {
    it("writes one sheet with a bold header row", async () => {
        const sheet = await reopen(await buildStaticWorkbook(input));
        expect(sheet.name).toBe("Margin by category");
        expect(sheet.rowCount).toBe(3);
        expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual(["Date", "Category", "Total Sales", "Margin %", "Orders", "In Stock"]);
        for (let c = 1; c <= 6; c++) expect(sheet.getCell(1, c).font?.bold).toBe(true);
        expect(sheet.getCell(2, 1).font?.bold).toBeFalsy();
    });

    it("keeps numbers as numbers, with the column's number format, and a percentage as its fraction", async () => {
        const sheet = await reopen(await buildStaticWorkbook(input));
        const sales = sheet.getCell(2, 3);
        expect(sales.type).toBe(ExcelJS.ValueType.Number);
        expect(sales.value).toBe(4812300);
        expect(sales.numFmt).toBe("#,##0");
        expect(sheet.getCell(3, 3).value).toBe(884720.5);

        const orders = sheet.getCell(2, 5);
        expect(orders.type).toBe(ExcelJS.ValueType.Number);
        expect(orders.value).toBe(41);
        // No format string: Excel's General.
        expect(orders.numFmt ?? "General").toBe("General");

        const margin = sheet.getCell(2, 4);
        expect(margin.type).toBe(ExcelJS.ValueType.Number);
        expect(margin.value).toBe(0.312);
        expect(margin.numFmt).toBe("0.0%");
    });

    it("stores dates as real Excel dates, on the day they were written", async () => {
        const sheet = await reopen(await buildStaticWorkbook(input));
        const first = sheet.getCell(2, 1);
        expect(first.type).toBe(ExcelJS.ValueType.Date);
        expect((first.value as Date).toISOString()).toBe("2026-01-01T00:00:00.000Z");
        expect(first.numFmt).toBe("dd/mm/yyyy");
        expect((sheet.getCell(3, 1).value as Date).toISOString()).toBe("2025-10-01T00:00:00.000Z");
    });

    it("keeps text as text, even when it looks like a formula", async () => {
        const sheet = await reopen(await buildStaticWorkbook(input));
        expect(sheet.getCell(2, 2).type).toBe(ExcelJS.ValueType.String);
        expect(sheet.getCell(3, 2).type).toBe(ExcelJS.ValueType.String);
        expect(sheet.getCell(3, 2).value).toBe("=SUM(A1)");
    });

    it("writes booleans as booleans and leaves blanks empty", async () => {
        const sheet = await reopen(await buildStaticWorkbook(input));
        expect(sheet.getCell(2, 6).type).toBe(ExcelJS.ValueType.Boolean);
        expect(sheet.getCell(3, 6).value).toBe(false);
        expect(sheet.getCell(3, 4).value).toBeNull();
        expect(sheet.getCell(3, 5).value).toBeNull();
    });

    it("gives a date column with no format string a date format, with the time when a value has one", async () => {
        const columns = [{ header: "When", dataType: "dateTime" as const }];
        const dates = await reopen(await buildStaticWorkbook({ sheetName: "Dates", columns, rows: [["2026-03-09"]] }));
        expect(dates.getCell(2, 1).numFmt).toBe("yyyy-mm-dd");

        const times = await reopen(await buildStaticWorkbook({ sheetName: "Times", columns, rows: [["2026-03-09"], ["2026-03-09T14:05:07"]] }));
        expect(times.getCell(2, 1).numFmt).toBe("yyyy-mm-dd hh:mm:ss");
        expect((times.getCell(3, 1).value as Date).toISOString()).toBe("2026-03-09T14:05:07.000Z");
    });

    it("makes columns wide enough for their formatted values", async () => {
        const sheet = await reopen(await buildStaticWorkbook(input));
        expect(sheet.getColumn(1).width).toBeGreaterThanOrEqual(12);
        expect(sheet.getColumn(3).width).toBeGreaterThanOrEqual(11);
    });

    it("writes headers only for an empty result", async () => {
        const sheet = await reopen(await buildStaticWorkbook({ ...input, rows: [] }));
        expect(sheet.rowCount).toBe(1);
        expect(sheet.getCell(1, 1).value).toBe("Date");
    });

    it("makes the sheet name one Excel accepts", async () => {
        const sheet = await reopen(await buildStaticWorkbook({ ...input, sheetName: "Sales: 2025/26 [draft] by category and region" }));
        expect(sheet.name).toBe("Sales  2025 26  draft  by categ");
        const unnamed = await reopen(await buildStaticWorkbook({ ...input, sheetName: " */ " }));
        expect(unnamed.name).toBe("Result");
    });
});
