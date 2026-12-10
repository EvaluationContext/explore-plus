/**
 * Where the saved-query popups go. The list scrolls, so its hover card and menu are placed against
 * the viewport (position: fixed) rather than inside the row, where the scroll area would clip them.
 * Sizes are the designed widths and generous heights: enough to decide which side has room.
 */

export interface Viewport {
    readonly width: number;
    readonly height: number;
}

export interface Size {
    readonly width: number;
    readonly height: number;
}

/** The thing a popup hangs from: a left edge and the vertical span it must not cover. */
export interface Anchor {
    readonly x: number;
    readonly top: number;
    readonly bottom: number;
}

/** CSS for a fixed element: `left` with either `top` or `bottom`. */
export interface Placement {
    readonly left: number;
    readonly top?: number;
    readonly bottom?: number;
}

export const CARD_SIZE: Size = { width: 256, height: 150 };
export const MENU_SIZE: Size = { width: 206, height: 196 };
export const FLYOUT_SIZE: Size = { width: 292, height: 350 };
/** The gap between the menu and its flyout, and the least distance kept from the viewport's edges. */
const GAP = 2;
const MARGIN = 4;
/** How far down the menu the Version history item sits, which the flyout lines up with. */
const FLYOUT_OFFSET = 84;

/** Below the anchor when it fits, otherwise above it, otherwise as low as the viewport allows. */
export function placeBelow(anchor: Anchor, size: Size, viewport: Viewport): Placement {
    const left = Math.max(MARGIN, Math.min(anchor.x, viewport.width - size.width - MARGIN));
    if (anchor.bottom + size.height <= viewport.height) return { left, top: anchor.bottom };
    if (anchor.top - size.height >= 0) return { left, bottom: viewport.height - anchor.top };
    return { left, top: Math.max(MARGIN, viewport.height - size.height - MARGIN) };
}

export interface FlyoutPlacement {
    /** Which side of the menu the flyout opens on. */
    readonly side: "right" | "left";
    /** The flyout's top edge relative to the menu's top edge. Negative when it has to start above the menu. */
    readonly top: number;
}

/** The version history flyout: beside the Version history item, moved up or to the other side when the viewport is short of room. */
export function placeFlyout(menu: Placement, viewport: Viewport): FlyoutPlacement {
    const menuTop = menu.top ?? viewport.height - (menu.bottom ?? 0) - MENU_SIZE.height;
    const fitsRight = menu.left + MENU_SIZE.width + GAP + FLYOUT_SIZE.width + MARGIN <= viewport.width;
    const lowest = viewport.height - FLYOUT_SIZE.height - MARGIN - menuTop;
    return { side: fitsRight ? "right" : "left", top: Math.max(MARGIN - menuTop, Math.min(FLYOUT_OFFSET, lowest)) };
}
