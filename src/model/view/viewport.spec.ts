import { describe, expect, it } from "vitest";
import { readCollapsed, readPositions, toSetting } from "./positions";
import { fitTransform, IDENTITY, SCALE_MAX, SCALE_MIN, zoomAt } from "./viewport";

describe("fitTransform", () => {
    const shown = (bounds: { x: number; y: number; width: number; height: number }, size: { width: number; height: number }) => {
        const view = fitTransform(bounds, size);
        return { view, left: bounds.x * view.scale + view.x, top: bounds.y * view.scale + view.y, right: (bounds.x + bounds.width) * view.scale + view.x, bottom: (bounds.y + bounds.height) * view.scale + view.y };
    };

    it("shrinks a diagram that is larger than the pane so all of it shows", () => {
        for (const size of [{ width: 360, height: 300 }, { width: 900, height: 200 }]) {
            const { view, left, top, right, bottom } = shown({ x: 16, y: 16, width: 532, height: 420 }, size);
            expect(view.scale).toBeLessThan(1);
            expect(left).toBeGreaterThanOrEqual(0);
            expect(top).toBeGreaterThanOrEqual(0);
            expect(right).toBeLessThanOrEqual(size.width);
            expect(bottom).toBeLessThanOrEqual(size.height);
        }
    });

    it("centres a diagram that already fits without enlarging it", () => {
        const { view, left, right, top, bottom } = shown({ x: -50, y: 400, width: 200, height: 100 }, { width: 1000, height: 600 });
        expect(view.scale).toBe(1);
        expect(left).toBeCloseTo(1000 - right);
        expect(top).toBeCloseTo(600 - bottom);
    });

    it("has nothing to fit before the pane is measured or when no card is drawn", () => {
        expect(fitTransform(null, { width: 100, height: 100 })).toBe(IDENTITY);
        expect(fitTransform({ x: 0, y: 0, width: 10, height: 10 }, null)).toBe(IDENTITY);
    });
});

describe("zoomAt", () => {
    it("keeps the point under the anchor where it is", () => {
        const view = { x: 30, y: -20, scale: 0.8 };
        const anchor = { x: 200, y: 150 };
        const zoomed = zoomAt(view, 1.5, anchor);
        expect(zoomed.scale).toBeCloseTo(1.2);
        expect((anchor.x - zoomed.x) / zoomed.scale).toBeCloseTo((anchor.x - view.x) / view.scale);
        expect((anchor.y - zoomed.y) / zoomed.scale).toBeCloseTo((anchor.y - view.y) / view.scale);
    });

    it("stops at the smallest and largest scale", () => {
        expect(zoomAt(IDENTITY, 100, { x: 0, y: 0 }).scale).toBe(SCALE_MAX);
        expect(zoomAt(IDENTITY, 0.001, { x: 0, y: 0 }).scale).toBe(SCALE_MIN);
    });
});

describe("remembered positions", () => {
    it("round-trip through the stored setting, with the collapsed tables", () => {
        const positions = new Map([["Sales", { x: 10, y: 20 }], ["Cost Centre", { x: -5.5, y: 0 }]]);
        const collapsed = new Set(["Cost Centre"]);
        const stored: unknown = JSON.parse(JSON.stringify(toSetting(positions, collapsed)));
        expect(stored).toEqual({ positions: { Sales: { x: 10, y: 20 }, "Cost Centre": { x: -5.5, y: 0 } }, collapsed: ["Cost Centre"] });
        expect(readPositions(stored)).toEqual(positions);
        expect(readCollapsed(stored)).toEqual(collapsed);
    });

    it("tell a viewer who has chosen nothing, whose tables start collapsed, from one who expanded every table", () => {
        expect(readCollapsed(null)).toBeNull();
        expect(readCollapsed(JSON.parse(JSON.stringify(toSetting(new Map(), new Set()))))).toEqual(new Set());
        // An arrangement stored before tables could be collapsed is the viewer's own too, with every table expanded.
        expect(readCollapsed({ positions: { Sales: { x: 10, y: 20 } } })).toEqual(new Set());
    });

    it("ignore anything stored that is not a position", () => {
        expect(readPositions(null).size).toBe(0);
        expect(readPositions("nonsense").size).toBe(0);
        expect(readPositions({ positions: [] }).size).toBe(0);
        expect(readPositions({ positions: { A: { x: 1, y: 2 }, B: { x: "1", y: 2 }, C: null, D: { x: 1 }, E: { x: Infinity, y: 0 } } })).toEqual(new Map([["A", { x: 1, y: 2 }]]));
    });
});
