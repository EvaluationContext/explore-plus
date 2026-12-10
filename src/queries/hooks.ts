import { useEffect, useState } from "react";
import { useServices } from "@/app/services";
import { errorText } from "./save-flow";
import type { QueryVersion, SavedQuery } from "./types";
import { earlierVersions } from "./version-list";

export type VersionsState =
    | { readonly status: "loading" }
    | { readonly status: "ready"; readonly versions: readonly QueryVersion[] }
    | { readonly status: "error"; readonly message: string };

/**
 * A saved query's earlier versions, most recent first, loaded when the component mounts and again
 * whenever the query is saved or restored. While reloading, the previous list stays up.
 */
export function useEarlierVersions(query: SavedQuery): VersionsState {
    const { store } = useServices();
    const [loaded, setLoaded] = useState<{ queryId: string; state: VersionsState } | null>(null);
    const { id, savedAt } = query;

    useEffect(() => {
        let current = true;
        store.listVersions(id).then(
            (versions) => {
                if (current) setLoaded({ queryId: id, state: { status: "ready", versions } });
            },
            (error) => {
                if (current) setLoaded({ queryId: id, state: { status: "error", message: errorText(error) } });
            },
        );
        return () => {
            current = false;
        };
        // savedAt changes on every save and restore, which is exactly when the versions change.
    }, [store, id, savedAt]);

    if (!loaded || loaded.queryId !== id) return { status: "loading" };
    if (loaded.state.status !== "ready") return loaded.state;
    return { status: "ready", versions: earlierVersions(query, loaded.state.versions) };
}

/** The current time, refreshed every minute so "today" and "yesterday" stay true in a window left open. */
export function useNow(): Date {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 60_000);
        return () => window.clearInterval(timer);
    }, []);
    return now;
}

/**
 * Returns focus to whatever had it when the calling dialog opened, once the dialog is gone.
 * Fluent's Dialog only does this for a DialogTrigger, and these dialogs open from menus, tabs and shortcuts.
 */
export function useReturnFocus(): void {
    // Captured while rendering for the first time: by the time effects run, the dialog has already taken focus.
    const [previous] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
    useEffect(() => () => {
        // Deferred so the dialog's own teardown comes first. If something else has taken focus by then
        // (another dialog opening straight after this one), it keeps it.
        window.setTimeout(() => {
            const active = document.activeElement;
            if (previous?.isConnected && (!active || active === document.body)) previous.focus();
        }, 0);
    }, [previous]);
}
