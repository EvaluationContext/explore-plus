import { parseIsoDate, valueFormatter } from "@/results/format";

function cell(text: string): string {
    // Excel reads a quoted cell as one value, so tabs and line breaks inside it do not split it.
    return /["\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Tab-separated text with a header row, which Excel pastes as one cell per value. */
export function toClipboardText(columns: readonly string[], rows: readonly (readonly string[])[]): string {
    return [columns, ...rows].map((row) => row.map(cell).join("\t")).join("\r\n");
}

/**
 * Excel evaluates pasted text that starts like a formula, and a model's data and names can hold such text.
 * A leading apostrophe tells Excel to keep the cell as text; Excel does not show it in the cell.
 * Text that is only a number is left alone, so it still pastes as a number.
 */
export function guardFormula(text: string): string {
    if (!/^[=+\-@\t\r]/.test(text) || /^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text)) return text;
    return `'${text}`;
}

const isoDate = valueFormatter("dateTime");

/**
 * The text of a value as Excel should read it back: numbers without thousands separators,
 * dates as ISO dates (with the time only when there is one), a blank as an empty cell,
 * and text that starts like a formula marked as text.
 */
export function rawCellText(value: unknown): string {
    if (value === null || value === undefined) return "";
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    if (parseIsoDate(value)) return isoDate(value);
    return typeof value === "string" ? guardFormula(value) : String(value);
}
