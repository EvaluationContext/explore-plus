import { useServices } from "@/app/services";
import { selectActiveTab, selectActiveTabId, selectModelTabs, selectSelectedModel, useApp } from "@/app/store";
import { hasQueryToRun } from "@/app/tab";
import { BuilderNotice } from "@/builder/BuilderNotice";
import { BuilderView } from "@/builder/BuilderView";
import { DefineMenu } from "@/builder/DefineMenu";
import { EditorRibbonButtons } from "@/editor/EditorRibbonButtons";
import { EditorView } from "@/editor/EditorView";
import { ExcelRibbonButtons } from "@/excel/ExcelRibbonButtons";
import { DataPane } from "@/model/DataPane";
import { ModelPicker } from "@/model/ModelPicker";
import { ModelView } from "@/model/ModelView";
import { QUERY_TIMEOUT_MS } from "@/model/types";
import { QueriesList } from "@/queries/QueriesList";
import { QueryTabs } from "@/queries/QueryTabs";
import { SaveButton } from "@/queries/SaveButton";
import { ResultsPanel } from "@/results/ResultsPanel";
import { Fragment, lazy, memo, Suspense, useRef, useState } from "react";
import { Divider, type MoveDivider } from "./Divider";
import { HelpRibbon } from "./HelpRibbon";
import { Icon, type IconName } from "./Icon";
import {
    CANVAS_MIN_HEIGHT, DEFAULT_LAYOUT, RESULTS_MIN_HEIGHT, resizeViews, setResultsHeight, toggleCollapsed, toggleView,
    VIEW_KEYS, VIEW_MIN_WIDTH, type LayoutSettings, type PaneKey, type ViewKey,
} from "./layout-settings";
import "./shell.css";
import "./shell.extra.css";

const VIEWS: Record<ViewKey, { label: string; title: string; icon: IconName; component: () => React.ReactNode }> = {
    builder: { label: "Builder", title: "Builder", icon: "builder", component: BuilderView },
    dax: { label: "DAX query view", title: "DAX query", icon: "code", component: EditorView },
    model: { label: "Model view", title: "Model view", icon: "model", component: ModelView },
};

// Platform checks is off unless a deployment turns it on (src/spikes/available.ts). The switch is read here, and not
// through that module, because the bundler only leaves the checks' code out of a build when it can see the test.
const PlatformChecks = import.meta.env.VITE_RAYFIN_PLATFORM_CHECKS === "on" ? lazy(() => import("@/spikes/PlatformChecks").then((module) => ({ default: module.PlatformChecks }))) : null;

/**
 * The app's screen: ribbon, Queries and Data panes on the left, canvas, results, query tabs, status bar.
 * Each capability owns the component that fills its slot; this file only arranges them.
 */
export function Shell() {
    const [ribbonTab, setRibbonTab] = useState<"home" | "help">("home");
    const { contextNote } = useServices();
    return (
        <div className="xp-app app" data-testid="shell">
            <div className="rtabs" role="tablist" aria-label="Ribbon">
                <button type="button" className={`rt${ribbonTab === "home" ? " on" : ""}`} role="tab" aria-selected={ribbonTab === "home"} data-testid="ribbon-tab-home" onClick={() => setRibbonTab("home")}>Home</button>
                <button type="button" className={`rt${ribbonTab === "help" ? " on" : ""}`} role="tab" aria-selected={ribbonTab === "help"} data-testid="ribbon-tab-help" onClick={() => setRibbonTab("help")}>Help</button>
                <span className="sp" />
                {/* Who the queries run as. Fixture mode has no viewer, so its note says what the data is instead. */}
                <span className="who" data-testid="context-note">{contextNote}</span>
            </div>
            {/* The Home ribbon stays mounted while Help is shown, so its buttons keep their state and listeners. */}
            <div className="ribbon" role="toolbar" aria-label="Home" data-testid="region-ribbon" hidden={ribbonTab !== "home"}>
                <EditorRibbonButtons />
                <span className="sep" />
                <DefineMenu />
                <span className="sep" />
                <SaveButton />
                <ExcelRibbonButtons />
            </div>
            {ribbonTab === "help" && (
                <div className="ribbon" role="toolbar" aria-label="Help" data-testid="region-ribbon-help">
                    <HelpRibbon />
                    {PlatformChecks && (
                        <Suspense fallback={null}>
                            <PlatformChecks />
                        </Suspense>
                    )}
                </div>
            )}
            <div className="a-main">
                <SidePane pane="queries" title="Queries" testId="region-queries">
                    <ModelPicker />
                    <QueriesList />
                </SidePane>
                <SidePane pane="data" title="Data" testId="region-data">
                    <DataPane />
                </SidePane>
                <CenterColumn
                    above={<><BuilderNotice /><RunBar /><Canvas /></>}
                    below={<><ResultsPanel /><QueryTabs /></>}
                />
            </div>
            <StatusBar />
        </div>
    );
}

function SidePane({ pane, title, testId, children }: { pane: Exclude<PaneKey, "results">; title: string; testId: string; children: React.ReactNode }) {
    const collapsed = useApp((s) => s.layout.collapsed[pane]);
    const updateLayout = useApp((s) => s.updateLayout);
    const toggle = () => updateLayout((layout) => toggleCollapsed(layout, pane));

    if (collapsed) {
        return (
            <aside className="side collapsed" data-testid={testId} data-collapsed="true" aria-label={title}>
                <button type="button" className="xp-expand" aria-label={`Expand ${title} pane`} onClick={toggle}>
                    <Icon name="chevRR" size={14} />
                    <span>{title}</span>
                </button>
            </aside>
        );
    }
    return (
        <aside className={`side ${pane === "queries" ? "q" : "d"}`} data-testid={testId} data-collapsed="false" aria-label={title}>
            <div className="ph">
                {title}
                <span className="sp" />
                <button type="button" aria-label={`Collapse ${title} pane`} onClick={toggle}><Icon name="chevLL" size={14} /></button>
            </div>
            {children}
        </aside>
    );
}

/** Run, Cancel and the row limit, above the canvas as in DAX query view. Run executes the DAX shown in the editor. */
function RunBar() {
    const tab = useApp(selectActiveTab);
    const run = useApp((s) => s.run);
    const cancelRun = useApp((s) => s.cancelRun);
    const setRowLimit = useApp((s) => s.setRowLimit);
    // The visual's own query follows the query's, and Cancel stops waiting for either.
    const running = !!tab && (tab.result.running || !!tab.visualRun?.running);
    const canRun = !!tab && !running && hasQueryToRun(tab.content);

    return (
        <div className="runbar" data-testid="region-runbar">
            <button type="button" className="btn run" data-testid="run-button" disabled={!canRun} onClick={() => void run()}>
                <Icon name="play" />Run
            </button>
            <button type="button" className={`btn${running ? "" : " dis"}`} data-testid="cancel-button" disabled={!running} onClick={cancelRun}>
                <Icon name="stop" />Cancel
            </button>
            <span className="sp" />
            <label className="mut" htmlFor="xp-row-limit">Row limit</label>
            <input
                id="xp-row-limit"
                className="inp xp-row-limit"
                data-testid="row-limit"
                type="number"
                min={1}
                step={1}
                disabled={!tab || tab.readOnly}
                value={tab?.content.rowLimit ?? ""}
                onChange={(event) => setRowLimit(Number(event.target.value))}
            />
        </div>
    );
}

/**
 * The column between the side panes: the canvas above, the results below, and the divider that sets the height of the results.
 * What sits above and below is passed in already built, so dragging the divider re-renders none of it.
 */
function CenterColumn({ above, below }: { above: React.ReactNode; below: React.ReactNode }) {
    const layout = useApp((s) => s.layout);
    const updateLayout = useApp((s) => s.updateLayout);
    const column = useRef<HTMLElement>(null);
    /** The height while the divider is being dragged. It is saved when the divider is let go. */
    const [dragged, setDragged] = useState<number | null>(null);
    const height = dragged ?? layout.resultsHeight;
    const collapsed = layout.collapsed.results;

    const start = (): MoveDivider => {
        const heightOf = (selector: string) => column.current?.querySelector(`:scope > ${selector}`)?.getBoundingClientRect().height ?? 0;
        // Measured, because the results are shorter than their stored height when the window is.
        const from = heightOf(".results");
        const max = from + heightOf(".panes") - CANVAS_MIN_HEIGHT;
        return (delta, done) => {
            const resize = (current: LayoutSettings) => setResultsHeight(current, from - delta, max);
            if (done) updateLayout(resize);
            setDragged(done ? null : resize(layout).resultsHeight);
        };
    };

    // The sizes go to the style sheet as variables, so the limits there and the limits of a drag are the same numbers.
    const sizes = { "--xp-results-h": `${height}px`, "--xp-results-min": `${RESULTS_MIN_HEIGHT}px`, "--xp-canvas-min": `${CANVAS_MIN_HEIGHT}px`, "--xp-view-min": `${VIEW_MIN_WIDTH}px` } as React.CSSProperties;
    return (
        <section className="center" ref={column} style={sizes}>
            {above}
            {!collapsed && (
                <Divider
                    orientation="horizontal"
                    label="Resize the results"
                    value={height}
                    valueText={`Results ${height} pixels high`}
                    onStart={start}
                    onReset={() => updateLayout((current) => setResultsHeight(current, DEFAULT_LAYOUT.resultsHeight))}
                />
            )}
            {below}
        </section>
    );
}

/** A view's header and content. Kept apart from its pane so that resizing the pane does not render the view again. */
const ViewBody = memo(function ViewBody({ view }: { view: ViewKey }) {
    const View = VIEWS[view].component;
    return (
        <>
            <div className="pane-h"><b>{VIEWS[view].title}</b></div>
            <View />
        </>
    );
});

function Canvas() {
    const layout = useApp((s) => s.layout);
    const updateLayout = useApp((s) => s.updateLayout);
    const panes = useRef<Partial<Record<ViewKey, HTMLDivElement | null>>>({});
    /** The shares while a divider is being dragged. They are saved when the divider is let go. */
    const [dragged, setDragged] = useState<LayoutSettings["viewSizes"] | null>(null);
    const sizes = dragged ?? layout.viewSizes;
    const shown = VIEW_KEYS.filter((key) => layout.views[key]);

    /** The width on screen of each view that is showing. */
    const measure = () => Object.fromEntries(shown.map((key) => [key, panes.current[key]?.getBoundingClientRect().width ?? 0])) as Partial<Record<ViewKey, number>>;
    const start = (left: ViewKey, right: ViewKey) => (): MoveDivider => {
        const widths = measure();
        return (delta, done) => {
            const resize = (current: LayoutSettings) => resizeViews(current, widths, left, right, widths[left]! + delta);
            if (done) updateLayout(resize);
            setDragged(done ? null : resize(layout).viewSizes);
        };
    };
    const equalise = (left: ViewKey, right: ViewKey) => {
        const widths = measure();
        updateLayout((current) => resizeViews(current, widths, left, right, (widths[left]! + widths[right]!) / 2));
    };

    return (
        <div className="panes" data-testid="region-canvas">
            {shown.map((key, index) => {
                const left = shown[index - 1];
                return (
                    <Fragment key={key}>
                        {left && (
                            <Divider
                                orientation="vertical"
                                label={`Resize ${VIEWS[left].title} and ${VIEWS[key].title}`}
                                value={Math.round((100 * sizes[left]) / (sizes[left] + sizes[key]))}
                                onStart={start(left, key)}
                                onReset={() => equalise(left, key)}
                            />
                        )}
                        <div className="pane" data-testid={`view-${key}`} ref={(element) => { panes.current[key] = element; }} style={{ flexGrow: sizes[key] }}>
                            <ViewBody view={key} />
                        </div>
                    </Fragment>
                );
            })}
        </div>
    );
}

function StatusBar() {
    const layout = useApp((s) => s.layout);
    const updateLayout = useApp((s) => s.updateLayout);
    const model = useApp(selectSelectedModel);
    const tabs = useApp(selectModelTabs);
    const activeId = useApp(selectActiveTabId);
    const position = tabs.findIndex((tab) => tab.id === activeId) + 1;

    return (
        <footer className="a-status" data-testid="region-status">
            <span className="vsw" role="group" aria-label="Views" data-testid="view-switcher">
                {VIEW_KEYS.map((key) => (
                    <button key={key} type="button" aria-pressed={layout.views[key]} className={layout.views[key] ? "on" : ""} data-testid={`view-toggle-${key}`} onClick={() => updateLayout((l) => toggleView(l, key))}>
                        <Icon name={VIEWS[key].icon} />
                        {VIEWS[key].label}
                    </button>
                ))}
            </span>
            <span className="sep" />
            <span data-testid="tab-position">{position > 0 ? `Query ${position} of ${tabs.length}` : "No query open"}</span>
            <span className="sp" />
            <span data-testid="status-model">{model ? model.name : "No model selected"}</span>
            <span>Timeout {QUERY_TIMEOUT_MS / 60000} min</span>
            <span>Read only: queries cannot change the model</span>
        </footer>
    );
}
