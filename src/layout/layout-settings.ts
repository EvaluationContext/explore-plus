/** The three canvas views, in the order they sit side by side. */
export const VIEW_KEYS = ["builder", "dax", "model"] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];

export type PaneKey = "queries" | "data" | "results";

/** The layout choices remembered per viewer. Stored under `LAYOUT_SETTING_KEY`. */
export interface LayoutSettings {
    readonly views: Readonly<Record<ViewKey, boolean>>;
    readonly collapsed: Readonly<Record<PaneKey, boolean>>;
    /**
     * The DAX editor's text size as a percentage, 100 = default size. Nothing else follows it, and it is changed
     * from the editor only. It keeps the name `zoom` so that layouts already stored still load.
     */
    readonly zoom: number;
    /**
     * How the canvas width is shared between the views that are showing. A share, not a width, so the views
     * follow the window: 1 is the width a view has when all those showing are equal. A hidden view keeps its share.
     */
    readonly viewSizes: Readonly<Record<ViewKey, number>>;
    /** Height of the results in pixels. The results give way when the window is too short for it. */
    readonly resultsHeight: number;
    /** The visual's part of the results' width while the table is beside it, from 0 to 1. */
    readonly visualShare: number;
    /**
     * Whether the visual asks the model for new rows by itself when a change of its fields needs them.
     * Off to begin with: each such change is then a query against the model, and the viewer may be making several.
     */
    readonly visualAutoRefresh: boolean;
}

export const LAYOUT_SETTING_KEY = "layout";
/** The smallest and the largest the editor's text gets, as percentages. */
export const ZOOM_MIN = 50;
export const ZOOM_MAX = 300;
/** The narrowest a divider makes a view, in pixels: the builder's rows and the editor's find control still fit. */
export const VIEW_MIN_WIDTH = 200;
/** The shortest a divider makes the results, in pixels: their header and a few rows. */
export const RESULTS_MIN_HEIGHT = 120;
/** The shortest a divider makes the canvas, in pixels: a view's header, a few lines of the query, and room for the model diagram to fit. */
export const CANVAS_MIN_HEIGHT = 200;
/** The narrowest a divider makes the table or the visual, in pixels: a column or two, and the visual's pickers. */
export const RESULT_PART_MIN_WIDTH = 220;
/** A stored share outside these is taken as damaged. Dragging cannot reach them on any real screen. */
const SHARE_MIN = 0.05;
const SHARE_MAX = 20;

export const DEFAULT_LAYOUT: LayoutSettings = {
    views: { builder: true, dax: true, model: false },
    collapsed: { queries: false, data: false, results: false },
    zoom: 100,
    viewSizes: { builder: 1, dax: 1, model: 1 },
    resultsHeight: 330,
    visualShare: 0.5,
    visualAutoRefresh: false,
};

/** Toggles one view, refusing to turn off the last one that is on. */
export function toggleView(layout: LayoutSettings, view: ViewKey): LayoutSettings {
    const next = { ...layout.views, [view]: !layout.views[view] };
    if (!VIEW_KEYS.some((key) => next[key])) return layout;
    return { ...layout, views: next };
}

export function toggleCollapsed(layout: LayoutSettings, pane: PaneKey): LayoutSettings {
    return { ...layout, collapsed: { ...layout.collapsed, [pane]: !layout.collapsed[pane] } };
}

export function setCollapsed(layout: LayoutSettings, pane: PaneKey, collapsed: boolean): LayoutSettings {
    return layout.collapsed[pane] === collapsed ? layout : { ...layout, collapsed: { ...layout.collapsed, [pane]: collapsed } };
}

/** Sets the editor's text size, between `ZOOM_MIN` and `ZOOM_MAX`. */
export function setZoom(layout: LayoutSettings, zoom: number): LayoutSettings {
    const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(zoom)));
    return clamped === layout.zoom ? layout : { ...layout, zoom: clamped };
}

/**
 * Moves the divider between two neighbouring views so that the left one is `leftWidth` pixels wide. The two share
 * the width they already had between them, and neither goes below `VIEW_MIN_WIDTH`.
 * `widths` is the width on screen of every view that is showing: the shares are worked out from what the viewer sees,
 * which is not always what the stored shares say (a view may be sitting at its minimum).
 */
export function resizeViews(layout: LayoutSettings, widths: Readonly<Partial<Record<ViewKey, number>>>, left: ViewKey, right: ViewKey, leftWidth: number): LayoutSettings {
    const both = (widths[left] ?? 0) + (widths[right] ?? 0);
    // No room for two views at their minimum: there is nowhere for the divider to go.
    if (both < 2 * VIEW_MIN_WIDTH) return layout;
    const newLeft = Math.min(both - VIEW_MIN_WIDTH, Math.max(VIEW_MIN_WIDTH, leftWidth));
    const next: Partial<Record<ViewKey, number>> = { ...widths, [left]: newLeft, [right]: both - newLeft };
    const shown = VIEW_KEYS.filter((key) => next[key] !== undefined);
    const mean = shown.reduce((sum, key) => sum + next[key]!, 0) / shown.length;
    const viewSizes = { ...layout.viewSizes };
    for (const key of shown) viewSizes[key] = Math.round((next[key]! / mean) * 1000) / 1000;
    return { ...layout, viewSizes };
}

/** Sets the height of the results, between `RESULTS_MIN_HEIGHT` and `max`: the most the window has room for. */
export function setResultsHeight(layout: LayoutSettings, height: number, max = Infinity): LayoutSettings {
    const clamped = Math.round(Math.max(RESULTS_MIN_HEIGHT, Math.min(max, height)));
    return clamped === layout.resultsHeight ? layout : { ...layout, resultsHeight: clamped };
}

/**
 * Moves the divider between the table and the visual so that the visual is `visualWidth` pixels of the `both` they
 * share. Neither goes below `RESULT_PART_MIN_WIDTH`; with no room for two at that width the divider stays where it is.
 */
export function setVisualShare(layout: LayoutSettings, visualWidth: number, both: number): LayoutSettings {
    if (both < 2 * RESULT_PART_MIN_WIDTH) return layout;
    const width = Math.min(both - RESULT_PART_MIN_WIDTH, Math.max(RESULT_PART_MIN_WIDTH, visualWidth));
    const visualShare = Math.round((width / both) * 1000) / 1000;
    return visualShare === layout.visualShare ? layout : { ...layout, visualShare };
}

/** Accepts whatever was stored and returns a complete, valid layout, so an old or damaged setting cannot break start-up. */
export function sanitizeLayout(stored: unknown): LayoutSettings {
    if (!stored || typeof stored !== "object") return DEFAULT_LAYOUT;
    const raw = stored as { views?: Record<string, unknown>; collapsed?: Record<string, unknown>; zoom?: unknown; viewSizes?: Record<string, unknown>; resultsHeight?: unknown; visualShare?: unknown; visualAutoRefresh?: unknown };
    const views = { ...DEFAULT_LAYOUT.views };
    for (const key of VIEW_KEYS) if (typeof raw.views?.[key] === "boolean") views[key] = raw.views[key] as boolean;
    if (!VIEW_KEYS.some((key) => views[key])) views.dax = true;
    const collapsed = { ...DEFAULT_LAYOUT.collapsed };
    for (const key of ["queries", "data", "results"] as const) if (typeof raw.collapsed?.[key] === "boolean") collapsed[key] = raw.collapsed[key] as boolean;
    const zoom = typeof raw.zoom === "number" && Number.isFinite(raw.zoom) ? raw.zoom : DEFAULT_LAYOUT.zoom;
    const viewSizes = { ...DEFAULT_LAYOUT.viewSizes };
    for (const key of VIEW_KEYS) {
        const share = raw.viewSizes?.[key];
        if (typeof share === "number" && share >= SHARE_MIN && share <= SHARE_MAX) viewSizes[key] = share;
    }
    const resultsHeight = typeof raw.resultsHeight === "number" && Number.isFinite(raw.resultsHeight) ? raw.resultsHeight : DEFAULT_LAYOUT.resultsHeight;
    const visualShare = typeof raw.visualShare === "number" && raw.visualShare > 0 && raw.visualShare < 1 ? raw.visualShare : DEFAULT_LAYOUT.visualShare;
    const visualAutoRefresh = raw.visualAutoRefresh === true;
    return setResultsHeight(setZoom({ ...DEFAULT_LAYOUT, views, collapsed, viewSizes, visualShare, visualAutoRefresh }, zoom), resultsHeight);
}
