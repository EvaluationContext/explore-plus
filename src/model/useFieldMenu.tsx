import { useCallback, useState } from "react";
import { placeBelow, type Anchor, type Placement } from "@/queries/placement";
import type { ModelField } from "./field-commands";
import { FieldMenu } from "./FieldMenu";

/** The menu's designed width, and a height that holds a measure's five commands with their reasons. */
const MENU_SIZE = { width: 260, height: 300 };

/**
 * One field menu at a time, for a list of fields. `openAt` opens it for a field, from the event that asked for it;
 * `menu` is the menu to render, or null while it is closed.
 */
export function useFieldMenu() {
    const [open, setOpen] = useState<{ field: ModelField; placement: Placement; returnTo: HTMLElement | null } | null>(null);

    const openAt = useCallback((field: ModelField, event: React.MouseEvent | React.KeyboardEvent, element: HTMLElement) => {
        event.preventDefault();
        setOpen({ field, placement: placeBelow(anchorFor(event, element), MENU_SIZE, { width: window.innerWidth, height: window.innerHeight }), returnTo: element });
    }, []);

    const returnTo = open?.returnTo;
    const close = useCallback(
        (refocus: boolean) => {
            setOpen(null);
            if (refocus) returnTo?.focus();
        },
        [returnTo],
    );

    return { openAt, menu: open && <FieldMenu field={open.field} placement={open.placement} onClose={close} /> };
}

/** Whether a key press asks for the menu of what has focus: the menu key, or Shift+F10. */
export function asksForMenu(event: React.KeyboardEvent): boolean {
    return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
}

/** A right-click opens the menu at the pointer. The keyboard has no pointer, so the menu hangs below the field. */
function anchorFor(event: React.MouseEvent | React.KeyboardEvent, element: HTMLElement): Anchor {
    if ("button" in event && event.button === 2) return { x: event.clientX, top: event.clientY, bottom: event.clientY };
    const rect = element.getBoundingClientRect();
    return { x: rect.left + 16, top: rect.top, bottom: rect.bottom + 2 };
}
