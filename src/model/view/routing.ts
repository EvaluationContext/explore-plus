import type { ModelRelationship } from "@/model/types";
import type { Box, Point } from "./layout";

export type Side = "top" | "bottom" | "left" | "right";
export type Direction = "up" | "down" | "left" | "right";

export interface RelationshipRoute {
    readonly relationship: ModelRelationship;
    /** The corners of the line, from the "from" table's card to the "to" table's card. Every segment is horizontal or vertical. */
    readonly points: readonly Point[];
    /** `points` as an SVG path. */
    readonly path: string;
    /** Centres of the cardinality markers, just outside the "from" and the "to" card. */
    readonly fromMarker: Point;
    readonly toMarker: Point;
    /** Centre of the filter direction marker. */
    readonly midMarker: Point;
    /** Which way along the line leads to the "from" table at `midMarker`. */
    readonly towardFrom: Direction;
}

/** Cards need at least this much space between them for a line to leave one edge and reach the facing edge. */
const MIN_GAP = 24;
const PORT_SPACING = 24;
/** Lines keep this far from a card's corners. */
const PORT_INSET = 12;
/** The first bend is this far from the card the lines fan into; each further line bends one step earlier. */
const LANE_FIRST = 32;
const LANE_STEP = 18;
const LANE_MARGIN = 20;
/** End markers are 12px squares touching the card. */
const END_MARKER_OFFSET = 7;
const END_MARKER_SPAN = 14;
/** The shortest stretch of line the direction marker is put on when there is a choice. */
const MID_MARKER_ROOM = 24;

interface Sides {
    readonly from: Side;
    readonly to: Side;
}

function chooseSides(a: Box, b: Box): Sides {
    if (a.y + a.height + MIN_GAP <= b.y) return { from: "bottom", to: "top" };
    if (b.y + b.height + MIN_GAP <= a.y) return { from: "top", to: "bottom" };
    if (a.x + a.width + MIN_GAP <= b.x) return { from: "right", to: "left" };
    if (b.x + b.width + MIN_GAP <= a.x) return { from: "left", to: "right" };
    // The cards overlap or nearly touch, so no edges face each other across a gap. Go by where the centres are.
    const dx = b.x + b.width / 2 - (a.x + a.width / 2);
    const dy = b.y + b.height / 2 - (a.y + a.height / 2);
    if (Math.abs(dy) >= Math.abs(dx)) return dy >= 0 ? { from: "bottom", to: "top" } : { from: "top", to: "bottom" };
    return dx >= 0 ? { from: "right", to: "left" } : { from: "left", to: "right" };
}

const isVertical = (side: Side) => side === "top" || side === "bottom";

/**
 * A point in the frame the bends are worked out in: `main` runs between the two cards, `cross` along their facing edges.
 * For cards above one another that is (y, x); for cards side by side it is (x, y).
 */
interface FramePoint {
    readonly main: number;
    readonly cross: number;
}

interface Plan {
    readonly relationship: ModelRelationship;
    readonly index: number;
    readonly sides: Sides;
    readonly vertical: boolean;
    from: FramePoint;
    to: FramePoint;
}

interface Attachment {
    readonly plan: Plan;
    readonly end: "from" | "to";
    /** Where the card at the other end is, along this side. */
    readonly other: number;
}

const round = (value: number) => Math.round(value * 10) / 10;

function direction(from: Point, to: Point): Direction {
    if (from.x === to.x) return to.y >= from.y ? "down" : "up";
    return to.x >= from.x ? "right" : "left";
}

function step(point: Point, toward: Direction, distance: number): Point {
    if (toward === "up") return { x: point.x, y: point.y - distance };
    if (toward === "down") return { x: point.x, y: point.y + distance };
    if (toward === "left") return { x: point.x - distance, y: point.y };
    return { x: point.x + distance, y: point.y };
}

const OPPOSITE: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };

/** Where the direction marker goes: clear of the end markers, on the straight run next to a card when that is long enough. */
function midMarker(points: readonly Point[]): { at: Point; towardFrom: Direction } {
    const last = points.length - 2;
    const stretches = points.slice(0, -1).map((start, index) => {
        const end = points[index + 1];
        const along = direction(start, end);
        const length = Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
        const head = index === 0 ? Math.min(END_MARKER_SPAN, length / 2) : 0;
        const tail = index === last ? Math.min(END_MARKER_SPAN, length / 2) : 0;
        return { start, along, room: length - head - tail, middle: head + (length - head - tail) / 2 };
    });
    // As in the mockup the marker goes beside the "to" card, so the markers of a star's lines line up under its dimensions.
    // Failing that beside the "from" card, and failing that wherever there is most room.
    const chosen = [stretches[last], stretches[0]].find((stretch) => stretch.room >= MID_MARKER_ROOM) ?? stretches.reduce((best, stretch) => (stretch.room > best.room ? stretch : best));
    const at = step(chosen.start, chosen.along, chosen.middle);
    return { at: { x: round(at.x), y: round(at.y) }, towardFrom: OPPOSITE[chosen.along] };
}

function toPath(points: readonly Point[]): string {
    return points.map((point, index) => (index === 0 ? `M${point.x} ${point.y}` : point.x === points[index - 1].x ? `V${point.y}` : `H${point.x}`)).join("");
}

/**
 * An orthogonal line for every relationship whose two cards are in `boxes`, joining the cards' nearest facing edges.
 * Lines that meet the same edge are spread along it, in the order of the cards they come from, so they do not cross
 * on the way in and two relationships between the same pair of tables run side by side instead of on top of each other.
 */
export function routeRelationships(relationships: readonly ModelRelationship[], boxes: ReadonlyMap<string, Box>): RelationshipRoute[] {
    const plans: Plan[] = [];
    const attachments = new Map<string, Attachment[]>();
    const sideKey = (table: string, side: Side) => `${side}:${table}`;

    relationships.forEach((relationship, index) => {
        const a = boxes.get(relationship.fromTable);
        const b = boxes.get(relationship.toTable);
        if (!a || !b || relationship.fromTable === relationship.toTable) return;
        const sides = chooseSides(a, b);
        const vertical = isVertical(sides.from);
        const plan: Plan = { relationship, index, sides, vertical, from: { main: 0, cross: 0 }, to: { main: 0, cross: 0 } };
        plans.push(plan);
        const centre = (box: Box) => (vertical ? box.x + box.width / 2 : box.y + box.height / 2);
        for (const [end, table, other] of [["from", relationship.fromTable, centre(b)], ["to", relationship.toTable, centre(a)]] as const) {
            const key = sideKey(table, sides[end]);
            attachments.set(key, [...(attachments.get(key) ?? []), { plan, end, other }]);
        }
    });

    // Spread the lines that share a card edge along it.
    for (const [key, list] of attachments) {
        const side = key.slice(0, key.indexOf(":")) as Side;
        const box = boxes.get(key.slice(key.indexOf(":") + 1))!;
        const vertical = isVertical(side);
        const start = vertical ? box.x : box.y;
        const length = vertical ? box.width : box.height;
        const main = side === "top" ? box.y : side === "bottom" ? box.y + box.height : side === "left" ? box.x : box.x + box.width;
        const spacing = list.length > 1 ? Math.min(PORT_SPACING, Math.max(0, length - 2 * PORT_INSET) / (list.length - 1)) : 0;
        list.sort((p, q) => p.other - q.other || p.plan.index - q.plan.index);
        list.forEach((attachment, position) => {
            attachment.plan[attachment.end] = { main, cross: round(start + length / 2 + (position - (list.length - 1) / 2) * spacing) };
        });
    }

    // Lines fanning into one card edge bend at different distances from it: the line that comes from furthest out
    // bends last, which keeps the fan from crossing itself.
    const rank = new Map<Plan, number>();
    for (const [, list] of attachments) {
        const fanIn = list.filter(({ plan, end }) => plan[end].main === Math.max(plan.from.main, plan.to.main) && plan.from.cross !== plan.to.cross);
        const comesFromBefore = ({ plan, end }: Attachment) => plan[end === "from" ? "to" : "from"].cross < plan[end].cross;
        const before = fanIn.filter(comesFromBefore).sort((p, q) => p.plan[p.end].cross - q.plan[q.end].cross);
        const after = fanIn.filter((attachment) => !comesFromBefore(attachment)).sort((p, q) => q.plan[q.end].cross - p.plan[p.end].cross);
        for (const group of [before, after]) group.forEach((attachment, position) => rank.set(attachment.plan, position));
    }

    const placed: { vertical: boolean; lane: number; start: number; end: number }[] = [];
    return plans.map((plan) => {
        const { from, to } = plan;
        const toPoint = (main: number, cross: number): Point => (plan.vertical ? { x: cross, y: main } : { x: main, y: cross });
        let points: Point[];
        if (from.cross === to.cross) {
            points = [toPoint(from.main, from.cross), toPoint(to.main, to.cross)];
        } else {
            const [low, high] = [Math.min(from.main, to.main), Math.max(from.main, to.main)];
            const [start, end] = [Math.min(from.cross, to.cross), Math.max(from.cross, to.cross)];
            const [first, lastLane] = [low + LANE_MARGIN, high - LANE_MARGIN];
            const preferred = first > lastLane ? (low + high) / 2 : Math.min(lastLane, Math.max(first, high - LANE_FIRST - (rank.get(plan) ?? 0) * LANE_STEP));
            // Lines into other cards can want the same lane. Take the nearest lane where this bend would not run along another.
            const taken = (lane: number) => placed.some((other) => other.vertical === plan.vertical && Math.abs(other.lane - lane) < LANE_STEP / 3 && start < other.end + 4 && other.start < end + 4);
            const candidates = [preferred];
            for (let offset = LANE_STEP; first <= lastLane && (preferred - offset >= first || preferred + offset <= lastLane); offset += LANE_STEP) {
                if (preferred - offset >= first) candidates.push(preferred - offset);
                if (preferred + offset <= lastLane) candidates.push(preferred + offset);
            }
            const lane = round(candidates.find((candidate) => !taken(candidate)) ?? preferred);
            placed.push({ vertical: plan.vertical, lane, start, end });
            points = [toPoint(from.main, from.cross), toPoint(lane, from.cross), toPoint(lane, to.cross), toPoint(to.main, to.cross)];
        }

        const mid = midMarker(points);
        return {
            relationship: plan.relationship,
            points,
            path: toPath(points),
            fromMarker: step(points[0], direction(points[0], points[1]), END_MARKER_OFFSET),
            toMarker: step(points[points.length - 1], direction(points[points.length - 1], points[points.length - 2]), END_MARKER_OFFSET),
            midMarker: mid.at,
            towardFrom: mid.towardFrom,
        };
    });
}
