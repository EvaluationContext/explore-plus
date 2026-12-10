import { describe, expect, it } from "vitest";
import { FLYOUT_SIZE, MENU_SIZE, placeBelow, placeFlyout } from "./placement";

const viewport = { width: 1600, height: 1000 };
const size = { width: 200, height: 100 };

describe("placeBelow", () => {
    it("hangs below the anchor when there is room", () => {
        expect(placeBelow({ x: 40, top: 100, bottom: 124 }, size, viewport)).toEqual({ left: 40, top: 124 });
    });

    it("goes above the anchor when there is no room below", () => {
        expect(placeBelow({ x: 40, top: 950, bottom: 974 }, size, viewport)).toEqual({ left: 40, bottom: 50 });
    });

    it("stays inside the viewport when neither side has room", () => {
        expect(placeBelow({ x: 40, top: 60, bottom: 84 }, size, { width: 1600, height: 150 })).toEqual({ left: 40, top: 46 });
    });

    it("keeps its whole width on screen", () => {
        expect(placeBelow({ x: 1550, top: 100, bottom: 124 }, size, viewport).left).toBe(1396);
        expect(placeBelow({ x: -20, top: 100, bottom: 124 }, size, viewport).left).toBe(4);
    });
});

describe("placeFlyout", () => {
    it("opens to the right, level with the Version history item", () => {
        expect(placeFlyout({ left: 120, top: 200 }, viewport)).toEqual({ side: "right", top: 84 });
    });

    it("moves up when it would run off the bottom", () => {
        const flyout = placeFlyout({ left: 120, top: 700 }, viewport);
        expect(flyout.side).toBe("right");
        expect(700 + flyout.top + FLYOUT_SIZE.height).toBeLessThanOrEqual(viewport.height);
    });

    it("works from a menu that was placed above its anchor", () => {
        const flyout = placeFlyout({ left: 120, bottom: 20 }, viewport);
        const menuTop = viewport.height - 20 - MENU_SIZE.height;
        expect(menuTop + flyout.top + FLYOUT_SIZE.height).toBeLessThanOrEqual(viewport.height);
    });

    it("opens to the left when the right has no room", () => {
        expect(placeFlyout({ left: 1300, top: 200 }, viewport).side).toBe("left");
    });

    it("never starts above the top of the viewport", () => {
        const flyout = placeFlyout({ left: 120, top: 100 }, { width: 1600, height: 300 });
        expect(100 + flyout.top).toBeGreaterThanOrEqual(0);
    });
});
