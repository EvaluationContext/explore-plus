import type { Box, Point, Size } from "./layout";

/** How the diagram is shown in the pane: a diagram point `p` is drawn at `p * scale + (x, y)`. */
export interface ViewTransform {
    readonly x: number;
    readonly y: number;
    readonly scale: number;
}

export const SCALE_MIN = 0.1;
export const SCALE_MAX = 3;
/** Fit never enlarges past the drawn size: a two-table model blown up to fill a wide pane is harder to read, not easier. */
const FIT_SCALE_MAX = 1;
const FIT_PADDING = 16;

export const IDENTITY: ViewTransform = { x: 0, y: 0, scale: 1 };

/** The transform that shows all of `bounds` inside a pane of `size`, centred, with a little space around it. */
export function fitTransform(bounds: Box | null, size: Size | null): ViewTransform {
    if (!bounds || !size || size.width <= 0 || size.height <= 0) return IDENTITY;
    const room = { width: Math.max(1, size.width - 2 * FIT_PADDING), height: Math.max(1, size.height - 2 * FIT_PADDING) };
    const scale = Math.max(SCALE_MIN, Math.min(FIT_SCALE_MAX, room.width / Math.max(1, bounds.width), room.height / Math.max(1, bounds.height)));
    return {
        x: (size.width - bounds.width * scale) / 2 - bounds.x * scale,
        y: (size.height - bounds.height * scale) / 2 - bounds.y * scale,
        scale,
    };
}

/** Zooms by `factor`, keeping the diagram point under `anchor` (in pane coordinates) where it is. */
export function zoomAt(view: ViewTransform, factor: number, anchor: Point): ViewTransform {
    const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, view.scale * factor));
    const ratio = scale / view.scale;
    return { x: anchor.x - (anchor.x - view.x) * ratio, y: anchor.y - (anchor.y - view.y) * ratio, scale };
}
