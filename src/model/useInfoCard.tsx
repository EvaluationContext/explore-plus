import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { InfoCard, type ModelObject } from "./InfoCard";
import type { ModelTable } from "./types";

/** Long enough that the card does not flicker up as the pointer crosses a list, short enough to feel prompt. */
const SHOW_DELAY_MS = 300;
/** Space between the card and the row it describes, and between the card and the edge of the window. */
const GAP = 8;

/** The `data-info` value that makes an element show a table's card. */
export function tableInfoKey(table: string): string {
    return JSON.stringify(["table", table]);
}

/** The `data-info` value that makes an element show the card of a column or a measure. `table` is the table that owns it. */
export function fieldInfoKey(kind: "column" | "measure", table: string, name: string): string {
    return JSON.stringify([kind, table, name]);
}

function objectsByKey(tables: readonly ModelTable[] | null): Map<string, ModelObject> {
    const objects = new Map<string, ModelObject>();
    for (const table of tables ?? []) {
        objects.set(tableInfoKey(table.name), { kind: "table", table });
        for (const field of table.columns) objects.set(fieldInfoKey("column", table.name, field.name), { kind: "column", field, tableHidden: table.isHidden });
        for (const field of table.measures) objects.set(fieldInfoKey("measure", table.name, field.name), { kind: "measure", field, tableHidden: table.isHidden });
    }
    return objects;
}

/** The element under `target` that a card describes, if it is inside `surface` and has not opted out. */
function describedBy(target: EventTarget | null, surface: Element): Element | null {
    const element = target instanceof Element ? target.closest("[data-info]") : null;
    return element && element.getAttribute("data-info") && surface.contains(element) ? element : null;
}

/** The handlers to spread on the element that contains everything the card can describe. */
export interface InfoCardSurface {
    readonly onPointerOver: (event: React.PointerEvent) => void;
    readonly onPointerOut: (event: React.PointerEvent) => void;
    readonly onFocus: (event: React.FocusEvent) => void;
    readonly onBlur: (event: React.FocusEvent) => void;
    readonly onPointerDownCapture: () => void;
    readonly onDragStart: () => void;
}

/**
 * One `InfoCard` for a whole list or diagram of a model's tables and fields. An element inside the surface opts in
 * with `data-info` set to `tableInfoKey` or `fieldInfoKey`; resting the pointer on it, or reaching it with the
 * keyboard, shows the card beside it. An element inside one of those opts out again with an empty `data-info`.
 *
 * One card per surface, found by attribute, because a model can have thousands of fields: nothing is attached per row.
 *
 * `tables` is what the surface lists: every table for the diagram, the visible ones for the Data pane, so that a
 * table's card counts the fields the viewer can see under it.
 */
export function useInfoCard(tables: readonly ModelTable[] | null): { surface: InfoCardSurface; card: ReactNode } {
    const objects = useMemo(() => objectsByKey(tables), [tables]);
    const [anchor, setAnchor] = useState<Element | null>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const id = useId();

    // What the pointer or the focus is on, which the card follows after a delay. `shown` mirrors whether a card is up.
    const aimed = useRef<Element | null>(null);
    const shown = useRef(false);
    const timer = useRef(0);
    const show = useCallback((element: Element | null) => {
        window.clearTimeout(timer.current);
        shown.current = element !== null;
        setAnchor(element);
    }, []);
    const aim = (element: Element | null) => {
        if (element === aimed.current) return;
        aimed.current = element;
        // A card that is already up moves at once, so a viewer can run down a list of fields.
        if (!element || shown.current) show(element);
        else {
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => show(element), SHOW_DELAY_MS);
        }
    };
    /** Takes the card down until the pointer or the focus goes somewhere else. */
    const dismiss = () => show(null);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    const surface: InfoCardSurface = {
        onPointerOver: (event) => aim(describedBy(event.target, event.currentTarget)),
        onPointerOut: (event) => aim(describedBy(event.relatedTarget, event.currentTarget)),
        onFocus: (event) => {
            // Only focus that came from the keyboard: a click focuses a row too, and the pointer is already there.
            if (event.target.matches(":focus-visible")) aim(describedBy(event.target, event.currentTarget));
        },
        onBlur: (event) => aim(describedBy(event.relatedTarget, event.currentTarget)),
        // A press starts a click or a drag, and the card would be in the way of either.
        onPointerDownCapture: dismiss,
        onDragStart: dismiss,
    };

    // The row under a card moves when its list scrolls or its diagram zooms; the card goes rather than point at the wrong place.
    useEffect(() => {
        if (!anchor) return;
        const hide = () => show(null);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") hide();
        };
        document.addEventListener("keydown", onKeyDown);
        document.addEventListener("scroll", hide, true);
        document.addEventListener("wheel", hide, { capture: true, passive: true });
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("scroll", hide, true);
            document.removeEventListener("wheel", hide, true);
        };
    }, [anchor, show]);

    const object = anchor ? objects.get(anchor.getAttribute("data-info") ?? "") : undefined;

    // Placed after every render, not only when the card changes: the row it is for can move or go while it is up.
    useLayoutEffect(() => {
        const card = cardRef.current;
        if (!card || !anchor) return;
        // A collapsed table or a reloaded model takes the row away without the pointer leaving it.
        card.hidden = !anchor.isConnected;
        if (card.hidden) return;
        const beside = anchor.getBoundingClientRect();
        const { width, height } = card.getBoundingClientRect();
        // To the right of the row when there is room, otherwise to its left, and never off the window.
        const right = beside.right + GAP;
        const left = right + width + GAP <= window.innerWidth ? right : beside.left - GAP - width;
        card.style.left = `${Math.max(GAP, Math.min(left, window.innerWidth - width - GAP))}px`;
        card.style.top = `${Math.max(GAP, Math.min(beside.top, window.innerHeight - height - GAP))}px`;

        // The description belongs to whatever has the focus: the row itself, or a control inside it.
        const described = anchor.contains(document.activeElement) ? document.activeElement! : anchor;
        described.setAttribute("aria-describedby", id);
        return () => described.removeAttribute("aria-describedby");
    });

    return { surface, card: object ? <InfoCard ref={cardRef} id={id} object={object} /> : null };
}
