import { useRef, useState } from "react";

/** How far one press of an arrow key moves a divider, in pixels. */
const KEY_STEP = 16;

/**
 * Moves the divider to `delta` pixels from where it was when the move began, to the right or down.
 * `done` is false while the pointer is still down, so the caller can show the size without saving it yet.
 */
export type MoveDivider = (delta: number, done: boolean) => void;

interface DividerProps {
    /** The direction of the line itself: a vertical divider sits between two things that are side by side. */
    readonly orientation: "vertical" | "horizontal";
    readonly label: string;
    /** Where the divider is, for assistive technology. */
    readonly value: number;
    readonly valueText?: string;
    /** Called when a drag or a key press begins. Whatever has to be measured is measured here, once. */
    onStart(): MoveDivider;
    /** Double-click: back to the size the two sides have before anyone moves the divider. */
    onReset(): void;
}

/** A thin line between two parts of the screen that is dragged, or moved with the arrow keys, to resize them. */
export function Divider({ orientation, label, value, valueText, onStart, onReset }: DividerProps) {
    const [dragging, setDragging] = useState(false);
    /** The drag in progress: where the pointer went down, and how far it has moved since, if it has. */
    const drag = useRef<{ origin: number; move: MoveDivider; delta: number | null } | null>(null);
    const along = (event: React.PointerEvent) => (orientation === "vertical" ? event.clientX : event.clientY);

    const begin = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        // Captured, so the drag carries on over the editor and outside the window.
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { origin: along(event), move: onStart(), delta: null };
        setDragging(true);
    };
    const move = (event: React.PointerEvent) => {
        if (!drag.current) return;
        drag.current.delta = along(event) - drag.current.origin;
        drag.current.move(drag.current.delta, false);
    };
    /** The pointer came up, or the drag was taken away some other way: either way the divider stays where it got to. */
    const end = () => {
        if (!drag.current) return;
        const { move: finish, delta } = drag.current;
        drag.current = null;
        setDragging(false);
        // A click that never moved, such as each half of a double-click, changes nothing.
        if (delta !== null) finish(delta, true);
    };
    const onKeyDown = (event: React.KeyboardEvent) => {
        const [back, forward] = orientation === "vertical" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
        if (event.key !== back && event.key !== forward) return;
        event.preventDefault();
        onStart()(event.key === back ? -KEY_STEP : KEY_STEP, true);
    };

    return (
        <div
            className={`xp-divider ${orientation}${dragging ? " dragging" : ""}`}
            role="separator"
            aria-orientation={orientation}
            aria-label={label}
            aria-valuenow={value}
            aria-valuetext={valueText}
            tabIndex={0}
            onPointerDown={begin}
            onPointerMove={move}
            onPointerUp={end}
            onLostPointerCapture={end}
            onDoubleClick={onReset}
            onKeyDown={onKeyDown}
        />
    );
}
