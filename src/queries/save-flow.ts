import { selectActiveTab, type AppStore } from "@/app/store";
import { isDirty, type QueryTab } from "@/app/tab";
import type { QueryContent, QueryStore, QueryVersion } from "./types";

/** The window event the editor dispatches on Ctrl+S. The name is the contract; the editor declares the same string. */
export const SAVE_EVENT = "explore:save";

export const NAME_REQUIRED = "A name is required.";

/** What Save does for a tab: nothing, ask for a name first (a query not saved yet), or save over the saved query. */
export type SaveAction = "none" | "ask-name" | "save-over";

export function saveAction(tab: QueryTab | null): SaveAction {
    // isDirty covers both cases worth saving: an unsaved query with some DAX, and a saved one that changed.
    if (!tab || tab.readOnly || !isDirty(tab)) return "none";
    return tab.savedQueryId ? "save-over" : "ask-name";
}

/** The name to offer when saving a tab for the first time. A placeholder name such as "Query 2" is not offered. */
export function suggestedName(tabName: string): string {
    return /^Query \d+$/.test(tabName.trim()) ? "" : tabName.trim();
}

/** The problem with a query name, or null when it can be used. */
export function nameError(name: string): string | null {
    return name.trim() === "" ? NAME_REQUIRED : null;
}

export function errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/** The text as a sentence, so another sentence can follow it. */
export function sentence(text: string): string {
    const trimmed = text.trim();
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export type SaveResult =
    | { readonly status: "saved" }
    /** The store rejected after the write that matters: what was asked for is stored. */
    | { readonly status: "saved-with-error"; readonly message: string }
    | { readonly status: "failed"; readonly message: string };

function sameContent(a: QueryContent, b: QueryContent): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The app store updates its tabs only after a store call resolves, and has no action to bring them
 * in line when the call rejected after it took effect. Until it has one, the tabs are patched here.
 */
function patchTabs(app: AppStore, patch: (tab: QueryTab) => QueryTab): void {
    app.setState((state) => ({
        tabsByModel: Object.fromEntries(Object.entries(state.tabsByModel).map(([modelId, tabs]) => [modelId, tabs.map(patch)])),
    }));
}

async function refreshQuietly(app: AppStore): Promise<void> {
    try {
        await app.getState().refreshQueries();
    } catch {
        // The list is refreshed again by the next successful change.
    }
}

/**
 * Saves the active tab over its saved query.
 *
 * A save-over is three writes and can reject after the query itself was updated, when only the
 * pruning of old versions failed (docs/saved-queries.md). The query is read back to tell that
 * apart from a save that did not happen, so the tab is not left marked unsaved when it was saved.
 */
export async function saveOverActive(app: AppStore, queries: QueryStore): Promise<SaveResult> {
    const tab = selectActiveTab(app.getState());
    if (!tab || !tab.savedQueryId || tab.readOnly) return { status: "failed", message: "No saved query is open." };
    const { id: tabId, savedQueryId, content } = tab;
    try {
        await app.getState().saveActive();
        return { status: "saved" };
    } catch (error) {
        const stored = await queries.getQuery(savedQueryId).catch(() => null);
        if (!stored || !sameContent(stored.content, content)) return { status: "failed", message: errorText(error) };
        patchTabs(app, (current) => (current.id === tabId ? { ...current, savedContent: content } : current));
        await refreshQuietly(app);
        return { status: "saved-with-error", message: errorText(error) };
    }
}

/** Saves the active tab as a new query. */
export async function saveNewActive(app: AppStore, input: { name: string; description: string }): Promise<SaveResult> {
    const tabId = selectActiveTab(app.getState())?.id;
    try {
        await app.getState().saveActive(input);
        return { status: "saved" };
    } catch (error) {
        // Creating a query is one write. If the tab now points at a saved query, it was the list refresh after it that failed.
        const tab = selectActiveTab(app.getState());
        if (tab && tab.id === tabId && tab.savedQueryId) return { status: "saved-with-error", message: errorText(error) };
        return { status: "failed", message: errorText(error) };
    }
}

/** Restores a version. Like a save-over, a restore can reject after it took effect. */
export async function restoreChecked(app: AppStore, queries: QueryStore, version: QueryVersion): Promise<SaveResult> {
    try {
        await app.getState().restoreVersion(version.queryId, version.id);
        return { status: "saved" };
    } catch (error) {
        const stored = await queries.getQuery(version.queryId).catch(() => null);
        if (!stored || !sameContent(stored.content, version.content)) return { status: "failed", message: errorText(error) };
        // What the store's restoreVersion does to open tabs once the store call resolves.
        patchTabs(app, (tab) => (tab.savedQueryId === version.queryId && !tab.readOnly ? { ...tab, content: stored.content, savedContent: stored.content } : tab));
        await refreshQuietly(app);
        return { status: "saved-with-error", message: errorText(error) };
    }
}
