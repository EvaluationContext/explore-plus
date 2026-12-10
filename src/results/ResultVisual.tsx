import { useMemo } from "react";
import { Icon, type IconName } from "@/layout/Icon";
import { usePopup } from "@/layout/usePopup";
import type { ModelMetadata, ResultColumn } from "@/model/types";
import type { VisualSettings, VisualType } from "./types";
import { VegaChart } from "./VegaChart";
import { describeColumns, type GridColumn } from "./view-model";
import { canChart, detailBeyondChart, toVegaLiteSpec, type ExtraDetail } from "./visual-mapping";
import { visualSource, type VisualQuery, type VisualRun } from "./visual-query";

const TYPES: readonly { type: VisualType; label: string; icon: IconName }[] = [
    { type: "stackedColumn", label: "Stacked column", icon: "vstack" },
    { type: "column", label: "Clustered column", icon: "vcol" },
    { type: "stackedBar", label: "Stacked bar", icon: "vstackbar" },
    { type: "bar", label: "Clustered bar", icon: "vbar" },
    { type: "line", label: "Line", icon: "vline" },
];

interface ResultVisualProps {
    /** The result's columns as the model client returned them, for the mapping logic. */
    resultColumns: readonly ResultColumn[];
    columns: readonly GridColumn[];
    /** The rows after the in-place sort and filter, so the visual shows what the grid shows. */
    rows: readonly (readonly unknown[])[];
    settings: VisualSettings;
    onChange(patch: Partial<VisualSettings>): void;
    /** The query the visual has to send for rows of its own, or null when the result on screen draws it. */
    query: VisualQuery | null;
    /** The visual's own query for this result and how it ended, when one has been sent. */
    run: VisualRun | null;
    /** For the labels and formats of the visual's own rows. */
    metadata: ModelMetadata | null;
    onRefresh(): void;
    onCancel(): void;
    onOpenAsQuery(dax: string): void;
    /** Whether a change of fields that needs new rows asks the model for them at once. */
    autoRefresh: boolean;
    onAutoRefreshChange(on: boolean): void;
}

/**
 * The result as a chart, with the type and the Axis, Legend and Values mapping. The fields are the query's.
 * A chart that uses every column of the query is drawn from the result; one that leaves a column out is drawn
 * from rows the model returned for the visual's own query, and says so.
 */
export function ResultVisual({ resultColumns, columns, rows, settings, onChange, query, run, metadata, onRefresh, onCancel, onOpenAsQuery, autoRefresh, onAutoRefreshChange }: ResultVisualProps) {
    const labelOf = (name: string | null) => columns.find((column) => column.name === name)?.label ?? null;
    const numeric = columns.filter((column) => column.numeric);
    const chosenValues = settings.values.filter((name) => numeric.some((column) => column.name === name));

    const source = visualSource(query, run);
    const own = source === "own" && run?.outcome?.status === "success" ? run.outcome : null;
    const ownColumns = useMemo(() => (own ? describeColumns(own.result.columns, metadata) : []), [own, metadata]);
    const failure = source === "failed" && run?.outcome?.status === "error" ? run.outcome.failure : null;

    return (
        <div className="viz" data-testid="result-visual" data-source={source}>
            <div className="viz-h">
                <span className="xp-res-viz-types" role="group" aria-label="Visual type">
                    {TYPES.map(({ type, label, icon }) => (
                        <button key={type} type="button" className={`vt${settings.type === type ? " on" : ""}`} title={label} aria-label={label} aria-pressed={settings.type === type} data-testid={`visual-type-${type}`} onClick={() => onChange({ type })}>
                            <Icon name={icon} />
                        </button>
                    ))}
                </span>
                <span className="sep" />
                <Picker id="axis" label="Axis" text={labelOf(settings.axis) ?? "None"} value={settings.axis ?? ""}>
                    {(close) => columns.map((column) => (
                        <Option
                            key={column.name}
                            column={column}
                            selected={column.name === settings.axis}
                            onSelect={() => {
                                // A column cannot be both, so taking the legend's column for the axis leaves no legend.
                                onChange(column.name === settings.legend ? { axis: column.name, legend: null } : { axis: column.name });
                                close();
                            }}
                        />
                    ))}
                </Picker>
                <Picker id="legend" label="Legend" text={labelOf(settings.legend) ?? "None"} value={settings.legend ?? ""}>
                    {(close) => (
                        <>
                            <button type="button" role="option" className={`mi${settings.legend === null ? " on" : ""}`} aria-selected={settings.legend === null} data-option="" onClick={() => { onChange({ legend: null }); close(); }}>
                                None
                            </button>
                            {columns.filter((column) => column.name !== settings.axis).map((column) => (
                                <Option key={column.name} column={column} selected={column.name === settings.legend} onSelect={() => { onChange({ legend: column.name }); close(); }} />
                            ))}
                        </>
                    )}
                </Picker>
                <Picker id="values" label="Values" text={chosenValues.map(labelOf).join(", ") || "None"} value={chosenValues.join("|")} alignEnd>
                    {() => (
                        numeric.length === 0 ? <div className="mh">The result has no numeric column.</div> : numeric.map((column) => {
                            const on = chosenValues.includes(column.name);
                            // Kept in result order, whichever order they were ticked in.
                            const toggled = numeric.map((c) => c.name).filter((name) => (name === column.name ? !on : chosenValues.includes(name)));
                            return (
                                <label key={column.name} className="mi" data-option={column.name}>
                                    <input type="checkbox" className="xp-res-check" checked={on} onChange={() => onChange({ values: toggled })} />
                                    <span className={`cb${on ? " on" : ""}`} aria-hidden />
                                    <span className="ell">{column.label}</span>
                                </label>
                            );
                        })
                    )}
                </Picker>
                {/* Refresh stands out while the chart is waiting for it, as Run does, and is greyed while there is nothing for it to fetch. */}
                <span className="xp-res-viz-actions">
                    <button
                        type="button"
                        className={`btn${source === "stale" || source === "failed" ? " run" : source === "own" ? "" : " dis"}`}
                        title={query ? "Ask the model for the chart's rows again" : "This chart is drawn from the rows in the table, so there is nothing to refresh"}
                        data-testid="visual-refresh"
                        disabled={!query || source === "running"}
                        onClick={onRefresh}
                    >
                        <Icon name="refresh" />Refresh
                    </button>
                    <button
                        type="button"
                        className={`btn xp-res-auto${autoRefresh ? " on" : ""}`}
                        title={autoRefresh ? "On: a change of fields that needs new rows asks the model for them at once" : "Off: a change of fields that needs new rows waits for Refresh"}
                        aria-pressed={autoRefresh}
                        data-testid="visual-auto-refresh"
                        onClick={() => onAutoRefreshChange(!autoRefresh)}
                    >
                        <Icon name="bolt" />Auto refresh
                    </button>
                </span>
            </div>
            {query && (
                <OwnQuery
                    grain={query.fields.columns.map((name) => labelOf(name) ?? name)}
                    // The rows on show came from the query that was sent; before there are any, this is the one Refresh sends.
                    dax={own && run ? run.dax : query.dax}
                    rows={own ? own.result.rows.length : null}
                    cut={own?.rowLimitReached ?? false}
                    onOpenAsQuery={onOpenAsQuery}
                />
            )}
            <div className="viz-b">
                {source === "result" && <Chart resultColumns={resultColumns} columns={columns} rows={rows} settings={settings} />}
                {own && <Chart resultColumns={own.result.columns} columns={ownColumns} rows={own.result.rows} settings={settings} />}
                {source === "running" && (
                    <Note>
                        <span className="xp-res-viz-wait" role="status"><span className="xp-res-spinner" aria-hidden />Asking the model for the chart's rows…</span>
                        <button type="button" className="lnk" data-testid="visual-cancel" onClick={onCancel}>Cancel</button>
                    </Note>
                )}
                {failure && (
                    <Note>
                        <span>{failure.kind === "cancelled" ? "You stopped waiting for the chart's rows." : `The visual's query failed. ${failure.message}`}</span>
                        <button type="button" className="btn" data-testid="visual-retry" onClick={onRefresh}><Icon name="refresh" />Try again</button>
                    </Note>
                )}
                {source === "stale" && (
                    <Note>
                        <span>
                            {run?.outcome?.status === "success"
                                ? "The chart is out of date: its fields have changed since its rows were fetched."
                                : "The chart has no rows yet. It leaves out some of the query's columns, so the model has to be asked for them."}
                        </span>
                        <button type="button" className="btn run" data-testid="visual-refresh-now" onClick={onRefresh}><Icon name="refresh" />Refresh</button>
                    </Note>
                )}
            </div>
        </div>
    );
}

interface OwnQueryProps {
    /** The labels of the columns the visual's query groups by. */
    grain: readonly string[];
    dax: string;
    /** How many rows the visual's query returned, or null while the visual has none of its own. */
    rows: number | null;
    /** True when those rows stopped at the row limit. */
    cut: boolean;
    onOpenAsQuery(dax: string): void;
}

/** Says that the visual is not drawn from the table's rows, at what grain it is, and lets its query be seen and taken away. */
function OwnQuery({ grain, dax, rows, cut, onOpenAsQuery }: OwnQueryProps) {
    const { open, toggle, close, ref } = usePopup<HTMLSpanElement>();
    const by = grain.length > 0 ? `By ${listNames(grain)}` : "With no axis";
    return (
        <div className="xp-res-viz-own" data-testid="visual-own">
            <span className="ell" data-testid="visual-grain">
                {by}, from the visual's own query{rows === null ? "." : `: ${rows.toLocaleString("en")} ${rows === 1 ? "row" : "rows"}.`}
                {cut && " The row limit was reached, so the chart shows only the rows returned."}
            </span>
            <span className="sp" />
            <span className="xp-res-pick" ref={ref}>
                <button type="button" className="lnk" aria-haspopup="dialog" aria-expanded={open} data-testid="visual-view-query" onClick={toggle}>View query</button>
                {open && (
                    <div className="menu open xp-res-pick-menu xp-res-viz-dax end" role="dialog" aria-label="The visual's query" data-testid="visual-query-dax">
                        <pre>{dax}</pre>
                    </div>
                )}
            </span>
            <button type="button" className="lnk" data-testid="visual-open-query" onClick={() => { close(); onOpenAsQuery(dax); }}>Open as a query</button>
        </div>
    );
}

function Option({ column, selected, onSelect }: { column: GridColumn; selected: boolean; onSelect(): void }) {
    return (
        <button type="button" role="option" className={`mi${selected ? " on" : ""}`} aria-selected={selected} data-option={column.name} onClick={onSelect}>
            <span className="ell">{column.label}</span>
            <span className="dim">{column.typeLabel}</span>
        </button>
    );
}

interface PickerProps {
    id: "axis" | "legend" | "values";
    label: string;
    /** What the pill reads. */
    text: string;
    /** The mapped result column name or names, for tests. */
    value: string;
    /** Opens leftwards, for a picker near the right edge. */
    alignEnd?: boolean;
    children(close: () => void): React.ReactNode;
}

function Picker({ id, label, text, value, alignEnd, children }: PickerProps) {
    // Taken apart here because the lint rule treats every property of an object that holds a ref as the ref.
    const { open, toggle, close, ref } = usePopup<HTMLSpanElement>();
    return (
        <span className="xp-res-pick" ref={ref}>
            <span className="mut" aria-hidden>{label}</span>
            <button type="button" className="pill xp-res-pick-btn" aria-label={`${label}: ${text}`} aria-haspopup="listbox" aria-expanded={open} data-testid={`visual-${id}`} data-value={value} onClick={toggle}>
                <span className="ell">{text}</span>
                <Icon name="chevD" size={10} />
            </button>
            {open && (
                <div className={`menu open xp-res-pick-menu${alignEnd ? " end" : ""}`} role="listbox" aria-label={label} aria-multiselectable={id === "values"} data-testid={`visual-${id}-menu`}>
                    {children(close)}
                </div>
            )}
        </span>
    );
}

type BodyProps = Pick<ResultVisualProps, "resultColumns" | "columns" | "rows" | "settings">;

function Note({ children }: { children: React.ReactNode }) {
    return <div className="xp-res-viz-note" data-testid="visual-message">{children}</div>;
}

interface PlottedDatum {
    readonly category: unknown;
    readonly series?: unknown;
}

/** A hand-written result can vary by more columns than is worth reading, so only the first few are named. */
const MAX_NAMED = 3;

/** "A", "A and B", "A, B and C", then "A, B, C and 2 other columns". */
function listNames(names: readonly string[]): string {
    if (names.length > MAX_NAMED) {
        const rest = names.length - MAX_NAMED;
        return `${names.slice(0, MAX_NAMED).join(", ")} and ${rest} other ${rest === 1 ? "column" : "columns"}`;
    }
    return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join("");
}

/**
 * Why no chart is drawn and what the viewer can do, with the columns named as the grid heads them.
 * It speaks of the result and the query only, so it holds for a builder query and for hand-written DAX.
 */
function refusal(detail: ExtraDetail, label: (name: string) => string): string {
    const points = detail.points.map(label);
    const others = detail.variesBy.map(label);
    const needs = points.length === 0 ? "With no axis, this chart needs a result of one row." : `This chart needs one row for each ${points.length === 1 ? points[0] : `combination of ${points.join(" and ")}`}.`;
    if (others.length === 0) return `${needs} The result has more than one. Change the query so that it returns one row${points.length === 0 ? "" : " for each"}.`;

    const found = `The result ${points.length === 0 ? "varies" : "also varies"} by ${listNames(others)}.`;
    const one = others.length === 1;
    // The chart has room for one column on the axis and one as the legend; any other has to leave the query.
    const advice = !detail.free
        ? `Remove ${one ? "it" : "them"} from the query.`
        : one
          ? `Add ${others[0]} as the ${detail.free}, or remove it from the query.`
          : `Add one of them as the ${detail.free} and remove the rest from the query.`;
    return `${needs} ${found} ${advice}`;
}

function Chart({ resultColumns, columns, rows, settings }: BodyProps) {
    const chart = useMemo(() => {
        const label = (name: string) => columns.find((column) => column.name === name)?.label ?? name;
        // Checked before a spec is built, so none exists for rows the chart would have to combine.
        const detail = detailBeyondChart(settings, resultColumns, rows);
        if (detail) return { refused: refusal(detail, label) };

        const spec = toVegaLiteSpec(settings, resultColumns, rows, label, (name) => columns.find((column) => column.name === name)?.formatString);
        if (!spec) return null;

        const data = (spec as { data: { values: PlottedDatum[] } }).data.values;
        const has = (name: string | null): name is string => name !== null && columns.some((column) => column.name === name);
        const values = settings.values.filter((name) => columns.some((column) => column.name === name && column.numeric)).map(label);
        // Named the way the spec uses them: a legend with no axis is drawn as the axis.
        const groups = [settings.axis, settings.legend].filter(has).filter((name, at, all) => all.indexOf(name) === at).map(label);
        const title = groups.length ? `${values.join(" and ")} by ${groups.join(" and ")}` : values.join(" and ");
        return {
            spec: { ...spec, title },
            title,
            empty: data.length === 0,
            categories: [...new Set(data.map((datum) => datum.category))],
            series: [...new Set(data.filter((datum) => datum.series !== undefined).map((datum) => datum.series))],
        };
    }, [settings, resultColumns, columns, rows]);

    if (!canChart(resultColumns)) return <Note>A chart needs at least one numeric column.</Note>;
    if (!chart) return <Note>Choose a numeric column under Values to draw the chart.</Note>;
    if ("refused" in chart) return <Note>{chart.refused}</Note>;
    if (chart.empty) return <Note>There are no values to plot.</Note>;
    return <VegaChart spec={chart.spec} label={chart.title} categories={chart.categories} series={chart.series} />;
}
