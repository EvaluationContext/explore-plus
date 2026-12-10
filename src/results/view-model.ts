import { resultColumnToItem, type BuilderFilter, type FilterValue, type SortItem } from "@/builder/types";
import { isNumeric, type DataType, type ModelMetadata, type QueryResult, type ResultColumn } from "@/model/types";
import { columnFormatter, hasTime, matchModelObject, parseIsoDate } from "./format";
import { VISUAL_TYPES, type GridSort, type GridView, type VisualSettings } from "./types";
import { defaultVisualSettings } from "./visual-mapping";

/** How a blank is written wherever it has to be named, such as a filter entry. */
export const BLANK_LABEL = "(Blank)";

const TYPE_LABELS: Readonly<Record<DataType, string>> = {
    string: "String",
    int64: "Int64",
    double: "Double",
    decimal: "Decimal",
    dateTime: "DateTime",
    boolean: "Boolean",
    unknown: "Unknown",
};

/** One result column as the grid and the visual show it. */
export interface GridColumn {
    /** The result column name, e.g. `Product[Category]` or `[Total Sales]`. */
    readonly name: string;
    readonly index: number;
    readonly label: string;
    readonly dataType: DataType;
    readonly typeLabel: string;
    readonly numeric: boolean;
    /** The format string of the model object the column came from, when it has one. */
    readonly formatString?: string;
    readonly format: (value: unknown) => string;
}

export function describeColumns(columns: readonly ResultColumn[], metadata: ModelMetadata | null): GridColumn[] {
    const matches = columns.map((column) => matchModelObject(column.name, metadata));
    const labels = matches.map((match) => match.label);
    return columns.map((column, index) => ({
        name: column.name,
        index,
        // Two tables can both have a `Name` column; the full result name keeps such headers apart.
        label: labels.indexOf(labels[index]) === labels.lastIndexOf(labels[index]) ? labels[index] : column.name,
        dataType: column.dataType,
        typeLabel: TYPE_LABELS[column.dataType],
        numeric: isNumeric(column.dataType),
        ...(matches[index].formatString ? { formatString: matches[index].formatString } : {}),
        format: columnFormatter(column, metadata),
    }));
}

/** The narrowest a column is drawn, sized to its content or dragged: room for the funnel and the start of the label. */
export const MIN_COLUMN_WIDTH = 64;
/** The widest a column makes itself. A longer value ends in an ellipsis until the viewer widens the column. */
export const MAX_CONTENT_WIDTH = 420;
/** The widest a column can be dragged or fitted to. */
export const MAX_RESIZED_WIDTH = 2000;

/** What the columns of a result need, in pixels and in the order of the columns. */
export interface ColumnSizes {
    /** The whole header and the widest measured value. */
    readonly content: readonly number[];
    /** The header's label and funnel and the widest measured value: what is left when the header's type gives way. */
    readonly minimum: readonly number[];
}

/** Column widths the viewer has set by hand, with the result columns they were set on. Not saved with the query. */
export interface ResizedWidths {
    /** The columns the widths belong to, as `columnSet` writes them. */
    readonly columns: string;
    /** Pixels by result column name. A column that is not listed is sized to its content. */
    readonly widths: Readonly<Record<string, number>>;
}

/** The same for two results with the same columns in any order, so reordering the query's columns keeps their widths. */
const columnSet = (names: readonly string[]) => JSON.stringify([...names].sort());

const clampWidth = (width: number, maximum: number) => Math.min(maximum, Math.max(MIN_COLUMN_WIDTH, Math.round(width)));

/** The widths set by hand that apply to a result with these columns: none when they were set on other columns. */
function widthsFor(resized: ResizedWidths | null, names: readonly string[]): Readonly<Record<string, number>> {
    return resized && resized.columns === columnSet(names) ? resized.widths : {};
}

/**
 * The width of each grid column, in the order of `names`. A column is as wide as its content,
 * within the minimum and maximum, unless the viewer has resized it; spare width in the pane is
 * left empty, so a few narrow columns stay together at the left. When the columns are a little
 * wider than the `available` width, those sized to their content give up what they can spare,
 * each in proportion to how far it is above its minimum, so a small result still fits a narrow
 * pane with no label or value cut short. When even their minimums do not fit, nothing is gained
 * by squeezing: the columns keep their content widths and the pane scrolls sideways. A resized
 * column is never squeezed.
 */
export function columnWidths(names: readonly string[], sizes: ColumnSizes, resized: ResizedWidths | null, available: number): number[] {
    const kept = widthsFor(resized, names);
    const isResized = (name: string) => Object.hasOwn(kept, name);
    const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

    const wanted = names.map((name, index) => (isResized(name) ? clampWidth(kept[name], MAX_RESIZED_WIDTH) : clampWidth(Math.ceil(sizes.content[index]), MAX_CONTENT_WIDTH)));
    const deficit = sum(wanted) - available;
    // Nothing to fit into until the pane has been measured.
    if (deficit <= 0 || available <= 0) return wanted;

    const floor = names.map((name, index) => (isResized(name) ? wanted[index] : Math.min(wanted[index], clampWidth(Math.ceil(sizes.minimum[index]), MAX_CONTENT_WIDTH))));
    const slack = sum(wanted) - sum(floor);
    if (deficit > slack) return wanted;

    // Rounding the running total, not each width, keeps the sum exact so no stray pixel causes a scrollbar.
    let running = 0;
    let used = 0;
    return wanted.map((width, index) => {
        running += width - (deficit * (width - floor[index])) / slack;
        const rounded = Math.round(running) - used;
        used += rounded;
        return rounded;
    });
}

/** The widths set by hand after one column is given a width. Widths that were set on other columns are dropped. */
export function withColumnWidth(resized: ResizedWidths | null, names: readonly string[], column: string, width: number): ResizedWidths {
    return { columns: columnSet(names), widths: { ...widthsFor(resized, names), [column]: clampWidth(width, MAX_RESIZED_WIDTH) } };
}

export function isViewActive(view: GridView): boolean {
    return view.sort !== null || view.filters.some((filter) => filter.excluded.length > 0);
}

export function excludedFor(view: GridView, column: string): readonly string[] {
    return view.filters.find((filter) => filter.column === column)?.excluded ?? [];
}

export function withSort(view: GridView, sort: GridSort | null): GridView {
    return { ...view, sort };
}

/** Replaces one column's hidden values. A column with nothing hidden has no filter entry at all. */
export function withExcluded(view: GridView, column: string, excluded: readonly string[]): GridView {
    const others = view.filters.filter((filter) => filter.column !== column);
    return { ...view, filters: excluded.length > 0 ? [...others, { column, excluded }] : others };
}

/** A phrase such as "sort and filter" naming what is applied in place, or "" when nothing is. */
export function describeView(view: GridView): string {
    const parts = [...(view.sort ? ["sort"] : []), ...(view.filters.some((filter) => filter.excluded.length > 0) ? ["filter"] : [])];
    return parts.join(" and ");
}

function compareRaw(a: unknown, b: unknown): number {
    const blankA = a === null || a === undefined;
    const blankB = b === null || b === undefined;
    if (blankA || blankB) return Number(blankA) - Number(blankB);
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a).localeCompare(String(b), "en");
}

/**
 * The distinct displayed values of a column for its filter list, in value order with blanks last.
 * Values that display the same are one entry, because the filter compares displayed text.
 */
export function filterEntries(result: QueryResult, column: GridColumn): string[] {
    const firstRaw = new Map<string, unknown>();
    for (const row of result.rows) {
        const text = column.format(row[column.index]);
        if (!firstRaw.has(text)) firstRaw.set(text, row[column.index]);
    }
    return [...firstRaw].sort((a, b) => compareRaw(a[1], b[1])).map(([text]) => text);
}

/** A raw result value as a builder filter value, or null when the builder cannot express it. */
function toFilterValue(raw: unknown, dataType: DataType): FilterValue | null {
    if (dataType === "dateTime") {
        const date = parseIsoDate(raw);
        // The builder writes dates as `YYYY-MM-DD`; it has no literal for a time of day.
        if (!date || hasTime(date)) return null;
        const pad = (value: number, length: number) => String(value).padStart(length, "0");
        return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
    }
    return typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean" ? raw : null;
}

/**
 * The builder filters that hide the same rows as an in-place filter: the raw values behind the
 * hidden entries as a `notIn`, and `isNotBlank` when blanks are hidden. Empty when the result
 * column is not a model column (a measure) or a hidden value cannot be written as a filter value.
 */
export function builderFiltersFor(result: QueryResult, column: GridColumn, excluded: readonly string[]): BuilderFilter[] {
    const item = resultColumnToItem(column.name);
    if (!item || item.kind !== "column" || excluded.length === 0) return [];

    const hidden = new Set(excluded);
    const values = new Set<FilterValue>();
    let blanks = false;
    for (const row of result.rows) {
        const raw = row[column.index];
        if (!hidden.has(column.format(raw))) continue;
        if (raw === null || raw === undefined) {
            blanks = true;
            continue;
        }
        const value = toFilterValue(raw, column.dataType);
        if (value === null) return [];
        values.add(value);
    }

    const target = { table: item.table, column: item.name };
    return [
        ...(values.size > 0 ? [{ ...target, operator: "notIn" as const, values: [...values] }] : []),
        ...(blanks ? [{ ...target, operator: "isNotBlank" as const, values: [] }] : []),
    ];
}

export interface QueryAdditions {
    readonly sort: SortItem | null;
    readonly filters: readonly BuilderFilter[];
}

/**
 * What "Add to query" would move from the in-place view into the builder, for one result column
 * or, with no column given, for everything applied.
 */
export function queryAdditions(result: QueryResult, columns: readonly GridColumn[], view: GridView, columnName?: string): QueryAdditions {
    const wanted = (name: string) => columnName === undefined || name === columnName;

    const sortItem = view.sort && wanted(view.sort.column) ? resultColumnToItem(view.sort.column) : null;
    const filters = view.filters.flatMap((filter) => {
        const column = columns.find((c) => c.name === filter.column);
        return column && wanted(filter.column) ? builderFiltersFor(result, column, filter.excluded) : [];
    });
    return { sort: view.sort && sortItem ? { item: sortItem, direction: view.sort.direction } : null, filters };
}

export function hasAdditions(additions: QueryAdditions): boolean {
    return additions.sort !== null || additions.filters.length > 0;
}

/** Which of the table and the visual are shown for these settings. One of the two always is: the table, when the settings name neither. */
export function shownParts(settings: Pick<VisualSettings, "showTable" | "showVisual">): { showTable: boolean; showVisual: boolean } {
    return { showTable: settings.showTable || !settings.showVisual, showVisual: settings.showVisual };
}

/**
 * The visual settings to use for a result. Settings that were never chosen, that map nothing, or
 * that name a column the result no longer has take the default mapping for the result's columns;
 * the chosen type and the Table and Visual switches are always kept. With no result to check
 * against (no columns), chosen settings are returned untouched. A type the visual cannot draw,
 * such as the matrix of a query saved before it was removed, becomes the default type.
 */
export function reconcileVisual(saved: VisualSettings | null, columns: readonly ResultColumn[]): VisualSettings {
    const defaults = defaultVisualSettings(columns);
    if (!saved) return defaults;
    const stored = VISUAL_TYPES.includes(saved.type) ? saved : { ...saved, type: defaults.type };
    if (columns.length === 0) return stored;

    const mapped = [stored.axis, stored.legend, ...stored.values].filter((name): name is string => name !== null);
    const known = new Set(columns.map((column) => column.name));
    if (mapped.length > 0 && mapped.every((name) => known.has(name))) return stored;
    return { ...stored, axis: defaults.axis, legend: defaults.legend, values: defaults.values };
}
