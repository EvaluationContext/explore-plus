import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/layout/Icon";
import { placeFlyout, type Placement } from "./placement";
import type { SavedQuery } from "./types";
import { VersionHistory } from "./VersionHistory";

export type QueryAction = "open" | "rename" | "describe" | "duplicate" | "delete";

interface QueryMenuProps {
    readonly query: SavedQuery;
    readonly placement: Placement;
    /** True when the query is already open in a tab, so "open" switches to that tab. */
    readonly openInTab: boolean;
    readonly onAction: (action: QueryAction) => void;
    /** `refocus` is true when the menu was dismissed from the keyboard and focus should go back to the row. */
    readonly onClose: (refocus: boolean) => void;
}

/** The row menu of a saved query, with the version history as a flyout beside it. Mount it while it is open. */
export function QueryMenu({ query, placement, openInTab, onAction, onClose }: QueryMenuProps) {
    const root = useRef<HTMLDivElement>(null);
    const [showVersions, setShowVersions] = useState(false);

    useEffect(() => {
        root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    }, []);

    useEffect(() => {
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Element | null;
            if (!target || root.current?.contains(target)) return;
            // The row's own "…" button closes the menu through its click, which would otherwise reopen it.
            if (target.closest?.(`[data-menu-button="${CSS.escape(query.id)}"]`)) return;
            onClose(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [query.id, onClose]);

    const items = () => Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const versionsItem = () => root.current?.querySelector<HTMLElement>('[data-testid="query-menu-versions"]');

    const onKeyDown = (event: React.KeyboardEvent) => {
        const target = event.target as HTMLElement;
        const inFlyout = !!target.closest(".xp-versions");
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose(true);
        } else if (inFlyout) {
            if (event.key === "ArrowLeft") {
                event.preventDefault();
                setShowVersions(false);
                versionsItem()?.focus();
            }
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
            event.preventDefault();
            const all = items();
            const index = all.indexOf(target);
            const next = event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
            all[next]?.focus();
        } else if (event.key === "ArrowRight" && target === versionsItem()) {
            event.preventDefault();
            setShowVersions(true);
        }
    };

    const item = (action: QueryAction, icon: IconName, label: string, hint?: string) => (
        <button type="button" role="menuitem" className="mi" data-testid={`query-menu-${action}`} onClick={() => onAction(action)}>
            <Icon name={icon} />{label}
            {hint && <><span className="sp" /><span className="dim">{hint}</span></>}
        </button>
    );

    return (
        <div
            ref={root}
            className="xp-qmenu"
            style={{ left: placement.left, top: placement.top, bottom: placement.bottom }}
            onKeyDown={onKeyDown}
            // Tabbing or clicking away closes the menu. A blur with nowhere to go (the window lost focus) does not.
            onBlur={(event) => {
                if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) onClose(false);
            }}
            // The viewer asked for the app's menu; the browser's own would cover it.
            onContextMenu={(event) => event.preventDefault()}
        >
            <div className="menu open" role="menu" aria-label={`Actions for ${query.name}`} data-testid="query-menu">
                {item("open", "code", openInTab ? "Go to its open tab" : "Open in new tab")}
                {item("rename", "pencil", "Rename", "F2")}
                {item("describe", "comment", "Edit description")}
                <button
                    type="button"
                    role="menuitem"
                    className={`mi${showVersions ? " on" : ""}`}
                    data-testid="query-menu-versions"
                    aria-haspopup="true"
                    aria-expanded={showVersions}
                    onClick={() => setShowVersions((shown) => !shown)}
                >
                    <Icon name="history" />Version history<span className="sp" /><Icon name="chevR" size={12} />
                </button>
                {item("duplicate", "copy", "Duplicate")}
                {item("delete", "close", "Delete")}
            </div>
            {showVersions && (
                <VersionHistory
                    query={query}
                    placement={placeFlyout(placement, { width: window.innerWidth, height: window.innerHeight })}
                    onPreviewed={() => onClose(false)}
                />
            )}
        </div>
    );
}
