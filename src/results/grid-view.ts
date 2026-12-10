import type { QueryResult } from "@/model/types";
import type { GridView } from "./types";

type Format = (value: unknown) => string;

const plainText: Format = (value) => (value === null || value === undefined ? "" : String(value));

function compareRaw(a: unknown, b: unknown): number {
    if (typeof a === "number" && typeof b === "number") return a - b;
    if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
    return String(a).localeCompare(String(b), "en");
}

const isBlank = (value: unknown) => value === null || value === undefined;

/**
 * Applies the in-place filters and sort to the rows already returned. Filters compare the
 * displayed text; the sort compares the raw values, with blanks last in both directions.
 * `totalRows` is the number of rows returned by the query, before filtering.
 */
export function applyGridView(result: QueryResult, view: GridView, formatters: readonly Format[]): { rows: (readonly unknown[])[]; totalRows: number } {
    const indexOf = (name: string) => result.columns.findIndex((c) => c.name === name);

    let rows = [...result.rows];
    for (const filter of view.filters) {
        const index = indexOf(filter.column);
        if (index < 0 || filter.excluded.length === 0) continue;
        const excluded = new Set(filter.excluded);
        const format = formatters[index] ?? plainText;
        rows = rows.filter((row) => !excluded.has(format(row[index])));
    }

    const sortIndex = view.sort ? indexOf(view.sort.column) : -1;
    if (view.sort && sortIndex >= 0) {
        const direction = view.sort.direction === "desc" ? -1 : 1;
        // The direction is applied inside the comparison, not by reversing, so equal rows keep their order.
        rows.sort((left, right) => {
            const a = left[sortIndex];
            const b = right[sortIndex];
            if (isBlank(a) || isBlank(b)) return Number(isBlank(a)) - Number(isBlank(b));
            return direction * compareRaw(a, b);
        });
    }

    return { rows, totalRows: result.rows.length };
}
