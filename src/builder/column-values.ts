import type { DataType, QueryResult } from "@/model/types";
import { parseValue } from "./builder-edits";
import { columnRef, containsLiteral } from "./tokenizer";
import type { FilterValue } from "./types";

/** The value list of an In or Not in filter: the query that asks the model for a column's values, and its result as filter values. */

/** How many values the list holds. The query asks for one more, which is how a longer column is told apart. */
export const VALUE_LIST_LIMIT = 200;

export interface ColumnValues {
    readonly values: readonly FilterValue[];
    /** True when the column has more values than the list holds. */
    readonly truncated: boolean;
}

/** Only text is searched by the model. Other columns are searched among the values already loaded. */
export function searchesModel(dataType: DataType): boolean {
    return dataType === "string";
}

/**
 * The query for a column's first values in ascending order. With `search`, which is for text columns only,
 * the values are the ones that contain it. Blanks are left out: a blank is filtered with Is blank, not picked.
 */
export function columnValuesQuery(table: string, column: string, search = ""): string {
    const ref = columnRef(table, column);
    const keep = search === "" ? `NOT ISBLANK ( ${ref} )` : `CONTAINSSTRING ( ${ref}, ${containsLiteral(search)} )`;
    return `EVALUATE TOPN ( ${VALUE_LIST_LIMIT + 1}, FILTER ( VALUES ( ${ref} ), ${keep} ), ${ref}, ASC ) ORDER BY ${ref}`;
}

function toFilterValue(cell: unknown, dataType: DataType): FilterValue | null {
    if (cell === null || cell === undefined) return null;
    // A result gives a date as a date-time; the builder holds the date alone.
    if (dataType === "dateTime") return parseValue(String(cell).slice(0, 10), dataType);
    if (dataType === "unknown" && (typeof cell === "number" || typeof cell === "boolean")) return cell;
    return parseValue(String(cell), dataType);
}

/** The result of `columnValuesQuery` as values of the column's type, in the result's order. */
export function readColumnValues(result: QueryResult, dataType: DataType): ColumnValues {
    const values: FilterValue[] = [];
    for (const row of result.rows.slice(0, VALUE_LIST_LIMIT)) {
        const value = toFilterValue(row[0], dataType);
        // Two times on one day are one date to the builder, so a value is listed once.
        if (value !== null && !values.includes(value)) values.push(value);
    }
    return { values, truncated: result.rows.length > VALUE_LIST_LIMIT };
}
