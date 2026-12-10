import { isNumeric, type DataType, type ModelMetadata, type ResultColumn } from "@/model/types";

export interface ModelObjectMatch {
    /** The header to show: the measure or column name, or the raw result name when unmatched. */
    readonly label: string;
    readonly formatString?: string;
    readonly kind: "column" | "measure" | "none";
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Finds the model object a result column came from. Power BI names a result column
 * `[Measure]` for a measure and `Table[Column]` for a column.
 */
export function matchModelObject(columnName: string, metadata: ModelMetadata | null): ModelObjectMatch {
    const none: ModelObjectMatch = { label: columnName, kind: "none" };
    const open = columnName.indexOf("[");
    if (!metadata || open < 0 || !columnName.endsWith("]")) return none;
    const name = columnName.slice(open + 1, -1);

    if (open === 0) {
        for (const table of metadata.tables) {
            const measure = table.measures.find((m) => sameName(m.name, name));
            if (measure) return matched("measure", measure);
        }
        return none;
    }

    const tableName = columnName.slice(0, open).replace(/^'(.*)'$/, "$1");
    const column = metadata.tables.find((t) => sameName(t.name, tableName))?.columns.find((c) => sameName(c.name, name));
    return column ? matched("column", column) : none;
}

function matched(kind: "column" | "measure", object: { name: string; formatString?: string }): ModelObjectMatch {
    return { label: object.name, kind, ...(object.formatString ? { formatString: object.formatString } : {}) };
}

/** One `;`-separated section of a numeric format string, e.g. `£#,0.00`. */
export interface NumberSection {
    /** Literal text around the digits. An unescaped `%` is kept here in place. */
    readonly prefix: string;
    readonly suffix: string;
    readonly grouped: boolean;
    readonly minIntegers: number;
    readonly minDecimals: number;
    readonly maxDecimals: number;
    readonly percent: boolean;
}

/** A double carries 17 significant digits. A format asking for many more decimals than that is not shown as written. */
const MAX_DECIMALS = 20;

function parseNumberSection(text: string): NumberSection | null {
    let prefix = "";
    let body = "";
    let suffix = "";
    let percent = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        let literal: string;
        if (ch === "\\") {
            literal = text[++i] ?? "";
        } else if (ch === '"') {
            const end = text.indexOf('"', i + 1);
            if (end < 0) return null;
            literal = text.slice(i + 1, end);
            i = end;
        } else if ("#0,.".includes(ch)) {
            if (suffix) return null;
            body += ch;
            continue;
        } else if (/[a-z]/i.test(ch)) {
            // Bare letters mean a date pattern or a named format such as "General Number".
            return null;
        } else {
            if (ch === "%") percent = true;
            literal = ch;
        }
        if (body) suffix += literal;
        else prefix += literal;
    }
    const digits = /^([#,]*)(0+|#)(?:\.(0*)(#*))?$/.exec(body);
    if (!digits) return null;
    const minDecimals = digits[3]?.length ?? 0;
    const maxDecimals = minDecimals + (digits[4]?.length ?? 0);
    // Number.toFixed throws above 100 decimals, and the format string comes from the model.
    if (maxDecimals > MAX_DECIMALS) return null;
    return {
        prefix,
        suffix,
        grouped: digits[1].includes(","),
        minIntegers: Math.max(1, digits[2].replace(/#/g, "").length),
        minDecimals,
        maxDecimals,
        percent,
    };
}

/**
 * Parses a numeric format string into its positive, negative and zero sections.
 * Returns null when it is not one of the patterns this formatter understands.
 */
export function parseNumberFormat(formatString: string): NumberSection[] | null {
    const parts = formatString.split(";");
    if (parts.length > 3) return null;
    const sections: NumberSection[] = [];
    for (const part of parts) {
        const section = parseNumberSection(part);
        if (!section) return null;
        sections.push(section);
    }
    return sections;
}

function roundedDigits(abs: number, section: NumberSection): string {
    const shift = section.maxDecimals + (section.percent ? 2 : 0);
    // Moving the decimal point in text avoids binary artefacts such as 1.005 * 100 = 100.49999999999999.
    const shifted = Number(`${abs}e${shift}`);
    const scaled = Number.isNaN(shifted) ? abs * 10 ** shift : shifted;
    const [whole, fraction = ""] = (Math.round(scaled) / 10 ** section.maxDecimals).toFixed(section.maxDecimals).split(".");

    let decimals = fraction;
    while (decimals.length > section.minDecimals && decimals.endsWith("0")) decimals = decimals.slice(0, -1);
    let integers = whole.padStart(section.minIntegers, "0");
    if (section.grouped) integers = integers.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return decimals ? `${integers}.${decimals}` : integers;
}

function formatNumber(value: number, sections: readonly NumberSection[]): string {
    if (!Number.isFinite(value) || Math.abs(value) >= 1e21) return String(value);
    const negative = value < 0;
    let section = negative && sections[1] ? sections[1] : sections[0];
    let digits = roundedDigits(Math.abs(value), section);
    const isZero = !/[1-9]/.test(digits);
    if (isZero && sections[2]) {
        section = sections[2];
        digits = roundedDigits(0, section);
    }
    // A negative section carries its own sign or brackets, and a value that rounds to zero shows none.
    const sign = negative && !isZero && section === sections[0] ? "-" : "";
    return sign + section.prefix + digits + section.suffix;
}

/** A date and time as written, with no time zone applied. */
export interface DateParts {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Reads an ISO date (`YYYY-MM-DD`) or date-time string. The clock time is taken as written and
 * any offset is ignored, because model dates have no time zone. Returns null for anything else.
 */
export function parseIsoDate(value: unknown): DateParts | null {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        return {
            year: value.getUTCFullYear(),
            month: value.getUTCMonth() + 1,
            day: value.getUTCDate(),
            hour: value.getUTCHours(),
            minute: value.getUTCMinutes(),
            second: value.getUTCSeconds(),
        };
    }
    if (typeof value !== "string") return null;
    const match = ISO_DATE.exec(value.trim());
    if (!match) return null;
    const [year, month, day, hour, minute, second] = match.slice(1).map((part) => Number(part ?? 0));
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
    return { year, month, day, hour, minute, second };
}

export function hasTime(date: DateParts): boolean {
    return date.hour !== 0 || date.minute !== 0 || date.second !== 0;
}

export type DateTokenKind = "literal" | "year" | "month" | "day" | "hour24" | "hour" | "minute" | "second" | "ampm";

export interface DateToken {
    readonly kind: DateTokenKind;
    /** How many times the pattern letter was repeated, e.g. 3 for `MMM`. Unused for literals. */
    readonly length: number;
    readonly text: string;
}

const DATE_LETTERS: Readonly<Record<string, DateTokenKind>> = {
    y: "year",
    M: "month",
    m: "month",
    d: "day",
    H: "hour24",
    h: "hour",
    n: "minute",
    s: "second",
    t: "ampm",
};

/**
 * Parses a date pattern such as `dd/MM/yyyy HH:mm:ss`. `MM` is always the month. Lower-case
 * `mm` is minutes when it follows the hour or precedes the seconds and the month otherwise,
 * which is the rule Power BI applies and lets `dd/mm/yyyy` and `HH:mm` both work.
 * Returns null when the text is not a date pattern.
 */
export function parseDatePattern(formatString: string): DateToken[] | null {
    const tokens: DateToken[] = [];
    const literal = (text: string) => tokens.push({ kind: "literal", length: 0, text });
    let i = 0;
    while (i < formatString.length) {
        const ch = formatString[i];
        if (ch === "\\") {
            literal(formatString[i + 1] ?? "");
            i += 2;
        } else if (ch === '"' || ch === "'") {
            const end = formatString.indexOf(ch, i + 1);
            if (end < 0) return null;
            literal(formatString.slice(i + 1, end));
            i = end + 1;
        } else if (formatString.startsWith("AM/PM", i)) {
            tokens.push({ kind: "ampm", length: 2, text: "AM/PM" });
            i += 5;
        } else if (ch in DATE_LETTERS) {
            let length = 1;
            while (formatString[i + length] === ch) length++;
            tokens.push({ kind: DATE_LETTERS[ch], length, text: ch.repeat(length) });
            i += length;
        } else if (/[a-z]/i.test(ch)) {
            return null;
        } else {
            literal(ch);
            i++;
        }
    }

    const fields = tokens.filter((t) => t.kind !== "literal");
    if (fields.length === 0) return null;
    return tokens.map((token) => {
        if (token.kind !== "month" || token.text[0] !== "m" || token.length > 2) return token;
        const at = fields.indexOf(token);
        const previous = fields[at - 1]?.kind;
        const isMinute = previous === "hour" || previous === "hour24" || fields[at + 1]?.kind === "second";
        return isMinute ? { ...token, kind: "minute" as const } : token;
    });
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const pad = (value: number, length: number) => String(value).padStart(length, "0");

function formatDate(date: DateParts, tokens: readonly DateToken[]): string {
    const twelveHour = tokens.some((t) => t.kind === "ampm");
    const digits = (value: number, token: DateToken) => pad(value, Math.min(token.length, 2));
    return tokens
        .map((token) => {
            switch (token.kind) {
                case "literal":
                    return token.text;
                case "year":
                    return token.length <= 2 ? pad(date.year % 100, 2) : pad(date.year, 4);
                case "month":
                    if (token.length <= 2) return digits(date.month, token);
                    return token.length === 3 ? MONTHS[date.month - 1].slice(0, 3) : MONTHS[date.month - 1];
                case "day": {
                    if (token.length <= 2) return digits(date.day, token);
                    const weekday = WEEKDAYS[new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()];
                    return token.length === 3 ? weekday.slice(0, 3) : weekday;
                }
                case "hour24":
                    return digits(date.hour, token);
                case "hour":
                    return digits(twelveHour ? date.hour % 12 || 12 : date.hour, token);
                case "minute":
                    return digits(date.minute, token);
                case "second":
                    return digits(date.second, token);
                case "ampm": {
                    const half = date.hour < 12 ? "AM" : "PM";
                    return token.length === 1 ? half[0] : half;
                }
            }
        })
        .join("");
}

const DEFAULT_INTEGER = parseNumberFormat("#,0")!;
const DEFAULT_DECIMAL = parseNumberFormat("#,0.##")!;
const DEFAULT_DATE = parseDatePattern("yyyy-MM-dd")!;
const DEFAULT_DATE_TIME = parseDatePattern("yyyy-MM-dd HH:mm:ss")!;

function toNumber(value: unknown): number | null {
    if (typeof value === "number") return value;
    if (typeof value === "bigint") return Number(value);
    if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
    return null;
}

const booleanText = (value: boolean) => (value ? "True" : "False");

/**
 * Builds the display function for one data type and Power BI format string. The format string
 * is parsed once here; one that is not understood gives the default form for the data type.
 * Output never depends on the machine's locale: comma thousands, dot decimal, English names.
 */
export function valueFormatter(dataType: DataType, formatString?: string): (value: unknown) => string {
    const numberFormat = formatString ? parseNumberFormat(formatString) : null;
    const datePattern = formatString ? parseDatePattern(formatString) : null;

    const number = (value: number, fallback: readonly NumberSection[]) => formatNumber(value, numberFormat ?? fallback);
    const date = (parts: DateParts) => formatDate(parts, datePattern ?? (hasTime(parts) ? DEFAULT_DATE_TIME : DEFAULT_DATE));

    return (value) => {
        if (value === null || value === undefined) return "";
        if (dataType === "dateTime") {
            const parts = parseIsoDate(value);
            return parts ? date(parts) : String(value);
        }
        if (isNumeric(dataType)) {
            const parsed = toNumber(value);
            return parsed === null ? String(value) : number(parsed, dataType === "int64" ? DEFAULT_INTEGER : DEFAULT_DECIMAL);
        }
        if (typeof value === "boolean") return booleanText(value);
        if (dataType === "unknown" && typeof value === "number") return number(value, DEFAULT_DECIMAL);
        return String(value);
    };
}

/** Displays one value. Null and undefined (a blank) give an empty string. */
export function formatValue(value: unknown, dataType: DataType, formatString?: string): string {
    return valueFormatter(dataType, formatString)(value);
}

/** The display function for a result column, using the format string of the model object it came from. */
export function columnFormatter(column: ResultColumn, metadata: ModelMetadata | null): (value: unknown) => string {
    return valueFormatter(column.dataType, matchModelObject(column.name, metadata).formatString);
}
