import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/layout/Icon";
import type { Placement } from "@/queries/placement";
import { useFieldCommands, type FieldCommand, type ModelField } from "./field-commands";
import "./field-menu.css";

interface FieldMenuProps {
    readonly field: ModelField;
    readonly placement: Placement;
    /** `refocus` is true when the menu was dismissed from the keyboard and focus should go back to the field. */
    readonly onClose: (refocus: boolean) => void;
}

/**
 * A field's menu, in the Data pane or on a card in the model view: add it to the builder or the DAX, or run a
 * Define command on a measure. A command that cannot run stays in the menu, turned off, with its reason.
 * It is drawn in the app's root rather than where it was opened: a card is inside the diagram's SVG,
 * whose zoom would otherwise apply to it.
 */
export function FieldMenu({ field, placement, onClose }: FieldMenuProps) {
    const root = useRef<HTMLDivElement>(null);
    const { commands } = useFieldCommands();

    useEffect(() => {
        root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    }, []);

    useEffect(() => {
        const onPointerDown = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node | null)) onClose(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [onClose]);

    const onKeyDown = (event: React.KeyboardEvent) => {
        const items = Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        const index = items.indexOf(event.target as HTMLElement);
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose(true);
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
            event.preventDefault();
            const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
        }
    };

    const item = (command: FieldCommand) => {
        const reasonId = `xp-field-menu-${command.id}`;
        return (
            <button
                key={command.id}
                type="button"
                role="menuitem"
                className={`mi${command.lock ? " off" : ""}`}
                // Not `disabled`: the item stays focusable, so its reason can be reached from the keyboard.
                aria-disabled={!!command.lock}
                aria-describedby={command.lock ?? command.description ? reasonId : undefined}
                data-testid={`field-menu-${command.id}`}
                onClick={() => {
                    if (command.lock) return;
                    onClose(false);
                    command.run();
                }}
            >
                {command.id === "builder" ? <Icon name="builder" /> : command.id === "dax" ? <Icon name="code" /> : <span className="fx">fx</span>}
                <span>
                    {command.label}
                    {(command.lock ?? command.description) && <span className="ms" id={reasonId}>{command.lock ?? command.description}</span>}
                </span>
            </button>
        );
    };

    const host = document.querySelector(".xp-app") ?? document.body;
    return createPortal(
        <div
            ref={root}
            className="xp-fmenu"
            style={{ left: placement.left, top: placement.top, bottom: placement.bottom }}
            onKeyDown={onKeyDown}
            // Tabbing or clicking away closes the menu. A blur with nowhere to go (the window lost focus) does not.
            onBlur={(event) => {
                if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) onClose(false);
            }}
            // The viewer asked for the app's menu; the browser's own would cover it.
            onContextMenu={(event) => event.preventDefault()}
        >
            <div className="menu open" role="menu" aria-label={`Actions for ${field.name}`} data-testid="field-menu">
                <div className="mh">{field.name}</div>
                {commands(field).map(item)}
            </div>
        </div>,
        host,
    );
}
