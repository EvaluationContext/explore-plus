import ExcelJS from "exceljs";
import { isNumeric, type DataType } from "@/model/types";
import { hasTime, parseDatePattern, parseIsoDate, parseNumberFormat, valueFormatter, type DateToken, type NumberSection } from "@/results/format";
import { safeSheetName } from "./sheet-name";

export interface StaticWorkbookInput {
    readonly sheetName: string;
    readonly columns: readonly { readonly header: string; readonly dataType: DataType; readonly formatString?: string }[];
    readonly rows: readonly (readonly unknown[])[];
}

const GENERAL = "General";
const DEFAULT_DATE = "yyyy-mm-dd";
const DEFAULT_DATE_TIME = "yyyy-mm-dd hh:mm:ss";

/** Writes literal text into an Excel number format, quoting everything except the characters in `plain`. */
function excelLiteral(text: string, plain: string): string {
    let out = "";
    let quoted = "";
    const flush = () => {
        if (quoted) out += `"${quoted}"`;
        quoted = "";
    };
    for (const ch of text) {
        if (plain.includes(ch)) {
            flush();
            out += ch;
        } else if (ch === '"') {
            // A quoted run cannot hold a double quote, so it is written on its own.
            flush();
            out += '\\"';
        } else {
            quoted += ch;
        }
    }
    flush();
    return out;
}

function excelNumberSection(section: NumberSection): string {
    // An unquoted % is what makes Excel multiply by 100, as the Power BI format does.
    const plain = section.percent ? " ()-+%" : " ()-+";
    const zeros = "0".repeat(section.minIntegers);
    const integers = section.grouped ? `#,${"#".repeat(Math.max(0, 3 - section.minIntegers))}${zeros}` : zeros;
    const decimals = section.maxDecimals > 0 ? `.${"0".repeat(section.minDecimals)}${"#".repeat(section.maxDecimals - section.minDecimals)}` : "";
    return excelLiteral(section.prefix, plain) + integers + decimals + excelLiteral(section.suffix, plain);
}

function excelDateToken(token: DateToken): string {
    const repeat = (letter: string, most: number) => letter.repeat(Math.min(token.length, most));
    switch (token.kind) {
        case "literal":
            return excelLiteral(token.text, " /-:.,");
        case "year":
            return token.length <= 2 ? "yy" : "yyyy";
        case "month":
            return repeat("m", 4);
        case "day":
            return repeat("d", 4);
        case "hour24":
        case "hour":
            return repeat("h", 2);
        case "minute":
            // Excel has no separate minutes letter: it reads `mm` as minutes next to hours or seconds.
            return repeat("m", 2);
        case "second":
            return repeat("s", 2);
        case "ampm":
            return token.length === 1 ? "A/P" : "AM/PM";
    }
}

/**
 * The Excel number format for a Power BI format string, e.g. `#,0.00` -> `#,##0.00` and
 * `dd/MM/yyyy` -> `dd/mm/yyyy`. A format that is absent or not understood gives `General`.
 */
export function toExcelNumberFormat(dataType: DataType, formatString?: string): string {
    if (!formatString) return GENERAL;
    if (dataType === "dateTime") return parseDatePattern(formatString)?.map(excelDateToken).join("") ?? GENERAL;
    if (isNumeric(dataType) || dataType === "unknown") return parseNumberFormat(formatString)?.map(excelNumberSection).join(";") ?? GENERAL;
    return GENERAL;
}

type CellValue = string | number | boolean | Date | null;

function cellValue(value: unknown, dataType: DataType): CellValue {
    if (value === null || value === undefined) return null;
    if (dataType === "dateTime") {
        const date = parseIsoDate(value);
        // ExcelJS takes the serial number from the UTC fields, so this stores the date as written.
        return date ? new Date(Date.UTC(date.year, date.month - 1, date.day, date.hour, date.minute, date.second)) : String(value);
    }
    if (typeof value === "number" || typeof value === "boolean") return value;
    if (isNumeric(dataType)) {
        const parsed = typeof value === "bigint" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
        if (Number.isFinite(parsed)) return parsed;
    }
    return String(value);
}

/**
 * Builds an `.xlsx` holding a copy of the result on one sheet: a bold header row, numbers and
 * dates stored as numbers and dates, and each column formatted as the grid shows it.
 */
export async function buildStaticWorkbook(input: StaticWorkbookInput): Promise<Uint8Array> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(safeSheetName(input.sheetName));

    sheet.addRow(input.columns.map((c) => c.header)).font = { bold: true };
    for (const row of input.rows) sheet.addRow(input.columns.map((c, index) => cellValue(row[index], c.dataType)));

    input.columns.forEach((column, index) => {
        const display = valueFormatter(column.dataType, column.formatString);
        let numFmt = toExcelNumberFormat(column.dataType, column.formatString);
        let width = column.header.length;
        let anyTime = false;
        for (const row of input.rows) {
            width = Math.max(width, display(row[index]).length);
            const date = column.dataType === "dateTime" ? parseIsoDate(row[index]) : null;
            if (date && hasTime(date)) anyTime = true;
        }
        // General would show a date as its serial number, so dates always get a format.
        if (column.dataType === "dateTime" && numFmt === GENERAL) numFmt = anyTime ? DEFAULT_DATE_TIME : DEFAULT_DATE;

        // Wide enough for the longest value, so numbers and dates do not open as ####.
        sheet.getColumn(index + 1).width = Math.min(Math.max(width + 2, 10), 60);
        if (numFmt === GENERAL) return;
        // Set per cell, from row 2, so the header keeps its own style.
        for (let r = 2; r <= input.rows.length + 1; r++) sheet.getCell(r, index + 1).numFmt = numFmt;
    });

    return new Uint8Array(await workbook.xlsx.writeBuffer());
}
