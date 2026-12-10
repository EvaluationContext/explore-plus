import type { BuilderFilter, BuilderState, OutputItem } from "@/builder/types";
import type { DataType, ModelMetadata, QueryResult, ResultColumn } from "../types";
import type { ModelFixture } from "./types";

type FixtureRow = Readonly<Record<string, unknown>>;
type ColumnItem = Extract<OutputItem, { kind: "column" }>;
type MeasureItem = Extract<OutputItem, { kind: "measure" }>;

/** Result column names as Power BI returns them: `Table[Column]` unquoted, `[Measure]` for measures. */
function resultName(item: OutputItem): string {
    return item.kind === "column" ? `${item.table}[${item.name}]` : `[${item.name}]`;
}

function isBlank(value: unknown): boolean {
    return value === null || value === undefined || value === "";
}

function asNumber(value: unknown): number | null {
    if (typeof value === "number") return value;
    if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
    return null;
}

/**
 * Orders two non-blank values as DAX does: numbers numerically, text ignoring case.
 * ISO dates order correctly as text, so they need no case of their own.
 */
function compare(a: unknown, b: unknown): number {
    if (typeof a === "number" || typeof b === "number") {
        const x = asNumber(a);
        const y = asNumber(b);
        if (x !== null && y !== null) return x - y;
    }
    const x = String(a).toLowerCase();
    const y = String(b).toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
}

/** Blanks sort before everything else, as they do in DAX. */
function compareWithBlanks(a: unknown, b: unknown): number {
    if (isBlank(a) || isBlank(b)) return Number(isBlank(b)) - Number(isBlank(a));
    return compare(a, b);
}

function valuesNeeded(operator: BuilderFilter["operator"]): number {
    if (operator === "isBlank" || operator === "isNotBlank") return 0;
    return operator === "between" ? 2 : 1;
}

function matches(filter: BuilderFilter, row: FixtureRow): boolean {
    // A filter still being filled in (no value yet) restricts nothing.
    if (filter.values.length < valuesNeeded(filter.operator)) return true;

    const cell = row[filter.column];
    const blank = isBlank(cell);
    const [first, second] = filter.values;
    const text = String(cell).toLowerCase();
    const equalsCell = (value: unknown): boolean => !blank && compare(cell, value) === 0;

    switch (filter.operator) {
        case "in":
            return filter.values.some(equalsCell);
        case "notIn":
            return !filter.values.some(equalsCell);
        case "is":
            return equalsCell(first);
        case "isNot":
            return !equalsCell(first);
        case "contains":
            return !blank && text.includes(String(first).toLowerCase());
        case "startsWith":
            return !blank && text.startsWith(String(first).toLowerCase());
        case "isBlank":
            return blank;
        case "isNotBlank":
            return !blank;
        case "gt":
            return !blank && compare(cell, first) > 0;
        case "gte":
            return !blank && compare(cell, first) >= 0;
        case "lt":
            return !blank && compare(cell, first) < 0;
        case "lte":
            return !blank && compare(cell, first) <= 0;
        case "between":
            return !blank && compare(cell, first) >= 0 && compare(cell, second) <= 0;
    }
}

/** The distinct combinations of `columns` in `rows`, in the order they first appear. */
function distinctValues(rows: readonly FixtureRow[], columns: readonly ColumnItem[]): unknown[][] {
    const seen = new Set<string>();
    const distinct: unknown[][] = [];
    for (const row of rows) {
        const values = columns.map((column) => row[column.name] ?? null);
        const key = JSON.stringify(values);
        if (seen.has(key)) continue;
        seen.add(key);
        distinct.push(values);
    }
    return distinct;
}

/** FNV-1a with a final mixing step, so keys that differ by one character give unrelated results. Returns [0, 1). */
function hashFraction(key: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) {
        hash ^= key.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    hash ^= hash >>> 16;
    hash = Math.imul(hash, 0x85ebca6b);
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0xc2b2ae35);
    hash ^= hash >>> 16;
    return (hash >>> 0) / 0x100000000;
}

function measureValue(fraction: number, dataType: DataType, formatString: string | undefined): number {
    if (formatString?.includes("%")) return Math.round(fraction * 1000) / 1000;
    if (dataType === "int64") return 1 + Math.floor(fraction * 10_000);
    return Math.round((1_000 + fraction * 4_999_000) * 100) / 100;
}

/**
 * Makes plausible rows for a builder-shaped query without evaluating any DAX.
 * Group-by columns come first, then measures, as SUMMARIZECOLUMNS returns them.
 * Relationships are not followed: columns of different tables are cross-joined,
 * and a filter only restricts the rows of its own table.
 */
export function synthesizeResult(state: BuilderState, fixture: ModelFixture, metadata: ModelMetadata): QueryResult {
    const columns = state.items.filter((item): item is ColumnItem => item.kind === "column");
    const measures = state.items.filter((item): item is MeasureItem => item.kind === "measure");
    if (columns.length === 0 && measures.length === 0) return { columns: [], rows: [] };

    const columnType = (item: ColumnItem): DataType => {
        // Fall back to the fixture so a column the viewer cannot see still gets its real type.
        for (const tables of [metadata.tables, fixture.tables]) {
            const found = tables.find((t) => t.name === item.table)?.columns.find((c) => c.name === item.name);
            if (found) return found.dataType;
        }
        return "unknown";
    };
    const modelMeasures = new Map(metadata.tables.flatMap((t) => t.measures).map((m) => [m.name, m]));
    // A measure that exists only in the query has no model type or format, so it is a plain double.
    const measureInfo = measures.map((item) => ({
        name: item.name,
        dataType: modelMeasures.get(item.name)?.dataType ?? ("double" as DataType),
        formatString: modelMeasures.get(item.name)?.formatString,
    }));

    let groups: unknown[][] = [new Array<unknown>(columns.length).fill(null)];
    for (const table of new Set(columns.map((column) => column.table))) {
        const positions = columns.flatMap((column, index) => (column.table === table ? [index] : []));
        const filters = state.filters.filter((filter) => filter.table === table);
        const rows = (fixture.rows[table] ?? []).filter((row) => filters.every((filter) => matches(filter, row)));
        const distinct = distinctValues(rows, positions.map((index) => columns[index]));
        groups = groups.flatMap((group) =>
            distinct.map((values) => {
                const next = [...group];
                positions.forEach((position, i) => {
                    next[position] = values[i];
                });
                return next;
            }),
        );
    }

    const columnNames = columns.map(resultName);
    const rows = groups.map((group) => {
        // Keyed by column name and sorted, so reordering the columns of a query does not change its numbers.
        const groupKey = group.map((value, index) => `${columnNames[index]}=${JSON.stringify(value)}`).sort();
        const values = measureInfo.map((m) => measureValue(hashFraction(JSON.stringify([m.name, ...groupKey])), m.dataType, m.formatString));
        return [...group, ...values];
    });

    const resultColumns: ResultColumn[] = [
        ...columns.map((item) => ({ name: resultName(item), dataType: columnType(item) })),
        ...measureInfo.map((m) => ({ name: `[${m.name}]`, dataType: m.dataType })),
    ];

    // ORDER BY can only name a column of the result, so a sort on anything else is dropped.
    const sortKeys = state.sort.flatMap((sort) => {
        const index = resultColumns.findIndex((column) => column.name === resultName(sort.item));
        return index < 0 ? [] : [{ index, sign: sort.direction === "desc" ? -1 : 1 }];
    });
    if (sortKeys.length > 0) {
        rows.sort((a, b) => {
            for (const { index, sign } of sortKeys) {
                const order = compareWithBlanks(a[index], b[index]);
                if (order !== 0) return order * sign;
            }
            return 0;
        });
    }

    return { columns: resultColumns, rows };
}
