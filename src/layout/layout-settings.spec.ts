import { describe, expect, it } from "vitest";
import {
    DEFAULT_LAYOUT, RESULT_PART_MIN_WIDTH, RESULTS_MIN_HEIGHT, resizeViews, sanitizeLayout, setCollapsed, setResultsHeight, setVisualShare, setZoom, toggleCollapsed, toggleView,
    VIEW_MIN_WIDTH, ZOOM_MAX, ZOOM_MIN,
} from "./layout-settings";

describe("layout settings", () => {
    it("toggles a view on and off", () => {
        const withModel = toggleView(DEFAULT_LAYOUT, "model");
        expect(withModel.views).toEqual({ builder: true, dax: true, model: true });
        expect(toggleView(withModel, "builder").views).toEqual({ builder: false, dax: true, model: true });
    });

    it("refuses to turn off the last view", () => {
        const onlyDax = toggleView(DEFAULT_LAYOUT, "builder");
        expect(onlyDax.views).toEqual({ builder: false, dax: true, model: false });
        expect(toggleView(onlyDax, "dax")).toBe(onlyDax);
    });

    it("collapses panes independently", () => {
        const collapsed = toggleCollapsed(DEFAULT_LAYOUT, "data");
        expect(collapsed.collapsed).toEqual({ queries: false, data: true, results: false });
        expect(setCollapsed(collapsed, "data", true)).toBe(collapsed);
        expect(setCollapsed(collapsed, "data", false).collapsed.data).toBe(false);
    });

    it("keeps the editor's text size within its limits", () => {
        expect(setZoom(DEFAULT_LAYOUT, 10).zoom).toBe(ZOOM_MIN);
        expect(setZoom(DEFAULT_LAYOUT, 9999).zoom).toBe(ZOOM_MAX);
        expect(setZoom(DEFAULT_LAYOUT, 120.4).zoom).toBe(120);
    });

    it("moves the divider between two views within their combined width, stopping at the minimum", () => {
        // Builder and DAX showing, 500 pixels each; the model view is hidden and keeps the share it had.
        const start = { ...DEFAULT_LAYOUT, viewSizes: { builder: 1, dax: 1, model: 1.5 } };
        const widths = { builder: 500, dax: 500 };

        expect(resizeViews(start, widths, "builder", "dax", 600).viewSizes).toEqual({ builder: 1.2, dax: 0.8, model: 1.5 });
        expect(resizeViews(start, widths, "builder", "dax", 20).viewSizes.builder).toBe(VIEW_MIN_WIDTH / 500);
        expect(resizeViews(start, widths, "builder", "dax", 5000).viewSizes.dax).toBe(VIEW_MIN_WIDTH / 500);
        // With a third view showing, only the two beside the divider change.
        expect(resizeViews(DEFAULT_LAYOUT, { builder: 300, dax: 300, model: 300 }, "dax", "model", 400).viewSizes).toEqual({ builder: 1, dax: 1.333, model: 0.667 });
        // Two views too narrow to both be at the minimum stay as they are.
        expect(resizeViews(start, { builder: 150, dax: 150 }, "builder", "dax", 100)).toBe(start);
    });

    it("keeps the results between their minimum height and the room there is", () => {
        expect(setResultsHeight(DEFAULT_LAYOUT, 10).resultsHeight).toBe(RESULTS_MIN_HEIGHT);
        expect(setResultsHeight(DEFAULT_LAYOUT, 900, 640).resultsHeight).toBe(640);
    });

    it("moves the divider between the table and the visual, leaving each its minimum width", () => {
        expect(setVisualShare(DEFAULT_LAYOUT, 300, 1000).visualShare).toBe(0.3);
        expect(setVisualShare(DEFAULT_LAYOUT, 20, 1000).visualShare).toBe(RESULT_PART_MIN_WIDTH / 1000);
        expect(setVisualShare(DEFAULT_LAYOUT, 5000, 1000).visualShare).toBe(1 - RESULT_PART_MIN_WIDTH / 1000);
        // With no room for two at their minimum the divider stays where it is.
        expect(setVisualShare(DEFAULT_LAYOUT, 100, 300)).toBe(DEFAULT_LAYOUT);
    });

    it("keeps the visual's share and Auto refresh as stored, and takes a damaged one as never set", () => {
        expect(sanitizeLayout({ visualShare: 0.3, visualAutoRefresh: true })).toMatchObject({ visualShare: 0.3, visualAutoRefresh: true });
        expect(sanitizeLayout({ visualShare: 4, visualAutoRefresh: "yes" })).toMatchObject({ visualShare: 0.5, visualAutoRefresh: false });
    });

    it("repairs a stored layout that is missing, damaged, from before sizes were stored, or has no view on", () => {
        expect(sanitizeLayout(null)).toEqual(DEFAULT_LAYOUT);
        expect(sanitizeLayout("nonsense")).toEqual(DEFAULT_LAYOUT);
        expect(sanitizeLayout({ views: { builder: false, dax: false, model: false } }).views.dax).toBe(true);
        // A layout stored before views could be resized has no sizes.
        expect(sanitizeLayout({ collapsed: { queries: true }, zoom: 150 })).toEqual({
            ...DEFAULT_LAYOUT,
            collapsed: { queries: true, data: false, results: false },
            zoom: 150,
        });
        const damaged = sanitizeLayout({ viewSizes: { builder: 0, dax: "wide", model: 1.4 }, resultsHeight: -50 });
        expect(damaged.viewSizes).toEqual({ builder: 1, dax: 1, model: 1.4 });
        expect(damaged.resultsHeight).toBe(RESULTS_MIN_HEIGHT);
    });
});
