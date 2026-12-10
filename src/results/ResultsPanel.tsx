import { useMemo, useRef, useState } from "react";
import { selectActiveTab, selectMetadata, useApp, type RunMessage } from "@/app/store";
import { Divider, type MoveDivider } from "@/layout/Divider";
import { Icon } from "@/layout/Icon";
import { DEFAULT_LAYOUT, setCollapsed, setVisualShare, toggleCollapsed, type LayoutSettings } from "@/layout/layout-settings";
import type { ResultColumn } from "@/model/types";
import { applyGridView } from "./grid-view";
import { MessagesView } from "./MessagesView";
import { ResultsGrid } from "./ResultsGrid";
import { ResultVisual } from "./ResultVisual";
import { EMPTY_GRID_VIEW, type VisualSettings } from "./types";
import { describeColumns, describeView, hasAdditions, isViewActive, queryAdditions, reconcileVisual, shownParts, type ResizedWidths } from "./view-model";
import { visualQuery } from "./visual-query";
import "./results.css";

const NO_COLUMNS: readonly ResultColumn[] = [];
const NO_MESSAGES: readonly RunMessage[] = [];

const count = (value: number) => value.toLocaleString("en");
const plural = (value: number, noun: string) => (value === 1 ? noun : `${noun}s`);

/**
 * The results area: the last successful result as a grid and a visual, and the messages of each run.
 * Sorting and filtering here act on the rows already returned; nothing in this panel runs the query.
 * The one thing it asks the model for is the visual's own rows, when the visual leaves out a column of the query:
 * on turning the Visual on and on its Refresh, and on a change of its fields only while Auto refresh is on.
 */
export function ResultsPanel() {
    const layout = useApp((s) => s.layout);
    const collapsed = layout.collapsed.results;
    const autoRefresh = layout.visualAutoRefresh;
    const updateLayout = useApp((s) => s.updateLayout);
    const metadata = useApp(selectMetadata);
    // One selector per field, each returning a stored reference, so typing in the editor does not re-render the grid.
    const tabId = useApp((s) => selectActiveTab(s)?.id ?? null);
    const result = useApp((s) => selectActiveTab(s)?.result ?? null);
    const gridView = useApp((s) => selectActiveTab(s)?.gridView ?? EMPTY_GRID_VIEW);
    const messages = useApp((s) => selectActiveTab(s)?.messages ?? NO_MESSAGES);
    const resultsTab = useApp((s) => selectActiveTab(s)?.resultsTab ?? "results");
    const storedVisual = useApp((s) => selectActiveTab(s)?.content.visual ?? null);
    const attached = useApp((s) => selectActiveTab(s)?.content.attached ?? false);
    const readOnly = useApp((s) => selectActiveTab(s)?.readOnly ?? false);
    const ran = useApp((s) => selectActiveTab(s)?.ran ?? null);
    const visualRun = useApp((s) => selectActiveTab(s)?.visualRun ?? null);
    const loadVisual = useApp((s) => s.loadVisual);
    const cancelRun = useApp((s) => s.cancelRun);
    const openAsQuery = useApp((s) => s.openAsQuery);
    const setGridView = useApp((s) => s.setGridView);
    const setResultsTab = useApp((s) => s.setResultsTab);
    const setVisual = useApp((s) => s.setVisual);
    const addSortToQuery = useApp((s) => s.addSortToQuery);
    const addFilterToQuery = useApp((s) => s.addFilterToQuery);

    const success = result?.lastSuccess ?? null;
    const outcome = result?.outcome ?? null;
    const running = result?.running ?? false;
    const resultColumns = success?.result.columns ?? NO_COLUMNS;

    const columns = useMemo(() => describeColumns(resultColumns, metadata), [resultColumns, metadata]);
    const shown = useMemo(() => (success ? applyGridView(success.result, gridView, columns.map((column) => column.format)) : null), [success, gridView, columns]);

    // The store does not change a read-only preview, so how its result is shown is kept here instead and is not saved.
    const [previewVisual, setPreviewVisual] = useState<{ tabId: string; settings: VisualSettings } | null>(null);
    const chosenVisual = readOnly && previewVisual?.tabId === tabId ? previewVisual.settings : storedVisual;
    const visual = useMemo(() => reconcileVisual(chosenVisual, resultColumns), [chosenVisual, resultColumns]);
    const { showTable, showVisual } = shownParts(visual);
    // The query the visual has to send for rows of its own, when it leaves out a column of the query that ran.
    const ownQuery = useMemo(() => (showVisual && success ? visualQuery(visual, ran, metadata) : null), [showVisual, success, visual, ran, metadata]);
    const changeVisual = (patch: Partial<VisualSettings>) => {
        if (!tabId) return;
        const next = { ...visual, ...patch };
        if (readOnly) setPreviewVisual({ tabId, settings: next });
        else setVisual(next);
        // A change of fields waits for Refresh, unless the viewer has asked for the rows to be fetched as they are needed.
        if (autoRefresh && shownParts(next).showVisual) void loadVisual(next);
        return next;
    };
    const toggleShown = (key: "showTable" | "showVisual") => {
        const next = { showTable, showVisual, [key]: !(key === "showTable" ? showTable : showVisual) };
        // One of the two always stays on.
        if (!next.showTable && !next.showVisual) return;
        const settings = changeVisual(next);
        // Turning the Visual on asks for it, so rows it needs and does not have are fetched now.
        if (settings && next.showVisual && !showVisual) void loadVisual(settings);
    };
    const setAutoRefresh = (on: boolean) => {
        updateLayout((current) => ({ ...current, visualAutoRefresh: on }));
        // Turned on over a chart that is waiting for rows, it fetches them.
        if (on) void loadVisual(visual);
    };

    // The divider between the table and the visual. The share while it is dragged is kept here and saved when it is let go.
    const body = useRef<HTMLDivElement>(null);
    const [draggedShare, setDraggedShare] = useState<number | null>(null);
    const visualShare = draggedShare ?? layout.visualShare;
    const startDivide = (): MoveDivider => {
        const widthOf = (selector: string) => body.current?.querySelector(`:scope > ${selector}`)?.getBoundingClientRect().width ?? 0;
        const visualWidth = widthOf(".viz");
        const both = visualWidth + widthOf(".grid");
        return (delta, done) => {
            const resize = (current: LayoutSettings) => setVisualShare(current, visualWidth - delta, both);
            if (done) updateLayout(resize);
            setDraggedShare(done ? null : resize(layout).visualShare);
        };
    };

    // Column widths set by hand, per query tab. Kept here so they outlast the grid being hidden behind Messages or the visual; they are not saved with the query.
    const [resizedByTab, setResizedByTab] = useState<Readonly<Record<string, ResizedWidths>>>({});

    const viewActive = isViewActive(gridView);
    const canAddToQuery = attached && !readOnly && !!success;
    const additionsFor = (columnName?: string) => queryAdditions(success!.result, columns, gridView, columnName);
    const addToQuery = (columnName?: string) => {
        const additions = additionsFor(columnName);
        if (additions.sort) addSortToQuery(additions.sort);
        for (const filter of additions.filters) addFilterToQuery(filter);
    };
    const truncatedView = !!success && success.rowLimitReached && viewActive;
    const canAddAll = truncatedView && canAddToQuery && hasAdditions(additionsFor());

    const selectTab = (tab: "results" | "messages") => {
        setResultsTab(tab);
        if (collapsed) updateLayout((layout) => setCollapsed(layout, "results", false));
    };
    const tabButton = (tab: "results" | "messages", label: string) => (
        <button type="button" role="tab" id={`xp-res-tab-${tab}`} aria-selected={resultsTab === tab} aria-controls="xp-res-panel" className={resultsTab === tab ? "ttl" : "mut"} disabled={!tabId} onClick={() => selectTab(tab)}>
            {label}
        </button>
    );
    const failedSince = success && outcome?.status === "error" ? outcome.failure.kind : null;
    const applied = describeView(gridView);

    return (
        <div className={`results${collapsed ? " collapsed" : ""}`} data-testid="region-results" data-collapsed={collapsed}>
            <div className="res-h">
                <div className="xp-res-tabs" role="tablist" aria-label="Results">
                    {tabButton("results", "Results")}
                    {tabButton("messages", "Messages")}
                </div>
                {resultsTab === "results" && (
                    <span className="rsw" role="group" aria-label="Show the result as">
                        <button type="button" className={showTable ? "on" : ""} aria-pressed={showTable} disabled={!tabId} data-testid="toggle-table" onClick={() => toggleShown("showTable")}>
                            <Icon name="table" />Table
                        </button>
                        <button type="button" className={showVisual ? "on" : ""} aria-pressed={showVisual} disabled={!tabId} data-testid="toggle-visual" onClick={() => toggleShown("showVisual")}>
                            <Icon name="vcol" />Visual
                        </button>
                    </span>
                )}
                <span className="sp" />
                {running && <span className="stat" role="status" data-testid="run-status"><span className="xp-res-spinner" aria-hidden />Running…</span>}
                {viewActive && (
                    <span className="stat">
                        <span className="pill brand" data-testid="view-applied">{applied === "sort" ? "Sorted" : applied === "filter" ? "Filtered" : "Sorted and filtered"}</span>
                        <button type="button" className="lnk" data-testid="clear-view" onClick={() => setGridView(EMPTY_GRID_VIEW)}>Clear all</button>
                    </span>
                )}
                {success && shown && (
                    <>
                        <span className="stat" data-testid="row-count">
                            {shown.rows.length === shown.totalRows
                                ? <><b>{count(shown.totalRows)}</b> {plural(shown.totalRows, "row")}</>
                                : <><b>{count(shown.rows.length)}</b> of <b>{count(shown.totalRows)}</b> {plural(shown.totalRows, "row")}</>}
                        </span>
                        <span className="stat" data-testid="column-count"><b>{count(columns.length)}</b> {plural(columns.length, "column")}</span>
                    </>
                )}
                {outcome && <span className="stat" title="How long the last run took" data-testid="run-duration"><Icon name="timer" /><b>{count(outcome.durationMs)} ms</b></span>}
                <button type="button" aria-label={collapsed ? "Expand results" : "Collapse results"} aria-expanded={!collapsed} onClick={() => updateLayout((layout) => toggleCollapsed(layout, "results"))}>
                    <Icon name={collapsed ? "chevUU" : "chevDD"} className="mut" />
                </button>
            </div>

            {!collapsed && resultsTab === "messages" && (
                <div className="res-b" id="xp-res-panel" role="tabpanel" aria-labelledby="xp-res-tab-messages">
                    <MessagesView messages={messages} />
                </div>
            )}

            {!collapsed && resultsTab === "results" && (
                // While a query runs, what is here belongs to the run before it: it is dimmed and put out of reach where it lies, so nothing moves when the run starts or ends.
                <div className="xp-res-view" id="xp-res-panel" role="tabpanel" aria-labelledby="xp-res-tab-results" aria-busy={running} data-running={running || undefined}>
                    {failedSince && (
                        <div className="xp-res-note" data-testid="stale-notice" inert={running}>
                            <Icon name="info" size={14} />
                            <span>The last run {failedSince === "cancelled" ? "was cancelled" : "failed"}, so this is the result of the run before it.</span>
                            <button type="button" className="lnk" onClick={() => setResultsTab("messages")}>Show messages</button>
                        </div>
                    )}
                    {success?.rowLimitReached && (
                        <div className="xp-res-note warn" data-testid="row-limit-notice" inert={running}>
                            <Icon name="warn" size={14} />
                            <span>
                                {success.result.totalRows === undefined
                                    ? "The row limit was reached, so more rows may exist."
                                    : `The row limit was reached: these are the first ${success.result.rows.length.toLocaleString("en")} of ${success.result.totalRows.toLocaleString("en")} rows.`}
                                {truncatedView && <span data-testid="in-place-warning"> The {applied} only {applied.includes(" and ") ? "cover" : "covers"} the rows returned.</span>}
                            </span>
                            {canAddAll && <button type="button" className="lnk" data-testid="add-to-query" onClick={() => addToQuery()}>Add to query</button>}
                        </div>
                    )}
                    <div className={`res-b${showTable && showVisual ? " split" : ""}`} ref={body} style={{ "--xp-viz-share": visualShare } as React.CSSProperties} inert={running}>
                        {success && shown ? (
                            <>
                                {showTable && tabId && (
                                    <ResultsGrid
                                        result={success.result}
                                        columns={columns}
                                        rows={shown.rows}
                                        view={gridView}
                                        resized={resizedByTab[tabId] ?? null}
                                        busy={running}
                                        canAddToQuery={(columnName) => canAddToQuery && hasAdditions(additionsFor(columnName))}
                                        onViewChange={setGridView}
                                        onResizedChange={(resized) => setResizedByTab((all) => ({ ...all, [tabId]: resized }))}
                                        onAddToQuery={addToQuery}
                                        onClearView={() => setGridView(EMPTY_GRID_VIEW)}
                                    />
                                )}
                                {showTable && showVisual && (
                                    <Divider
                                        orientation="vertical"
                                        label="Resize the table and the visual"
                                        value={Math.round(visualShare * 100)}
                                        valueText={`The visual takes ${Math.round(visualShare * 100)} percent of the results`}
                                        onStart={startDivide}
                                        onReset={() => updateLayout((current) => ({ ...current, visualShare: DEFAULT_LAYOUT.visualShare }))}
                                    />
                                )}
                                {showVisual && (
                                    <ResultVisual
                                        resultColumns={resultColumns}
                                        columns={columns}
                                        rows={shown.rows}
                                        settings={visual}
                                        onChange={changeVisual}
                                        query={ownQuery}
                                        run={visualRun}
                                        metadata={metadata}
                                        onRefresh={() => void loadVisual(visual, true)}
                                        onCancel={cancelRun}
                                        onOpenAsQuery={openAsQuery}
                                        autoRefresh={autoRefresh}
                                        onAutoRefreshChange={setAutoRefresh}
                                    />
                                )}
                            </>
                        ) : !running && (
                            <div className="xp-placeholder" data-testid="results-empty">
                                {outcome?.status === "error" ? (
                                    <>The last run did not return a result. <button type="button" className="lnk" onClick={() => setResultsTab("messages")}>Show messages</button></>
                                ) : "Your query results will show up here."}
                            </div>
                        )}
                    </div>
                    {/* The header's status is the one announced; this says the same to someone looking at the results. */}
                    {running && (
                        <div className="xp-res-running" data-testid="results-running" aria-hidden>
                            <span className="xp-res-running-card"><span className="xp-res-spinner" />Running the query…</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
