import { isNumeric, type DataType, type ModelMetadata, type ModelTable } from "@/model/types";
import { findModelMeasure } from "./define";
import { columnDataType, ISO_DATE, operatorsFor } from "./generate";
import { normalizeDax } from "./tokenizer";
import { sameItem, type BuilderFilter, type BuilderState, type FilterOperator, type FilterValue, type OutputItem, type QueryMeasure, type SortItem } from "./types";

/** Pure edits to builder state, kept out of the components so they can be tested without a browser. */

/** `Table[Column]` for a column, as result columns are named, and the bare name for a measure. */
export function itemLabel(item: OutputItem): string {
    return item.kind === "column" ? `${item.table}[${item.name}]` : item.name;
}

/** Columns sit ahead of measures in the output, so an item only ever changes places with one of its own kind. */
export function canMove(items: readonly OutputItem[], from: number, to: number): boolean {
    return from !== to && !!items[from] && !!items[to] && items[from].kind === items[to].kind;
}

/** Moves the item at `from` to position `to`. No change when the two are not the same kind. */
export function moveItem(items: readonly OutputItem[], from: number, to: number): readonly OutputItem[] {
    return canMove(items, from, to) ? moved(items, from, to) : items;
}

export function moved<T>(list: readonly T[], from: number, to: number): T[] {
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}

/** Removes an output item and any sort on it, which would otherwise be left behind. */
export function removeItem(builder: BuilderState, item: OutputItem): BuilderState {
    return {
        ...builder,
        items: builder.items.filter((existing) => !sameItem(existing, item)),
        sort: builder.sort.filter((sort) => !sameItem(sort.item, item)),
    };
}

/** Output items that have no sort yet, in output order. */
export function unsortedItems(builder: BuilderState): OutputItem[] {
    return builder.items.filter((item) => !builder.sort.some((sort) => sameItem(sort.item, item)));
}

export function setSortDirection(sort: readonly SortItem[], index: number, direction: SortItem["direction"]): SortItem[] {
    return sort.map((existing, i) => (i === index ? { ...existing, direction } : existing));
}

/**
 * What a definition is to the model. The measure editor and the parser both decide it here,
 * so a query keeps the same kinds after a round trip through the editor.
 */
export function measureKind(metadata: ModelMetadata, name: string, expression: string): QueryMeasure["kind"] {
    const model = findModelMeasure(metadata, name);
    if (!model) return "new";
    return model.expression !== undefined && normalizeDax(model.expression) === normalizeDax(expression) ? "dependency" : "override";
}

/** Adds the definition, or replaces the query's definition of the same name in place. */
export function upsertMeasure(builder: BuilderState, measure: QueryMeasure, addToOutput: boolean): BuilderState {
    const exists = builder.measures.some((m) => m.name === measure.name);
    const measures = exists ? builder.measures.map((m) => (m.name === measure.name ? measure : m)) : [...builder.measures, measure];
    const item: OutputItem = { kind: "measure", name: measure.name };
    const inOutput = builder.items.some((existing) => sameItem(existing, item));
    return { ...builder, measures, items: addToOutput && !inOutput ? [...builder.items, item] : builder.items };
}

/**
 * Removes a query definition. A measure the model does not have stops existing with its definition,
 * so it is taken out of the output and the sort as well; a model measure goes back to the model's own.
 */
export function removeMeasure(builder: BuilderState, name: string, metadata: ModelMetadata): BuilderState {
    const without = { ...builder, measures: builder.measures.filter((m) => m.name !== name) };
    return findModelMeasure(metadata, name) ? without : removeItem(without, { kind: "measure", name });
}

/** Adds a field to the output unless it is already there. Unlike a tick, this never takes one out. */
export function addItem(builder: BuilderState, item: OutputItem): BuilderState {
    return builder.items.some((existing) => sameItem(existing, item)) ? builder : { ...builder, items: [...builder.items, item] };
}

/** Adds an empty filter on a column, starting on the first operator its type offers. */
export function addFilter(builder: BuilderState, metadata: ModelMetadata, table: string, column: string): BuilderState {
    const operator = operatorsFor(columnDataType(metadata, table, column))[0];
    return { ...builder, filters: [...builder.filters, { table, column, operator, values: [] }] };
}

export const OPERATOR_LABELS: Readonly<Record<FilterOperator, string>> = {
    in: "In",
    notIn: "Not in",
    is: "Is",
    isNot: "Is not",
    contains: "Contains",
    startsWith: "Starts with",
    isBlank: "Is blank",
    isNotBlank: "Is not blank",
    gt: "Greater than",
    gte: "Greater than or equal to",
    lt: "Less than",
    lte: "Less than or equal to",
    between: "Between",
};

/** How many values the operator takes: none, one, two, or a list. */
export function valueShape(operator: FilterOperator): "none" | "one" | "two" | "list" {
    if (operator === "isBlank" || operator === "isNotBlank") return "none";
    if (operator === "in" || operator === "notIn") return "list";
    return operator === "between" ? "two" : "one";
}

/** A filter keeps as many of its values as its new operator can take. */
export function withOperator(filter: BuilderFilter, operator: FilterOperator): BuilderFilter {
    const keep = { none: 0, one: 1, two: 2, list: Infinity }[valueShape(operator)];
    return { ...filter, operator, values: filter.values.slice(0, keep) };
}

/**
 * One typed entry as the value the builder stores: a number for a numeric column, an ISO date for a
 * date column, a boolean for a boolean column, and the text itself otherwise. Null when the entry is
 * empty or is not a value of the column's type.
 */
export function parseValue(text: string, dataType: DataType): FilterValue | null {
    if (dataType === "string" || dataType === "unknown") return text === "" ? null : text;
    const trimmed = text.trim();
    if (trimmed === "") return null;
    if (isNumeric(dataType)) {
        const number = Number(trimmed);
        return Number.isFinite(number) ? number : null;
    }
    if (dataType === "dateTime") {
        const date = ISO_DATE.exec(trimmed);
        // Checked against the calendar too, so 2026-02-31 is not passed on to the model.
        if (!date) return null;
        const utc = new Date(Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])));
        return utc.getUTCFullYear() === Number(date[1]) && utc.getUTCDate() === Number(date[3]) ? trimmed : null;
    }
    const lower = trimmed.toLowerCase();
    return lower === "true" ? true : lower === "false" ? false : null;
}

/** A list typed one value per line. Blank lines are skipped; `rejected` holds the lines that are not values of the column's type. */
export function parseList(text: string, dataType: DataType): { values: FilterValue[]; rejected: string[] } {
    const values: FilterValue[] = [];
    const rejected: string[] = [];
    for (const line of text.split(/\r?\n/)) {
        const entry = line.trim();
        if (entry === "") continue;
        const value = parseValue(entry, dataType);
        if (value === null) rejected.push(entry);
        else values.push(value);
    }
    return { values, rejected };
}

export function formatValue(value: FilterValue | undefined): string {
    return value === undefined ? "" : String(value);
}

export function sameValues(a: readonly FilterValue[], b: readonly FilterValue[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * The tables and fields whose name contains the text, ignoring case. A table whose own name matches
 * keeps all its fields; any other table keeps only the fields that match, and is dropped when none do.
 */
export function searchTables(tables: readonly ModelTable[], text: string): readonly ModelTable[] {
    const needle = text.trim().toLowerCase();
    if (needle === "") return tables;
    const has = (name: string) => name.toLowerCase().includes(needle);
    return tables.flatMap((table) => {
        if (has(table.name)) return [table];
        const columns = table.columns.filter((column) => has(column.name));
        const measures = table.measures.filter((measure) => has(measure.name));
        return columns.length + measures.length > 0 ? [{ ...table, columns, measures }] : [];
    });
}
