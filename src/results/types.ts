/**
 * Every type the visual can draw, in the order they are offered. `column` and `bar` are the clustered charts.
 * A saved query can name another, such as the matrix that was removed.
 */
export const VISUAL_TYPES = ["stackedColumn", "column", "stackedBar", "bar", "line"] as const;

/** How the result of a query is shown. Saved with the query. */
export type VisualType = (typeof VISUAL_TYPES)[number];

export interface VisualSettings {
    readonly showTable: boolean;
    readonly showVisual: boolean;
    readonly type: VisualType;
    /** Result column names. `axis` and `legend` are null when not mapped. */
    readonly axis: string | null;
    readonly legend: string | null;
    readonly values: readonly string[];
}

/** In-place sort and filter over the rows already returned. Not saved with the query. */
export interface GridSort {
    readonly column: string;
    readonly direction: "asc" | "desc";
}

export interface GridFilter {
    readonly column: string;
    /** Values to hide, compared by their displayed text. */
    readonly excluded: readonly string[];
}

export interface GridView {
    readonly sort: GridSort | null;
    readonly filters: readonly GridFilter[];
}

export const EMPTY_GRID_VIEW: GridView = { sort: null, filters: [] };
