import { changedSpan } from "./changed-span";
import { DAX_LANGUAGE, monaco } from "./monaco-setup";

interface Entry {
    readonly model: monaco.editor.ITextModel;
    /** Cursor, selection, scroll position and folded regions, kept while another tab is showing. */
    viewState: monaco.editor.ICodeEditorViewState | null;
    /** The store's DAX this model was last known to match. Compared by value before touching the model. */
    synced: string;
}

function unixLines(text: string): string {
    return text.replace(/\r\n?/g, "\n");
}

/**
 * One Monaco model per open query, so each keeps its own undo history, and its cursor, scroll position
 * and folding come back when the viewer returns to it.
 */
export class TabModels {
    private readonly entries = new Map<string, Entry>();
    private activeId: string | null = null;
    private applying = false;

    constructor(private readonly editor: monaco.editor.IStandaloneCodeEditor) {}

    /** The tab whose query the editor is showing. */
    get shownTabId(): string | null {
        return this.activeId;
    }

    /** True while the editor is being brought in line with the store, when a change is not the viewer's edit. */
    get applyingStoreChange(): boolean {
        return this.applying;
    }

    /** Shows the tab's query, switching model if it is a different tab and updating the text if it changed outside the editor. */
    show(tab: { readonly id: string; readonly dax: string } | null) {
        if ((tab?.id ?? null) !== this.activeId) this.switchTo(tab);
        const entry = tab && this.entries.get(tab.id);
        if (!tab || !entry || entry.synced === tab.dax) return;
        entry.synced = tab.dax;
        const text = unixLines(tab.dax);
        if (entry.model.getValue() !== text) this.replaceText(entry.model, text);
    }

    /** Records the viewer's edit as the text the store is about to hold, and returns it. Null when no tab is showing. */
    takeEdit(): string | null {
        const entry = this.activeId === null ? undefined : this.entries.get(this.activeId);
        if (!entry) return null;
        entry.synced = entry.model.getValue();
        return entry.synced;
    }

    /** Disposes the models of tabs that have been closed. */
    prune(openTabIds: ReadonlySet<string>) {
        for (const [id, entry] of this.entries) {
            if (openTabIds.has(id)) continue;
            entry.model.dispose();
            this.entries.delete(id);
        }
    }

    dispose() {
        this.prune(new Set());
    }

    private switchTo(tab: { readonly id: string; readonly dax: string } | null) {
        const previous = this.activeId === null ? undefined : this.entries.get(this.activeId);
        if (previous) previous.viewState = this.editor.saveViewState();
        this.activeId = tab?.id ?? null;
        if (!tab) {
            this.editor.setModel(null);
            return;
        }
        let entry = this.entries.get(tab.id);
        if (!entry) {
            const model = monaco.editor.createModel(unixLines(tab.dax), DAX_LANGUAGE);
            // Monaco would otherwise use the platform's line ending, and the query would change with the machine it was typed on.
            model.setEOL(monaco.editor.EndOfLineSequence.LF);
            entry = { model, viewState: null, synced: tab.dax };
            this.entries.set(tab.id, entry);
        }
        this.editor.setModel(entry.model);
        if (entry.viewState) this.editor.restoreViewState(entry.viewState);
    }

    /**
     * Applies text that changed outside the editor (the builder regenerated it, a version was restored) as an edit
     * of only the part that differs. The cursor stays where it was, and the change joins the undo history
     * instead of wiping it as `setValue` would.
     */
    private replaceText(model: monaco.editor.ITextModel, next: string) {
        const span = changedSpan(model.getValue(), next);
        const range = monaco.Range.fromPositions(model.getPositionAt(span.start), model.getPositionAt(span.end));
        this.applying = true;
        try {
            model.pushStackElement();
            model.pushEditOperations(null, [{ range, text: span.text }], () => null);
            model.pushStackElement();
        } finally {
            this.applying = false;
        }
    }
}
