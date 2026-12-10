import { describe, expect, it } from "vitest";
import { layoutModel, placeCards, type Box, type Point } from "./layout";
import { routeRelationships, type RelationshipRoute } from "./routing";
import { FIXTURE_MODEL_IDS, fixtureMetadata, relationship } from "./spec-models";

/** How far a point is from a box; 0 when it is inside. */
function distance(point: Point, box: Box): number {
    const dx = Math.max(box.x - point.x, 0, point.x - (box.x + box.width));
    const dy = Math.max(box.y - point.y, 0, point.y - (box.y + box.height));
    return Math.hypot(dx, dy);
}

interface Segment {
    readonly a: Point;
    readonly b: Point;
}

function segments(route: RelationshipRoute): Segment[] {
    return route.points.slice(0, -1).map((a, index) => ({ a, b: route.points[index + 1] }));
}

/** True when two segments run along the same line and share more than a point. */
function runsAlong(p: Segment, q: Segment): boolean {
    const along = (axis: "x" | "y", fixed: "x" | "y") =>
        p.a[fixed] === p.b[fixed] && q.a[fixed] === q.b[fixed] && p.a[fixed] === q.a[fixed] && Math.min(p.a[axis], p.b[axis]) < Math.max(q.a[axis], q.b[axis]) && Math.min(q.a[axis], q.b[axis]) < Math.max(p.a[axis], p.b[axis]);
    return along("x", "y") || along("y", "x");
}

function sharedStretches(routes: readonly RelationshipRoute[]): number {
    let shared = 0;
    routes.forEach((first, index) => {
        for (const second of routes.slice(index + 1)) for (const p of segments(first)) for (const q of segments(second)) if (runsAlong(p, q)) shared++;
    });
    return shared;
}

const box = (x: number, y: number, width = 124, height = 110): Box => ({ x, y, width, height });

describe("routeRelationships", () => {
    it.each(FIXTURE_MODEL_IDS)("joins the facing edges of the two cards of every relationship in %s", async (modelId) => {
        const metadata = await fixtureMetadata(modelId);
        const boxes = layoutModel(metadata);
        const routes = routeRelationships(metadata.relationships, boxes);
        expect(routes.map((route) => route.relationship)).toEqual(metadata.relationships);

        for (const route of routes) {
            const from = boxes.get(route.relationship.fromTable)!;
            const to = boxes.get(route.relationship.toTable)!;
            // Every segment is horizontal or vertical.
            for (const { a, b } of segments(route)) expect(a.x === b.x || a.y === b.y).toBe(true);
            // The line starts on the "from" card's edge and ends on the "to" card's edge.
            expect(distance(route.points[0], from)).toBe(0);
            expect(distance(route.points[route.points.length - 1], to)).toBe(0);
            // Each end marker sits just outside its own card, away from the other one.
            expect(distance(route.fromMarker, from)).toBeGreaterThan(0);
            expect(distance(route.fromMarker, from)).toBeLessThanOrEqual(8);
            expect(distance(route.fromMarker, to)).toBeGreaterThan(30);
            expect(distance(route.toMarker, to)).toBeGreaterThan(0);
            expect(distance(route.toMarker, to)).toBeLessThanOrEqual(8);
            expect(distance(route.toMarker, from)).toBeGreaterThan(30);
            // The direction marker is on the line, clear of both cards and both end markers.
            expect(segments(route).some(({ a, b }) => distance(route.midMarker, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }) === 0)).toBe(true);
            expect(distance(route.midMarker, from)).toBeGreaterThan(12);
            expect(distance(route.midMarker, to)).toBeGreaterThan(12);
        }
        expect(sharedStretches(routes)).toBe(0);
    });

    it("draws Retail Sales as in the mockup: straight down from each dimension, then across into the top of Sales", async () => {
        const metadata = await fixtureMetadata("retailSales");
        const boxes = layoutModel(metadata);
        const routes = routeRelationships(metadata.relationships, boxes);
        const sales = boxes.get("Sales")!;

        for (const route of routes) {
            const dimension = boxes.get(route.relationship.toTable)!;
            expect(route.points[0].y).toBe(sales.y);
            expect(route.points[route.points.length - 1]).toEqual({ x: dimension.x + dimension.width / 2, y: dimension.y + dimension.height });
            // Sales is filtered by the dimension, which is above it.
            expect(route.towardFrom).toBe("down");
        }
        // The lines arrive along the top of Sales in the order of the dimensions above, so they do not cross.
        const arrivals = routes.map((route) => route.points[0].x);
        expect(arrivals).toEqual([...arrivals].sort((a, b) => a - b));
        expect(new Set(arrivals).size).toBe(metadata.relationships.length);
    });

    it("gives two relationships between the same tables distinct paths", async () => {
        const metadata = await fixtureMetadata("financePnl");
        const boxes = layoutModel(metadata);
        const routes = routeRelationships(metadata.relationships, boxes);
        const toCalendar = routes.filter((route) => route.relationship.toTable === "Calendar");
        expect(toCalendar.map((route) => route.relationship.isActive)).toEqual([true, false]);

        const [active, inactive] = toCalendar;
        expect(active.path).not.toBe(inactive.path);
        expect(sharedStretches(toCalendar)).toBe(0);
        expect(active.points[0]).not.toEqual(inactive.points[0]);
        expect(active.points[active.points.length - 1]).not.toEqual(inactive.points[inactive.points.length - 1]);
        for (const marker of ["fromMarker", "toMarker", "midMarker"] as const) expect(active[marker]).not.toEqual(inactive[marker]);
    });

    it("keeps parallel relationships apart wherever the viewer has moved the cards", async () => {
        const metadata = await fixtureMetadata("financePnl");
        const auto = layoutModel(metadata);
        const ledger = auto.get("Ledger")!;
        for (const position of [{ x: ledger.x + 400, y: ledger.y }, { x: ledger.x - 300, y: ledger.y + 40 }, { x: ledger.x, y: ledger.y + 500 }, { x: ledger.x + 20, y: ledger.y + 20 }]) {
            const boxes = placeCards(auto, new Map([["Calendar", position]]));
            const routes = routeRelationships(metadata.relationships, boxes).filter((route) => route.relationship.toTable === "Calendar");
            expect(routes).toHaveLength(2);
            expect(routes[0].path).not.toBe(routes[1].path);
            expect(sharedStretches(routes)).toBe(0);
        }
    });

    it("uses the side edges for cards that are side by side", () => {
        const boxes = new Map([["Sales", box(0, 0)], ["Date", box(300, 20)]]);
        const [route] = routeRelationships([relationship("Sales", "Date")], boxes);
        expect(route.points[0].x).toBe(124);
        expect(route.points[route.points.length - 1].x).toBe(300);
        expect(route.fromMarker.x).toBe(131);
        expect(route.toMarker.x).toBe(293);
        // Date is to the right, so its filter flows left towards Sales.
        expect(route.towardFrom).toBe("left");
    });

    it("points the direction marker towards the from table", () => {
        const above = routeRelationships([relationship("Sales", "Date")], new Map([["Sales", box(0, 0)], ["Date", box(0, 300)]]));
        expect(above[0].towardFrom).toBe("up");
        const below = routeRelationships([relationship("Sales", "Date")], new Map([["Sales", box(0, 300)], ["Date", box(0, 0)]]));
        expect(below[0].towardFrom).toBe("down");
    });

    it("leaves out relationships whose tables are not drawn, and a table related to itself", () => {
        const boxes = new Map([["Sales", box(0, 300)], ["Date", box(0, 0)]]);
        const routes = routeRelationships([relationship("Sales", "Product"), relationship("Sales", "Sales"), relationship("Sales", "Date")], boxes);
        expect(routes.map((route) => route.relationship.toTable)).toEqual(["Date"]);
    });

    it("still gives overlapping cards an orthogonal line", () => {
        const boxes = new Map([["Sales", box(0, 0)], ["Date", box(40, 40)]]);
        const [route] = routeRelationships([relationship("Sales", "Date")], boxes);
        for (const { a, b } of segments(route)) expect(a.x === b.x || a.y === b.y).toBe(true);
    });

    it("bends lines into different cards on different lanes when they would run along each other", () => {
        // Two fact tables below two dimensions, each related to both.
        const boxes = new Map([["D1", box(0, 0)], ["D2", box(140, 0)], ["F1", box(300, 220)], ["F2", box(440, 220)]]);
        const relationships = ["F1", "F2"].flatMap((fact) => ["D1", "D2"].map((dimension) => relationship(fact, dimension)));
        expect(sharedStretches(routeRelationships(relationships, boxes))).toBe(0);
    });
});
