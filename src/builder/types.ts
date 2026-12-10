/**
 * The builder's state. It is plain JSON: it is saved with a query, carried in exported files,
 * and is the source of truth for the DAX while a query is attached to the builder.
 */

/** An output column of the query, in order. Measures are referred to by name only. */
export type OutputItem =
    | { readonly kind: "column"; readonly table: string; readonly name: string }
    | { readonly kind: "measure"; readonly name: string };

export type FilterOperator =
    | "in"
    | "notIn"
    | "is"
    | "isNot"
    | "contains"
    | "startsWith"
    | "isBlank"
    | "isNotBlank"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "between";

/** Dates are ISO `YYYY-MM-DD` strings. `between` takes exactly two values; `isBlank` and `isNotBlank` take none. */
export type FilterValue = string | number | boolean;

export interface BuilderFilter {
    readonly table: string;
    readonly column: string;
    readonly operator: FilterOperator;
    readonly values: readonly FilterValue[];
}

/**
 * A measure defined in the query's DEFINE block.
 * `new`: exists only in this query. `override`: replaces a model measure for this query.
 * `dependency`: a model measure defined unchanged because another definition refers to it.
 */
export interface QueryMeasure {
    readonly table: string;
    readonly name: string;
    readonly expression: string;
    readonly kind: "new" | "override" | "dependency";
}

export interface SortItem {
    readonly item: OutputItem;
    readonly direction: "asc" | "desc";
}

export interface BuilderState {
    readonly items: readonly OutputItem[];
    readonly filters: readonly BuilderFilter[];
    readonly measures: readonly QueryMeasure[];
    readonly sort: readonly SortItem[];
}

export const EMPTY_BUILDER: BuilderState = { items: [], filters: [], measures: [], sort: [] };

export function sameItem(a: OutputItem, b: OutputItem): boolean {
    if (a.kind !== b.kind || a.name !== b.name) return false;
    return a.kind === "measure" || a.table === (b as { table: string }).table;
}

/** `Table[Column]` and `[Measure]` result column names back into builder items. */
export function resultColumnToItem(columnName: string): OutputItem | null {
    // A table's name cannot hold "[", but a column's or a measure's can, so the name starts at the first one.
    const open = columnName.indexOf("[");
    if (open < 0 || !columnName.endsWith("]") || columnName.length < open + 3) return null;
    const name = columnName.slice(open + 1, -1);
    if (open === 0) return { kind: "measure", name };
    return { kind: "column", table: columnName.slice(0, open).replace(/^'(.*)'$/, "$1"), name };
}
