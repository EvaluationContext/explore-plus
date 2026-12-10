import type { BuilderFilter, BuilderState, FilterOperator, FilterValue, OutputItem, QueryMeasure, SortItem } from "./types";

const OPERATORS: ReadonlySet<string> = new Set<FilterOperator>(["in", "notIn", "is", "isNot", "contains", "startsWith", "isBlank", "isNotBlank", "gt", "gte", "lt", "lte", "between"]);
const MEASURE_KINDS: ReadonlySet<string> = new Set<QueryMeasure["kind"]>(["new", "override", "dependency"]);

// Far above anything the builder produces, and small enough that a crafted file cannot tie the app up.
const MAX_ENTRIES = 1_000;
const MAX_FILTER_VALUES = 10_000;
const MAX_NAME_LENGTH = 1_000;
const MAX_TEXT_LENGTH = 100_000;

type Reader<T> = (value: unknown) => T | null;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isName(value: unknown): value is string {
    return typeof value === "string" && value.length <= MAX_NAME_LENGTH;
}

function isFilterValue(value: unknown): value is FilterValue {
    if (typeof value === "string") return value.length <= MAX_TEXT_LENGTH;
    return typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
}

/** Every entry read, or null when the value is not a list, is too long or has an entry that cannot be read. */
function readList<T>(value: unknown, read: Reader<T>, max = MAX_ENTRIES): T[] | null {
    if (!Array.isArray(value) || value.length > max) return null;
    const entries: T[] = [];
    for (const entry of value) {
        const item = read(entry);
        if (item === null) return null;
        entries.push(item);
    }
    return entries;
}

const readItem: Reader<OutputItem> = (value) => {
    if (!isRecord(value) || !isName(value.name)) return null;
    if (value.kind === "measure") return { kind: "measure", name: value.name };
    return value.kind === "column" && isName(value.table) ? { kind: "column", table: value.table, name: value.name } : null;
};

const readFilter: Reader<BuilderFilter> = (value) => {
    if (!isRecord(value) || !isName(value.table) || !isName(value.column)) return null;
    if (typeof value.operator !== "string" || !OPERATORS.has(value.operator)) return null;
    const values = readList(value.values, (entry) => (isFilterValue(entry) ? entry : null), MAX_FILTER_VALUES);
    return values && { table: value.table, column: value.column, operator: value.operator as FilterOperator, values };
};

const readMeasure: Reader<QueryMeasure> = (value) => {
    if (!isRecord(value) || !isName(value.table) || !isName(value.name)) return null;
    if (typeof value.expression !== "string" || value.expression.length > MAX_TEXT_LENGTH) return null;
    if (typeof value.kind !== "string" || !MEASURE_KINDS.has(value.kind)) return null;
    return { table: value.table, name: value.name, expression: value.expression, kind: value.kind as QueryMeasure["kind"] };
};

const readSort: Reader<SortItem> = (value) => {
    if (!isRecord(value) || (value.direction !== "asc" && value.direction !== "desc")) return null;
    const item = readItem(value.item);
    return item && { item, direction: value.direction };
};

/**
 * Reads builder state that came from outside the app, such as a file someone was sent.
 * Returns null unless every entry has the shape the builder expects; keys it does not know are dropped.
 */
export function readBuilderState(value: unknown): BuilderState | null {
    if (!isRecord(value)) return null;
    const items = readList(value.items, readItem);
    const filters = readList(value.filters, readFilter);
    const measures = readList(value.measures, readMeasure);
    const sort = readList(value.sort, readSort);
    return items && filters && measures && sort ? { items, filters, measures, sort } : null;
}
