import { isNumeric, type ResultColumn } from "@/model/types";
import { parseIsoDate, parseNumberFormat, valueFormatter } from "./format";
import type { VisualSettings } from "./types";

/** The data colours of the base theme Power BI gives a new report (Fluent2-CY26SU11), all of them and in its order. */
const CHART_COLOURS: readonly string[] = [
    "#118dff", "#12239e", "#e66c37", "#6b007b", "#e044a7", "#744ec2", "#d9b300", "#d64550",
    "#197278", "#1aab40", "#15c6f4", "#4092ff", "#ffa058", "#be5dc9", "#f472d0", "#b5a1ff",
    "#c4a200", "#ff8080", "#00dbbc", "#5bd667", "#0091d5", "#4668c5", "#ff6300", "#99008a",
    "#ec008c", "#533285", "#99700a", "#ff4141", "#1f9a85", "#25891c", "#0057a2", "#002050",
];

const BLANK = "(Blank)";

/** Axes carry no title, as in Power BI's Fluent 2 theme: the chart's title names what is on them. */
const NO_AXIS_TITLE = { title: null } as const;

const isMeasure = (column: ResultColumn) => column.name.startsWith("[");

/**
 * The mapping a result gets before the viewer changes anything. Group-by columns come back as
 * `Table[Column]` and measures as `[Measure]`, so the name decides which is which: a numeric
 * group-by column such as `Date[Year]` is an axis, not a value.
 */
export function defaultVisualSettings(columns: readonly ResultColumn[]): VisualSettings {
    const numeric = columns.filter((c) => isNumeric(c.dataType));
    const measures = numeric.filter(isMeasure);

    let dimensions: ResultColumn[];
    let values: ResultColumn[];
    if (measures.length > 0) {
        dimensions = columns.filter((c) => !isMeasure(c));
        values = measures;
    } else {
        // A table expression returns no measures, so the data type is all there is to go on.
        dimensions = columns.filter((c) => !isNumeric(c.dataType));
        values = numeric;
        if (dimensions.length === 0 && numeric.length > 1) {
            dimensions = [numeric[0]];
            values = numeric.slice(1);
        }
    }

    return {
        showTable: true,
        showVisual: false,
        // With a legend the chart starts stacked, as a Power BI column chart does.
        type: dimensions.length > 1 ? "stackedColumn" : "column",
        axis: dimensions[0]?.name ?? null,
        legend: dimensions[1]?.name ?? null,
        values: values.map((c) => c.name),
    };
}

/** A chart needs at least one numeric column to plot. */
export function canChart(columns: readonly ResultColumn[]): boolean {
    return columns.some((c) => isNumeric(c.dataType));
}

interface Mapping {
    /** Column indexes; -1 when not mapped or when the saved name is no longer in the result. */
    readonly axis: number;
    readonly legend: number;
    readonly values: readonly number[];
}

function resolveMapping(settings: VisualSettings, columns: readonly ResultColumn[]): Mapping {
    const indexOf = (name: string | null) => (name === null ? -1 : columns.findIndex((c) => c.name === name));
    const axis = indexOf(settings.axis);
    const legend = indexOf(settings.legend);
    return { axis, legend: legend === axis ? -1 : legend, values: settings.values.map(indexOf).filter((i) => i >= 0) };
}

/** The mapping as a chart draws it, or null when no numeric value column is mapped. */
function chartMapping(settings: VisualSettings, columns: readonly ResultColumn[]): Mapping | null {
    const mapping = resolveMapping(settings, columns);
    const values = mapping.values.filter((i) => isNumeric(columns[i].dataType));
    if (values.length === 0) return null;
    // With only a legend mapped there is nothing to group it within, so it becomes the axis.
    return mapping.axis >= 0 ? { ...mapping, values } : { axis: mapping.legend, legend: -1, values };
}

type Scalar = string | number | boolean;

const dateText = valueFormatter("dateTime");
// A date-time with no offset is read by Vega as local time, so a time axis shows the date as written.
const localDateTime = valueFormatter("dateTime", "yyyy-MM-dd\\THH:mm:ss");

/** A value for a discrete axis or a legend entry. Dates lose a midnight time so they read as dates. */
function categoryValue(value: unknown, column: ResultColumn): Scalar {
    if (value === null || value === undefined) return BLANK;
    if (column.dataType === "dateTime") return dateText(value);
    return typeof value === "number" || typeof value === "boolean" ? value : String(value);
}

/** From this size up, value-axis labels are shortened, so 5,000,000 reads 5M. */
const COMPACT_FROM = 10_000;

/**
 * The d3 format for the value axis's labels, or undefined to keep Vega's own. Percentage measures
 * read as percentages; anything else is shortened with SI suffixes once the values are large.
 * A percentage plotted beside a non-percentage shares its axis, so it follows the size rule.
 */
function valueAxisFormat(formatStrings: readonly (string | undefined)[], data: readonly Record<string, Scalar>[]): string | undefined {
    const isPercent = (formatString: string | undefined) => !!formatString && parseNumberFormat(formatString)?.[0].percent === true;
    if (formatStrings.length > 0 && formatStrings.every(isPercent)) return "~%";
    const largest = data.reduce((max, datum) => Math.max(max, Math.abs(Number(datum.value))), 0);
    return largest >= COMPACT_FROM ? "~s" : undefined;
}

/** Why a chart cannot be drawn from a result: it holds more than one row for a point of the chart. */
export interface ExtraDetail {
    /** The columns whose values make a point, as the chart uses them: the axis, then the legend. Empty when neither is mapped. */
    readonly points: readonly string[];
    /**
     * The other result columns whose values differ between the rows of one point, in result order:
     * what makes the result more detailed than the chart. Empty when those rows differ only in
     * their measures, or not at all.
     */
    readonly variesBy: readonly string[];
    /** Where one more column could go: the axis when the chart has none, else the legend when it has none. */
    readonly free: "axis" | "legend" | null;
}

/**
 * Finds what a chart would have to combine: null when every axis and legend combination is on
 * one row at most, and otherwise the columns that explain the extra rows. A chart draws one mark
 * per row, so several rows for a point would stack or scatter, which reads as a sum, and only the
 * model can say what a measure is at a coarser grain. Null too when no numeric value is mapped,
 * because then there is no chart to refuse.
 *
 * One pass over the rows: each is looked up by its axis and legend values, and a row that meets
 * an earlier one is compared with it column by column. It stops once every other column is known
 * to vary.
 */
export function detailBeyondChart(settings: VisualSettings, columns: readonly ResultColumn[], rows: readonly (readonly unknown[])[]): ExtraDetail | null {
    const mapping = chartMapping(settings, columns);
    if (!mapping) return null;
    const { axis, legend } = mapping;

    const used = new Set([axis, legend, ...mapping.values]);
    // A measure is only ever a value, so one that is not plotted does not make the result more detailed.
    const others = columns.flatMap((column, index) => (used.has(index) || (isMeasure(column) && isNumeric(column.dataType)) ? [] : [index]));
    const varies = new Set<number>();
    // Keyed the way the chart names a category, so two values that would share a mark count as one point.
    const key = (row: readonly unknown[], index: number): Scalar => (index >= 0 ? categoryValue(row[index], columns[index]) : "");
    const firstRows = new Map<Scalar, Map<Scalar, readonly unknown[]>>();
    let shared = false;

    for (const row of rows) {
        const axisKey = key(row, axis);
        let withinAxis = firstRows.get(axisKey);
        if (!withinAxis) firstRows.set(axisKey, (withinAxis = new Map()));
        const legendKey = key(row, legend);
        const first = withinAxis.get(legendKey);
        if (!first) {
            withinAxis.set(legendKey, row);
            continue;
        }
        shared = true;
        // If a column varies within a point, some row differs from the point's first row.
        for (const index of others) if ((row[index] ?? null) !== (first[index] ?? null)) varies.add(index);
        if (varies.size === others.length) break;
    }
    if (!shared) return null;

    return {
        points: [axis, legend].filter((index) => index >= 0).map((index) => columns[index].name),
        variesBy: others.filter((index) => varies.has(index)).map((index) => columns[index].name),
        free: axis < 0 ? "axis" : legend < 0 ? "legend" : null,
    };
}

/**
 * Builds the Vega-Lite spec for a column, bar or line chart, or null when no numeric value column
 * is mapped. `labels` gives the friendly name of a result column and `formatStrings`, when given,
 * the model format string behind it, which decides how the value axis is labelled.
 *
 * Rows are inlined in long form as `{ category, series?, measure?, value }`: one object per row and
 * value column. Nothing here combines rows, so the caller checks `detailBeyondChart` first and draws
 * only when it finds nothing. Result column names contain brackets and dots, which Vega-Lite
 * reads as field paths, so they are never used as field names.
 *
 * A stacked chart puts the legend's values end to end in one bar, each still a value the model
 * returned. It stacks the legend only: with several values each has a bar of its own, because one
 * measure laid on top of another reads as their sum. With no legend there is nothing to stack, and
 * the chart is the clustered one.
 */
export function toVegaLiteSpec(
    settings: VisualSettings,
    columns: readonly ResultColumn[],
    rows: readonly (readonly unknown[])[],
    labels: (name: string) => string,
    formatStrings?: (name: string) => string | undefined,
): object | null {
    const mapping = chartMapping(settings, columns);
    if (!mapping) return null;
    const { axis, legend, values } = mapping;
    const label = (index: number) => labels(columns[index].name);

    const isLine = settings.type === "line";
    const temporal = isLine && axis >= 0 && columns[axis].dataType === "dateTime";
    const hasSeries = axis >= 0 && (legend >= 0 || values.length > 1);
    const stacked = (settings.type === "stackedColumn" || settings.type === "stackedBar") && axis >= 0 && legend >= 0;

    const data: Record<string, Scalar>[] = [];
    for (const row of rows) {
        for (const valueIndex of values) {
            const value = row[valueIndex];
            // A blank has no bar or point, as in a Power BI visual.
            if (typeof value !== "number" || !Number.isFinite(value)) continue;

            const datum: Record<string, Scalar> = { category: label(valueIndex), value };
            if (temporal) {
                if (!parseIsoDate(row[axis])) continue;
                datum.category = localDateTime(row[axis]);
            } else if (axis >= 0) {
                datum.category = categoryValue(row[axis], columns[axis]);
            }
            if (stacked) {
                datum.series = categoryValue(row[legend], columns[legend]);
                if (values.length > 1) datum.measure = label(valueIndex);
            } else if (hasSeries) {
                const parts: Scalar[] = [];
                if (legend >= 0) parts.push(categoryValue(row[legend], columns[legend]));
                if (values.length > 1) parts.push(label(valueIndex));
                datum.series = parts.length === 1 ? parts[0] : parts.join(" · ");
            }
            data.push(datum);
        }
    }

    const horizontal = settings.type === "bar" || settings.type === "stackedBar";
    const axisFormat = valueAxisFormat(values.map((index) => formatStrings?.(columns[index].name)), data);
    const encoding: Record<string, unknown> = {
        [horizontal ? "y" : "x"]: {
            field: "category",
            type: temporal ? "temporal" : "nominal",
            title: axis >= 0 ? label(axis) : null,
            // Keep the order of the rows, which carries the query's ORDER BY and any in-place sort.
            ...(temporal ? {} : { sort: null }),
            axis: NO_AXIS_TITLE,
        },
        [horizontal ? "x" : "y"]: {
            field: "value",
            type: "quantitative",
            title: values.length === 1 ? label(values[0]) : null,
            // Thousands and billions are written as Power BI writes them: 500K and 2bn, not 500k and 2G.
            axis: { ...NO_AXIS_TITLE, ...(axisFormat ? { format: axisFormat } : {}), ...(axisFormat === "~s" ? { labelExpr: "replace(replace(datum.label, 'k', 'K'), 'G', 'bn')" } : {}) },
        },
        // Named here so that a value is read with its own names beside it, and nothing used only to lay the chart out is listed.
        tooltip: [
            ...(axis >= 0 ? [{ field: "category", type: temporal ? "temporal" : "nominal", title: label(axis) }] : []),
            ...(hasSeries ? [{ field: "series", type: "nominal", title: legend >= 0 ? label(legend) : "Value" }] : []),
            ...(stacked && values.length > 1 ? [{ field: "measure", type: "nominal", title: "Value" }] : []),
            { field: "value", type: "quantitative", title: values.length === 1 ? label(values[0]) : "Amount", format: axisFormat === "~%" ? ".2~%" : ",.2~f" },
        ],
    };
    if (hasSeries) {
        // The legend carries no title, as in Power BI: the chart's own title names what the colours are.
        encoding.color = { field: "series", type: "nominal", title: legend >= 0 ? label(legend) : null, sort: null, legend: { title: null } };
        const offset = horizontal ? "yOffset" : "xOffset";
        if (stacked) {
            // In the order of the rows, so the stack follows the query's sort as the legend does.
            encoding.order = { field: "position", type: "quantitative" };
            data.forEach((datum, position) => (datum.position = position));
            if (values.length > 1) encoding[offset] = { field: "measure", sort: null };
        } else if (!isLine) {
            encoding[offset] = { field: "series", sort: null };
        }
    }

    // A line needs two points. A series with one would not show at all, so then every point is drawn.
    const perSeries = new Map<Scalar, number>();
    for (const datum of data) perSeries.set(datum.series ?? "", (perSeries.get(datum.series ?? "") ?? 0) + 1);
    const lonePoint = [...perSeries.values()].some((count) => count === 1);

    return {
        $schema: "https://vega.github.io/schema/vega-lite/v6.json",
        width: "container",
        height: "container",
        data: { values: data },
        // Points that are not drawn still take the pointer, so a value can be read anywhere along a line.
        mark: isLine ? { type: "line", point: lonePoint ? true : "transparent", tooltip: true } : { type: "bar", tooltip: true },
        encoding,
        config: { range: { category: [...CHART_COLOURS] }, mark: { color: CHART_COLOURS[0] } },
    };
}
