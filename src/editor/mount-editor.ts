import { selectActiveTab, selectActiveTabId, selectMetadata, type AppState, type AppStore, type EditorCommand } from "@/app/store";
import { setZoom } from "@/layout/layout-settings";
import { carriesField, fieldReference, readFieldDrag } from "@/model/field-drag";
import type { QueryStore } from "@/queries/types";
import { FORMAT_AVAILABLE, FORMAT_CONSENT_SETTING, formatDax } from "./format-dax";
import { DAX_LANGUAGE, EDITOR_THEME, monaco, setMetadataSource } from "./monaco-setup";
import { TabModels } from "./tab-models";

/** Editor text size at 100%, and the line height that goes with it in the mockup (19px at 12px). */
const BASE_FONT_SIZE = 12;
const LINE_HEIGHT_RATIO = 19 / 12;
const ZOOM_STEP = 10;
/** The DOM event the Save control listens for, so Ctrl+S in the editor saves the way the ribbon does. */
const SAVE_EVENT = "explore:save";

export interface EditorHost {
    readonly store: AppStore;
    readonly settings: Pick<QueryStore, "getSetting" | "setSetting">;
    /** Asks the viewer whether the query text may be sent to the formatting service. */
    askFormatConsent(): Promise<boolean>;
}

/**
 * Creates the Monaco editor in `container` and keeps it and the app store in step until the returned function is called.
 * The editor follows the store directly rather than through React, so typing does not re-render anything.
 */
export function mountEditor(container: HTMLElement, host: EditorHost): () => void {
    const { store } = host;
    const { KeyMod, KeyCode } = monaco;
    const cleanups: (() => void)[] = [];
    let unmounted = false;

    const editor = monaco.editor.create(container, {
        model: null,
        language: DAX_LANGUAGE,
        theme: EDITOR_THEME,
        ariaLabel: "DAX query",
        placeholder: "Write a DAX query, or pick fields in the builder.",
        automaticLayout: true,
        fontFamily: 'Consolas, "Cascadia Mono", "Courier New", monospace',
        fontSize: BASE_FONT_SIZE,
        lineHeight: LINE_HEIGHT_RATIO,
        lineNumbers: "on",
        lineNumbersMinChars: 3,
        folding: true,
        foldingStrategy: "indentation",
        showFoldingControls: "always",
        minimap: { enabled: false },
        stickyScroll: { enabled: false },
        // Bracket colours are a model setting, which Monaco only reads under this dotted name; its typed option has no effect.
        ...({ "bracketPairColorization.enabled": false } as object),
        renderLineHighlight: "line",
        scrollBeyondLastLine: false,
        overviewRulerBorder: false,
        padding: { top: 6, bottom: 6 },
        tabSize: 4,
        insertSpaces: true,
        detectIndentation: false,
        quickSuggestions: { other: true, comments: false, strings: false },
        // Suggestion and hover boxes may be wider than the pane, so they are positioned against the window.
        fixedOverflowWidgets: true,
        // Text size (the keys and Ctrl+wheel below, kept in layout.zoom) and dropping a field are handled here, so Monaco's own are off.
        mouseWheelZoom: false,
        dropIntoEditor: { enabled: false },
        // Hovers show text from the model. It is escaped before it gets here; these keep remote images
        // and link detection off whatever reaches the editor.
        markdownImages: { allowedOrigins: [] },
        links: false,
    });
    cleanups.push(() => editor.dispose());

    const tabs = new TabModels(editor);
    cleanups.push(() => tabs.dispose());

    // Text the app asked to insert, from a field's double-click or menu: it replaces the selection, as typing would.
    const insertAtCursor = (text: string) => {
        const model = editor.getModel();
        if (!model) return;
        const selection = editor.getSelection() ?? model.getFullModelRange().collapseToEnd();
        editor.pushUndoStop();
        editor.executeEdits("insert", [{ range: selection, text, forceMoveMarkers: true }]);
        editor.pushUndoStop();
        const end = model.getPositionAt(model.getOffsetAt(selection.getStartPosition()) + text.length);
        editor.setPosition(end);
        editor.revealPosition(end);
        editor.focus();
    };

    // Store to editor.
    let seenTabs: AppState["tabsByModel"] | null = null;
    let seenZoom: number | null = null;
    let seenReadOnly: boolean | null = null;
    // Inserts wait until the editor reports its edits to the store, set up below.
    let reportingEdits = false;
    const sync = () => {
        const state = store.getState();
        const tab = selectActiveTab(state);
        tabs.show(tab ? { id: tab.id, dax: tab.content.dax } : null);
        if (state.tabsByModel !== seenTabs) {
            seenTabs = state.tabsByModel;
            tabs.prune(new Set(Object.values(state.tabsByModel).flatMap((list) => list.map((open) => open.id))));
        }
        const readOnly = !tab || tab.readOnly;
        if (readOnly !== seenReadOnly) {
            seenReadOnly = readOnly;
            editor.updateOptions({ readOnly });
        }
        if (state.layout.zoom !== seenZoom) {
            seenZoom = state.layout.zoom;
            editor.updateOptions({ fontSize: (BASE_FONT_SIZE * seenZoom) / 100 });
        }
        // Only once the tab it was asked for is the one on screen.
        if (reportingEdits && tab && !tab.readOnly && state.daxInsert?.tabId === tab.id && tabs.shownTabId === tab.id) {
            const text = state.takeDaxInsert(tab.id);
            if (text !== null) insertAtCursor(text);
        }
    };
    sync();
    cleanups.push(store.subscribe(sync));

    // Editor to store.
    const changes = editor.onDidChangeModelContent(() => {
        if (tabs.applyingStoreChange) return;
        const text = tabs.takeEdit();
        // The store applies an edit to whichever tab is active, so make sure that is still the one on screen.
        if (text !== null && selectActiveTabId(store.getState()) === tabs.shownTabId) store.getState().setDax(text);
    });
    cleanups.push(() => changes.dispose());
    // An insert asked for while the editor was off is taken now, as it mounts.
    reportingEdits = true;
    sync();

    setMetadataSource(() => selectMetadata(store.getState()));
    cleanups.push(() => setMetadataSource(() => null));

    const zoomBy = (delta: number) => store.getState().updateLayout((layout) => setZoom(layout, layout.zoom + delta));

    let formatting = false;
    const format = async () => {
        const model = editor.getModel();
        const tab = selectActiveTab(store.getState());
        if (!FORMAT_AVAILABLE || formatting || !model || !tab || tab.readOnly || model.getValue().trim() === "") return;
        formatting = true;
        try {
            const agreed = await host.settings.getSetting<boolean>(FORMAT_CONSENT_SETTING).catch(() => null);
            if (agreed !== true) {
                if (!(await host.askFormatConsent())) return;
                // Failing to remember the answer only means being asked again.
                void host.settings.setSetting(FORMAT_CONSENT_SETTING, true).catch(() => undefined);
            }
            if (unmounted || model.isDisposed()) return;
            const text = model.getValue();
            const version = model.getAlternativeVersionId();
            const result = await formatDax(text);
            if (unmounted) return;
            if (result.status === "error") {
                store.getState().setNotice({ kind: "error", text: `Formatting failed. ${result.message}` });
                return;
            }
            if (model.isDisposed() || editor.getModel() !== model || model.getAlternativeVersionId() !== version) {
                store.getState().setNotice({ kind: "info", text: "The query changed while it was being formatted, so the formatted text was not applied." });
                return;
            }
            if (result.text === text) return;
            const selections = editor.getSelections();
            // An edit between two undo stops, so one Ctrl+Z brings the unformatted text back.
            editor.pushUndoStop();
            editor.executeEdits("format", [{ range: model.getFullModelRange(), text: result.text }], selections ?? undefined);
            editor.pushUndoStop();
            editor.focus();
        } finally {
            formatting = false;
        }
    };

    // Keys. These are bound on the editor, so they do nothing while focus is elsewhere: Ctrl+Plus then zooms the page as usual.
    const actions: monaco.editor.IActionDescriptor[] = [
        { id: "explore.run", label: "Run Query", keybindings: [KeyMod.CtrlCmd | KeyCode.Enter], run: () => void store.getState().run() },
        { id: "explore.save", label: "Save Query", keybindings: [KeyMod.CtrlCmd | KeyCode.KeyS], run: () => void window.dispatchEvent(new CustomEvent(SAVE_EVENT)) },
        { id: "explore.format", label: "Format Query (sends the query to DAX Formatter)", keybindings: [KeyMod.Shift | KeyMod.Alt | KeyCode.KeyF], run: () => format() },
        {
            id: "explore.zoomIn",
            label: "Editor Text: Larger",
            keybindings: [KeyMod.CtrlCmd | KeyCode.Equal, KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.Equal, KeyMod.CtrlCmd | KeyCode.NumpadAdd],
            run: () => zoomBy(ZOOM_STEP),
        },
        {
            id: "explore.zoomOut",
            label: "Editor Text: Smaller",
            keybindings: [KeyMod.CtrlCmd | KeyCode.Minus, KeyMod.CtrlCmd | KeyCode.NumpadSubtract],
            run: () => zoomBy(-ZOOM_STEP),
        },
        {
            id: "explore.zoomReset",
            label: "Editor Text: Reset Size",
            keybindings: [KeyMod.CtrlCmd | KeyCode.Digit0, KeyMod.CtrlCmd | KeyCode.Numpad0],
            run: () => store.getState().updateLayout((layout) => setZoom(layout, 100)),
        },
    ];
    for (const action of actions) {
        const registered = editor.addAction(action);
        cleanups.push(() => registered.dispose());
    }

    // Ctrl+wheel. Handled before Monaco sees it so the editor scrolls only when Ctrl is up.
    let lastWheelZoom = 0;
    const onWheel = (event: WheelEvent) => {
        if (!event.ctrlKey) return;
        event.preventDefault();
        event.stopPropagation();
        // A touchpad pinch arrives as a burst of small wheel events; one step per burst is enough.
        if (event.deltaY === 0 || event.timeStamp - lastWheelZoom < 40) return;
        lastWheelZoom = event.timeStamp;
        zoomBy(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
    };
    container.addEventListener("wheel", onWheel, { capture: true, passive: false });
    cleanups.push(() => container.removeEventListener("wheel", onWheel, { capture: true }));

    // Dropping a field dragged from the Data pane or the model diagram.
    // The caret that shows where the field will land is an element of its own, laid over the editor. As a
    // decoration it redrew its line on every move, which put a new element under the pointer in the middle
    // of the drag, and a field released just then was dropped on nothing.
    const dropCaret = document.createElement("div");
    dropCaret.className = "xp-drop-caret";
    dropCaret.hidden = true;
    container.append(dropCaret);
    cleanups.push(() => dropCaret.remove());
    const showCaret = (position: monaco.IPosition | null) => {
        const at = position && editor.getScrolledVisiblePosition(position);
        dropCaret.hidden = !at;
        if (at) Object.assign(dropCaret.style, { left: `${at.left}px`, top: `${at.top}px`, height: `${at.height}px` });
    };
    const takesField = (event: DragEvent) => carriesField(event.dataTransfer) && !editor.getOption(monaco.editor.EditorOption.readOnly);
    const positionOf = (event: DragEvent) => editor.getTargetAtClientPoint(event.clientX, event.clientY)?.position ?? editor.getPosition();
    const onDragOver = (event: DragEvent) => {
        if (!takesField(event)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer!.dropEffect = "copy";
        showCaret(positionOf(event));
    };
    const onDragLeave = () => showCaret(null);
    const onDrop = (event: DragEvent) => {
        showCaret(null);
        if (!takesField(event)) return;
        event.preventDefault();
        event.stopPropagation();
        const field = readFieldDrag(event.dataTransfer!);
        const position = positionOf(event);
        if (!field || !position) return;
        const reference = fieldReference(field);
        editor.pushUndoStop();
        editor.executeEdits("drop", [{ range: monaco.Range.fromPositions(position), text: reference, forceMoveMarkers: true }]);
        editor.pushUndoStop();
        editor.setPosition({ lineNumber: position.lineNumber, column: position.column + reference.length });
        editor.focus();
    };
    container.addEventListener("dragover", onDragOver, true);
    container.addEventListener("dragleave", onDragLeave, true);
    container.addEventListener("drop", onDrop, true);
    cleanups.push(() => {
        container.removeEventListener("dragover", onDragOver, true);
        container.removeEventListener("dragleave", onDragLeave, true);
        container.removeEventListener("drop", onDrop, true);
    });

    // The ribbon's buttons. Each returns focus to the editor, where its result shows.
    const runAction = (id: string) => () => {
        editor.focus();
        void editor.getAction(id)?.run();
    };
    const commands: Record<EditorCommand, () => void> = {
        format: () => void format(),
        comment: runAction("editor.action.addCommentLine"),
        uncomment: runAction("editor.action.removeCommentLine"),
        find: runAction("actions.find"),
        replace: runAction("editor.action.startFindReplaceAction"),
        palette: runAction("editor.action.quickCommand"),
    };
    store.getState().registerEditorCommands(commands);
    cleanups.push(() => store.getState().registerEditorCommands({}));

    return () => {
        unmounted = true;
        // Newest first, so the editor is disposed after everything that uses it.
        for (const cleanup of cleanups.reverse()) cleanup();
    };
}
