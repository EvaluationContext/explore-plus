import { createContext, useContext } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import { columnValuesQuery, readColumnValues, searchesModel, VALUE_LIST_LIMIT, type ColumnValues } from "@/builder/column-values";
import { defineAndExpandMeasure, defineDependentMeasures, defineMeasure, insertDefinitions } from "@/builder/define";
import { columnDataType } from "@/builder/generate";
import { isBuilderDax, parseBuilderDax, readLimitedBuilderDax } from "@/builder/parse";
import { EMPTY_BUILDER, sameItem, type BuilderFilter, type BuilderState, type OutputItem, type SortItem } from "@/builder/types";
import { DEFAULT_LAYOUT, LAYOUT_SETTING_KEY, sanitizeLayout, setCollapsed, toggleView, type LayoutSettings } from "@/layout/layout-settings";
import { MetadataCache } from "@/model/metadata-cache";
import { runSettled, runStarted, startRun, type RunHandle } from "@/model/run";
import type { ModelMetadata, ProbeResult, RegisteredModel, RunOutcome } from "@/model/types";
import type { QueryContent, QueryRun, QueryVersion, SavedQuery } from "@/queries/types";
import { EMPTY_GRID_VIEW, type GridView, type VisualSettings } from "@/results/types";
import { reconcileVisual, shownParts } from "@/results/view-model";
import { covers, visualQuery, type RanQuery } from "@/results/visual-query";
import type { Services } from "./services";
import { contentAfterBuilderUpdate, contentAfterDaxEdit, createTab, EMPTY_CONTENT, hasQueryToRun, nextQueryName, type QueryTab, type RunMessage } from "./tab";

export type { QueryTab, RunMessage } from "./tab";

const LAST_MODEL_SETTING_KEY = "lastModel";
/** How many recent runs the Queries pane lists. The store keeps more. */
const RECENT_RUNS_SHOWN = 20;

export type ProbeState = ProbeResult | { readonly status: "checking" };

export type MetadataState =
    | { readonly status: "loading" }
    | { readonly status: "ready"; readonly metadata: ModelMetadata }
    | { readonly status: "unavailable"; readonly message: string };

export type DefineMode = "define" | "dependents" | "expand";

/** Editor actions the ribbon triggers. The editor registers the ones it supports. */
export type EditorCommand = "format" | "comment" | "uncomment" | "find" | "replace" | "palette";

export interface Notice {
    readonly kind: "error" | "info";
    readonly text: string;
}

/** A table picked in the model diagram, or one of its fields, named as `fieldId` names it. */
export interface DiagramPick {
    readonly table: string;
    readonly field: string | null;
}

export interface DaxInsert {
    readonly tabId: string;
    readonly text: string;
}

export interface AppState {
    readonly layout: LayoutSettings;
    readonly models: readonly RegisteredModel[];
    readonly probes: Readonly<Record<string, ProbeState>>;
    readonly selectedModelId: string | null;
    /** What the viewer last clicked in the selected model's diagram, which the Data pane marks too. Null when nothing is picked. */
    readonly diagramPick: DiagramPick | null;
    readonly metadataByModel: Readonly<Record<string, MetadataState>>;
    /** Tabs are kept per model, so switching model and back restores them. */
    readonly tabsByModel: Readonly<Record<string, readonly QueryTab[]>>;
    readonly activeTabByModel: Readonly<Record<string, string>>;
    /** The selected model's saved queries (by name) and recent runs (newest first). */
    readonly savedQueries: readonly SavedQuery[];
    readonly recentRuns: readonly QueryRun[];
    /** How many saved queries the viewer has on each registered model, for the picker. A model whose count could not be read has no entry. */
    readonly savedCounts: Readonly<Record<string, number>>;
    readonly editorCommands: Readonly<Partial<Record<EditorCommand, () => void>>>;
    /** Text waiting to be inserted at the DAX editor's cursor, for the tab it was asked for. The editor takes it. */
    readonly daxInsert: DaxInsert | null;
    /** A message for the viewer that is not tied to a run, such as a failed save. */
    readonly notice: Notice | null;
    /** True once the stored layout and model checks have been applied. */
    readonly ready: boolean;

    init(): Promise<void>;
    updateLayout(update: (layout: LayoutSettings) => LayoutSettings): void;
    probeModel(modelId: string): Promise<void>;
    selectModel(modelId: string): void;
    /** Records what was clicked in the model diagram, or null when the diagram lets go of it. */
    pickInDiagram(pick: DiagramPick | null): void;
    /** Loads the selected model's metadata; `refresh` bypasses the cache. */
    loadMetadata(refresh?: boolean): Promise<void>;
    setNotice(notice: Notice | null): void;
    registerEditorCommands(commands: Partial<Record<EditorCommand, () => void>>): void;
    /** Asks the DAX editor to insert text at its cursor in the active tab, showing the editor first when it is off. */
    insertIntoDax(text: string): void;
    /** Hands the editor the text waiting for this tab, once, or null when there is none. */
    takeDaxInsert(tabId: string): string | null;

    // Tabs
    newTab(): void;
    setActiveTab(tabId: string): void;
    /** Closes without asking. The UI confirms first when the tab has unsaved changes. */
    closeTab(tabId: string): void;

    // The active tab's query. None of these change a read-only tab.
    /** The viewer edited the DAX text. Detaches the query unless the builder can represent the text. */
    setDax(dax: string): void;
    /** Changes the builder and regenerates the DAX. Ignored while the query is detached. */
    updateBuilder(update: (builder: BuilderState) => BuilderState): void;
    /** Adds the field to the builder's output, or removes it if it is already there. */
    toggleField(item: OutputItem): void;
    /** Replaces hand-edited DAX with the DAX generated from the builder's last state. */
    regenerateFromBuilder(): void;
    setRowLimit(rowLimit: number): void;
    /** Runs one of the Define commands on a model or query measure. Reports a failure through `notice`. */
    defineMeasure(name: string, mode: DefineMode): void;
    setVisual(visual: VisualSettings | null): void;

    // Running and results
    /** Runs the query, and then the visual's own query when the visual is on and needs rows of its own. */
    run(): Promise<void>;
    /** Stops waiting for the query and for the visual's own query. */
    cancelRun(): void;
    /**
     * Asks the model for the rows a visual with these settings needs, when the result on screen cannot draw it.
     * Without `refresh`, nothing is sent when the visual's rows in hand already cover it.
     */
    loadVisual(settings: VisualSettings, refresh?: boolean): Promise<void>;
    /** Opens DAX the app wrote, such as the visual's own query, in a new tab. Nothing is run. */
    openAsQuery(dax: string): void;
    setGridView(view: GridView): void;
    setResultsTab(tab: "results" | "messages"): void;
    /** Moves an in-place sort into the builder's sort. Attached queries only. */
    addSortToQuery(sort: SortItem): void;
    /** Moves an in-place filter into the builder's filters. Attached queries only. */
    addFilterToQuery(filter: BuilderFilter): void;
    /**
     * Asks the selected model for a column's values, for a filter's value list. `search` narrows a text column.
     * This is not a run: no tab, history or notice changes. Rejects with the model's error.
     */
    loadColumnValues(table: string, column: string, search?: string): Promise<ColumnValues>;

    // Saved queries
    refreshQueries(): Promise<void>;
    /** Saves the active tab. A new query needs `name`; saving over keeps the previous state as a version. Rejects on failure. */
    saveActive(input?: { name: string; description: string }): Promise<void>;
    openSaved(queryId: string): void;
    renameSaved(queryId: string, name: string): Promise<void>;
    describeSaved(queryId: string, description: string): Promise<void>;
    duplicateSaved(queryId: string): Promise<void>;
    deleteSaved(queryId: string): Promise<void>;
    previewVersion(query: SavedQuery, version: QueryVersion): void;
    restoreVersion(queryId: string, versionId: string): Promise<void>;
    /** Opens the DAX of a recorded run in a new tab. */
    openRun(run: QueryRun): void;
    /** Opens DAX from outside the app (a file from Excel) in a new tab on the given model, once that model's metadata has settled. */
    openExternal(modelId: string, name: string, dax: string, builder: BuilderState | null): Promise<void>;
}

export type AppStore = StoreApi<AppState>;

function describeOutcome(outcome: RunOutcome, source?: "visual"): RunMessage {
    const at = new Date().toISOString();
    if (source) return { ...describeOutcome(outcome), source };
    if (outcome.status === "error") return { at, kind: outcome.failure.kind, text: outcome.failure.message };
    const rows = outcome.result.rows.length;
    const total = outcome.result.totalRows;
    // A hand-written query's whole result is fetched before it is cut, which the viewer can only know if told.
    const limit = !outcome.rowLimitReached
        ? ""
        : total !== undefined
          ? ` The row limit was reached. The model returned all ${total.toLocaleString("en")} rows and the first ${rows.toLocaleString("en")} are shown.`
          : " The row limit was reached, so more rows may exist.";
    return { at, kind: "success", text: `${rows.toLocaleString("en")} row${rows === 1 ? "" : "s"} in ${outcome.durationMs.toLocaleString("en")} ms.${limit}` };
}

export function createAppStore(services: Pick<Services, "models" | "store">): AppStore {
    const metadataCache = new MetadataCache(services.models);
    const runHandles = new Map<string, RunHandle>();
    /** The visual's own query in flight, by tab. */
    const visualHandles = new Map<string, RunHandle>();

    return createStore<AppState>((set, get) => {
        const selectedModel = () => get().models.find((model) => model.id === get().selectedModelId) ?? null;
        const readyMetadata = (): ModelMetadata | null => {
            const state = get().selectedModelId ? get().metadataByModel[get().selectedModelId!] : undefined;
            return state?.status === "ready" ? state.metadata : null;
        };
        const modelTabs = (modelId: string) => get().tabsByModel[modelId] ?? [];
        const activeTab = (): QueryTab | null => {
            const modelId = get().selectedModelId;
            if (!modelId) return null;
            return modelTabs(modelId).find((tab) => tab.id === get().activeTabByModel[modelId]) ?? null;
        };
        const patchTab = (modelId: string, tabId: string, patch: (tab: QueryTab) => QueryTab) => {
            const tabs = modelTabs(modelId);
            if (!tabs.some((tab) => tab.id === tabId)) return;
            set({ tabsByModel: { ...get().tabsByModel, [modelId]: tabs.map((tab) => (tab.id === tabId ? patch(tab) : tab)) } });
        };
        /** Changes the active tab's content, unless the tab is a read-only preview. */
        const patchContent = (patch: (content: QueryContent, tab: QueryTab) => QueryContent) => {
            const modelId = get().selectedModelId;
            const tab = activeTab();
            if (!modelId || !tab || tab.readOnly) return;
            patchTab(modelId, tab.id, (current) => ({ ...current, content: patch(current.content, current) }));
        };
        const addTab = (modelId: string, tab: QueryTab) => {
            set({
                tabsByModel: { ...get().tabsByModel, [modelId]: [...modelTabs(modelId), tab] },
                activeTabByModel: { ...get().activeTabByModel, [modelId]: tab.id },
            });
        };
        /** Reports an attached-query-only change through the builder, regenerating the DAX. */
        const patchBuilder = (update: (builder: BuilderState) => BuilderState) => {
            const metadata = readyMetadata();
            if (!metadata) return;
            patchContent((content) => (content.attached ? contentAfterBuilderUpdate(content, update(content.builder ?? EMPTY_BUILDER), metadata) : content));
        };
        const contentFromDax = (dax: string, builder: BuilderState | null, metadata: ModelMetadata | null): QueryContent => {
            if (metadata && isBuilderDax(dax, metadata)) return { ...EMPTY_CONTENT, dax, builder: parseBuilderDax(dax, metadata), attached: true };
            return { ...EMPTY_CONTENT, dax, builder, attached: false };
        };
        /**
         * Sends the visual's own query for a tab's result and waits for the answer. Nothing is sent when the
         * visual can be drawn from the result, or, unless `refresh` is set, from the rows it already has.
         * `settings` are the visual's; without them the tab's stored ones are used.
         */
        const runVisual = async (model: RegisteredModel, tabId: string, settings: VisualSettings | null, refresh: boolean) => {
            const tab = modelTabs(model.id).find((candidate) => candidate.id === tabId);
            const success = tab?.result.lastSuccess;
            if (!tab?.ran || !success || tab.result.running) return;
            const metadata = get().metadataByModel[model.id];
            const query = visualQuery(settings ?? reconcileVisual(tab.content.visual, success.result.columns), tab.ran, metadata?.status === "ready" ? metadata.metadata : null);
            if (!query) return;
            const had = tab.visualRun;
            if (had?.running ? had.dax === query.dax : !refresh && had?.outcome?.status === "success" && covers(had.fields, query.fields)) return;
            // The fields moved on while rows for the earlier ones were on their way: that answer is no longer wanted.
            const earlier = visualHandles.get(tabId);
            visualHandles.delete(tabId);
            earlier?.cancel();

            const handle = startRun(services.models, model, query.dax, tab.ran.rowLimit);
            visualHandles.set(tabId, handle);
            patchTab(model.id, tabId, (current) => ({ ...current, visualRun: { ...query, outcome: null, running: true } }));
            const outcome = await handle.promise;
            if (visualHandles.get(tabId) !== handle) return;
            visualHandles.delete(tabId);
            // The table is left as it is whatever the answer, and these runs stay out of the history: they are the app's query, not the viewer's.
            patchTab(model.id, tabId, (current) => ({
                ...current,
                visualRun: { ...query, outcome, running: false },
                messages: [...current.messages, describeOutcome(outcome, "visual")],
            }));
        };

        return {
            layout: DEFAULT_LAYOUT,
            models: services.models.listModels(),
            probes: {},
            selectedModelId: null,
            diagramPick: null,
            metadataByModel: {},
            tabsByModel: {},
            activeTabByModel: {},
            savedQueries: [],
            recentRuns: [],
            savedCounts: {},
            editorCommands: {},
            daxInsert: null,
            notice: null,
            ready: false,

            async init() {
                // Not waited for: the picker lists the models without their counts, and a count that cannot be read is left out.
                for (const model of get().models) {
                    void services.store.listQueries(model.id).then((queries) => set({ savedCounts: { ...get().savedCounts, [model.id]: queries.length } }), () => undefined);
                }
                const [storedLayout, lastModel] = await Promise.all([
                    services.store.getSetting<unknown>(LAYOUT_SETTING_KEY),
                    services.store.getSetting<string>(LAST_MODEL_SETTING_KEY),
                ]);
                set({ layout: sanitizeLayout(storedLayout) });
                await Promise.all(get().models.map((model) => get().probeModel(model.id)));
                const available = get().models.filter((model) => get().probes[model.id]?.status === "available");
                const initial = available.find((model) => model.id === lastModel) ?? available[0];
                if (initial) get().selectModel(initial.id);
                set({ ready: true });
            },

            updateLayout(update) {
                const next = update(get().layout);
                if (next === get().layout) return;
                set({ layout: next });
                void services.store.setSetting(LAYOUT_SETTING_KEY, next);
            },

            async probeModel(modelId) {
                const model = get().models.find((m) => m.id === modelId);
                if (!model) return;
                set({ probes: { ...get().probes, [modelId]: { status: "checking" } } });
                const result = await services.models.probe(model);
                set({ probes: { ...get().probes, [modelId]: result } });
            },

            selectModel(modelId) {
                if (get().probes[modelId]?.status !== "available") return;
                set({ selectedModelId: modelId, diagramPick: null, savedQueries: [], recentRuns: [] });
                if (!modelTabs(modelId).length) addTab(modelId, createTab("Query 1"));
                void services.store.setSetting(LAST_MODEL_SETTING_KEY, modelId);
                void get().loadMetadata();
                void get().refreshQueries();
            },

            pickInDiagram(pick) {
                if (get().diagramPick !== pick) set({ diagramPick: pick });
            },

            async loadMetadata(refresh = false) {
                const model = selectedModel();
                if (!model) return;
                const setState = (state: MetadataState) => set({ metadataByModel: { ...get().metadataByModel, [model.id]: state } });
                if (refresh || get().metadataByModel[model.id]?.status !== "ready") setState({ status: "loading" });
                try {
                    const metadata = await (refresh ? metadataCache.refresh(model) : metadataCache.get(model));
                    setState({ status: "ready", metadata });
                    // A query typed or pasted before the metadata arrived could not be told from hand-written DAX. Now it can.
                    // The same goes for the query a result on screen was run from, which the visual's own query is written from.
                    const tabs = modelTabs(model.id);
                    const attach = <T extends { dax: string; builder: BuilderState | null; attached: boolean }>(query: T): T =>
                        query.attached || !isBuilderDax(query.dax, metadata) ? query : { ...query, builder: parseBuilderDax(query.dax, metadata), attached: true };
                    const reread = tabs.map((tab) => {
                        const content = tab.readOnly ? tab.content : attach(tab.content);
                        const ran = tab.ran && attach(tab.ran);
                        return content === tab.content && ran === tab.ran ? tab : { ...tab, content, ran };
                    });
                    if (reread.some((tab, index) => tab !== tabs[index])) set({ tabsByModel: { ...get().tabsByModel, [model.id]: reread } });
                } catch (error) {
                    setState({ status: "unavailable", message: error instanceof Error ? error.message : String(error) });
                }
            },

            setNotice(notice) {
                set({ notice });
            },

            registerEditorCommands(commands) {
                set({ editorCommands: commands });
            },

            insertIntoDax(text) {
                const tab = selectActiveTab(get());
                if (!tab || tab.readOnly) return;
                if (!get().layout.views.dax) get().updateLayout((layout) => toggleView(layout, "dax"));
                set({ daxInsert: { tabId: tab.id, text } });
            },

            takeDaxInsert(tabId) {
                const waiting = get().daxInsert;
                if (waiting?.tabId !== tabId) return null;
                set({ daxInsert: null });
                return waiting.text;
            },

            newTab() {
                const modelId = get().selectedModelId;
                if (modelId) addTab(modelId, createTab(nextQueryName(modelTabs(modelId))));
            },

            setActiveTab(tabId) {
                const modelId = get().selectedModelId;
                if (!modelId || !modelTabs(modelId).some((tab) => tab.id === tabId)) return;
                set({ activeTabByModel: { ...get().activeTabByModel, [modelId]: tabId } });
            },

            closeTab(tabId) {
                const modelId = get().selectedModelId;
                if (!modelId) return;
                const tabs = modelTabs(modelId);
                const index = tabs.findIndex((tab) => tab.id === tabId);
                if (index < 0) return;
                runHandles.get(tabId)?.cancel();
                visualHandles.get(tabId)?.cancel();
                // A model always has at least one tab, so closing the last one opens a fresh query.
                const remaining = tabs.filter((tab) => tab.id !== tabId);
                const next = remaining.length ? remaining : [createTab("Query 1")];
                const active = get().activeTabByModel[modelId];
                const nextActive = active === tabId ? next[Math.min(index, next.length - 1)].id : active;
                set({
                    tabsByModel: { ...get().tabsByModel, [modelId]: next },
                    activeTabByModel: { ...get().activeTabByModel, [modelId]: nextActive },
                });
            },

            setDax(dax) {
                patchContent((content) => (dax === content.dax ? content : contentAfterDaxEdit(content, dax, readyMetadata())));
            },

            updateBuilder(update) {
                patchBuilder(update);
            },

            toggleField(item) {
                patchBuilder((builder) => {
                    const present = builder.items.some((existing) => sameItem(existing, item));
                    if (!present) return { ...builder, items: [...builder.items, item] };
                    // Removing a field also removes any sort on it, which would otherwise be left behind.
                    return {
                        ...builder,
                        items: builder.items.filter((existing) => !sameItem(existing, item)),
                        sort: builder.sort.filter((sort) => !sameItem(sort.item, item)),
                    };
                });
            },

            regenerateFromBuilder() {
                const metadata = readyMetadata();
                if (!metadata) return;
                patchContent((content) => contentAfterBuilderUpdate(content, content.builder ?? EMPTY_BUILDER, metadata));
            },

            setRowLimit(rowLimit) {
                if (!Number.isInteger(rowLimit) || rowLimit < 1) return;
                patchContent((content) => ({ ...content, rowLimit }));
            },

            defineMeasure(name, mode) {
                const metadata = readyMetadata();
                if (!metadata) return;
                const apply = mode === "define" ? defineMeasure : mode === "dependents" ? defineDependentMeasures : defineAndExpandMeasure;
                try {
                    patchContent((content) => {
                        if (content.attached) return contentAfterBuilderUpdate(content, apply(content.builder ?? EMPTY_BUILDER, metadata, name), metadata);
                        // A hand-written query gets the definitions inserted into its text.
                        const defined = apply(EMPTY_BUILDER, metadata, name).measures;
                        return contentAfterDaxEdit(content, insertDefinitions(content.dax, defined), metadata);
                    });
                } catch (error) {
                    set({ notice: { kind: "error", text: error instanceof Error ? error.message : String(error) } });
                }
            },

            setVisual(visual) {
                patchContent((content) => ({ ...content, visual }));
            },

            async run() {
                const model = selectedModel();
                const tab = activeTab();
                if (!model || !tab || tab.result.running || visualHandles.has(tab.id) || !hasQueryToRun(tab.content)) return;
                const { id: tabId, name } = tab;
                const dax = tab.content.dax;
                const ran: RanQuery = { dax, builder: tab.content.builder, attached: tab.content.attached, rowLimit: tab.content.rowLimit };
                const handle = startRun(services.models, model, dax, ran.rowLimit);
                runHandles.set(tabId, handle);
                patchTab(model.id, tabId, (current) => ({ ...current, result: runStarted(current.result) }));

                const outcome = await handle.promise;
                if (runHandles.get(tabId) === handle) runHandles.delete(tabId);
                patchTab(model.id, tabId, (current) => ({
                    ...current,
                    result: runSettled(current.result, outcome),
                    // A new result starts unsorted and unfiltered, and the visual's rows for the result before it go. A failure keeps what is still showing.
                    ...(outcome.status === "success" ? { ran, visualRun: null, gridView: EMPTY_GRID_VIEW } : {}),
                    messages: [...current.messages, describeOutcome(outcome)],
                    resultsTab: outcome.status === "success" ? "results" : "messages",
                }));
                get().updateLayout((layout) => setCollapsed(layout, "results", false));

                // The visual's own rows are asked for once the table has its result, and only while the visual is on.
                const settings = modelTabs(model.id).find((candidate) => candidate.id === tabId)?.content.visual ?? null;
                const shown = outcome.status === "success" && shownParts(reconcileVisual(settings, outcome.result.columns)).showVisual;
                const visualDone = shown ? runVisual(model, tabId, null, true) : Promise.resolve();

                // Stopping a wait is not a run worth keeping in the history.
                if (outcome.status === "success" || outcome.failure.kind !== "cancelled") {
                    try {
                        await services.store.recordRun({
                            modelId: model.id,
                            queryName: name,
                            dax,
                            ranAt: new Date().toISOString(),
                            outcome: outcome.status === "success"
                                ? { status: "success", rowCount: outcome.result.rows.length, durationMs: outcome.durationMs }
                                : { status: "error", kind: outcome.failure.kind, message: outcome.failure.message },
                        });
                        if (get().selectedModelId === model.id) set({ recentRuns: await services.store.listRuns(model.id, RECENT_RUNS_SHOWN) });
                    } catch {
                        // History is a convenience; failing to record a run must not disturb the result.
                    }
                }
                await visualDone;
            },

            cancelRun() {
                const tab = activeTab();
                if (!tab) return;
                runHandles.get(tab.id)?.cancel();
                visualHandles.get(tab.id)?.cancel();
            },

            async loadVisual(settings, refresh = false) {
                const model = selectedModel();
                const tab = activeTab();
                if (model && tab) await runVisual(model, tab.id, settings, refresh);
            },

            openAsQuery(dax) {
                const modelId = get().selectedModelId;
                if (modelId) addTab(modelId, createTab(nextQueryName(modelTabs(modelId)), { content: contentFromDax(dax, null, readyMetadata()) }));
            },

            setGridView(view) {
                const modelId = get().selectedModelId;
                const tab = activeTab();
                if (modelId && tab) patchTab(modelId, tab.id, (current) => ({ ...current, gridView: view }));
            },

            setResultsTab(resultsTab) {
                const modelId = get().selectedModelId;
                const tab = activeTab();
                if (modelId && tab) patchTab(modelId, tab.id, (current) => ({ ...current, resultsTab }));
            },

            addSortToQuery(sort) {
                patchBuilder((builder) => ({ ...builder, sort: [sort, ...builder.sort.filter((existing) => !sameItem(existing.item, sort.item))] }));
                get().setGridView({ ...(activeTab()?.gridView ?? EMPTY_GRID_VIEW), sort: null });
            },

            addFilterToQuery(filter) {
                patchBuilder((builder) => ({ ...builder, filters: [...builder.filters, filter] }));
                const view = activeTab()?.gridView ?? EMPTY_GRID_VIEW;
                const columnName = `${filter.table}[${filter.column}]`;
                get().setGridView({ ...view, filters: view.filters.filter((existing) => existing.column !== columnName) });
            },

            async loadColumnValues(table, column, search = "") {
                const model = selectedModel();
                const metadata = readyMetadata();
                if (!model || !metadata) return { values: [], truncated: false };
                const dataType = columnDataType(metadata, table, column);
                const dax = columnValuesQuery(table, column, searchesModel(dataType) ? search : "");
                return readColumnValues(await services.models.runQuery(model, dax, VALUE_LIST_LIMIT + 1), dataType);
            },

            async refreshQueries() {
                const modelId = get().selectedModelId;
                if (!modelId) return;
                const [savedQueries, recentRuns] = await Promise.all([services.store.listQueries(modelId), services.store.listRuns(modelId, RECENT_RUNS_SHOWN)]);
                // Every save, duplicate and delete ends here, which is what keeps the picker's count in step.
                set({ savedCounts: { ...get().savedCounts, [modelId]: savedQueries.length } });
                if (get().selectedModelId === modelId) set({ savedQueries, recentRuns });
            },

            async saveActive(input) {
                const modelId = get().selectedModelId;
                const tab = activeTab();
                if (!modelId || !tab || tab.readOnly) return;
                const content = tab.content;
                if (tab.savedQueryId) {
                    await services.store.saveOver(tab.savedQueryId, content);
                    patchTab(modelId, tab.id, (current) => ({ ...current, savedContent: content }));
                } else {
                    const saved = await services.store.saveNew({ modelId, name: input?.name ?? "", description: input?.description ?? "", content });
                    patchTab(modelId, tab.id, (current) => ({ ...current, savedQueryId: saved.id, name: saved.name, savedContent: content }));
                }
                await get().refreshQueries();
            },

            openSaved(queryId) {
                const modelId = get().selectedModelId;
                const query = get().savedQueries.find((saved) => saved.id === queryId);
                if (!modelId || !query) return;
                const open = modelTabs(modelId).find((tab) => tab.savedQueryId === queryId && !tab.readOnly);
                if (open) get().setActiveTab(open.id);
                else addTab(modelId, createTab(query.name, { savedQueryId: query.id, content: query.content, savedContent: query.content }));
            },

            async renameSaved(queryId, name) {
                const saved = await services.store.rename(queryId, name);
                const tabsByModel = Object.fromEntries(
                    Object.entries(get().tabsByModel).map(([modelId, tabs]) => [modelId, tabs.map((tab) => (tab.savedQueryId === queryId && !tab.readOnly ? { ...tab, name: saved.name } : tab))]),
                );
                set({ tabsByModel });
                await get().refreshQueries();
            },

            async describeSaved(queryId, description) {
                await services.store.setDescription(queryId, description);
                await get().refreshQueries();
            },

            async duplicateSaved(queryId) {
                const query = get().savedQueries.find((saved) => saved.id === queryId);
                if (!query) return;
                await services.store.duplicate(queryId, `${query.name} copy`);
                await get().refreshQueries();
            },

            async deleteSaved(queryId) {
                await services.store.deleteQuery(queryId);
                // Open tabs for the deleted query stay open as unsaved queries, so nothing the viewer was editing disappears.
                const tabsByModel = Object.fromEntries(
                    Object.entries(get().tabsByModel).map(([modelId, tabs]) => [modelId, tabs.map((tab) => (tab.savedQueryId === queryId ? { ...tab, savedQueryId: null, savedContent: null, readOnly: false } : tab))]),
                );
                set({ tabsByModel });
                await get().refreshQueries();
            },

            previewVersion(query, version) {
                const modelId = get().selectedModelId;
                if (!modelId) return;
                const when = new Date(version.savedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
                addTab(modelId, createTab(`${query.name} (${when})`, { savedQueryId: query.id, readOnly: true, content: version.content, savedContent: version.content }));
            },

            async restoreVersion(queryId, versionId) {
                const restored = await services.store.restoreVersion(queryId, versionId);
                const tabsByModel = Object.fromEntries(
                    Object.entries(get().tabsByModel).map(([modelId, tabs]) => [
                        modelId,
                        tabs.map((tab) => (tab.savedQueryId === queryId && !tab.readOnly ? { ...tab, content: restored.content, savedContent: restored.content } : tab)),
                    ]),
                );
                set({ tabsByModel });
                await get().refreshQueries();
            },

            openRun(run) {
                get().openAsQuery(run.dax);
            },

            async openExternal(modelId, name, dax, builder) {
                if (get().selectedModelId !== modelId) get().selectModel(modelId);
                if (get().selectedModelId !== modelId) return;
                // Whether the query attaches to the builder depends on the model's metadata, which a model just switched to has not loaded yet.
                await get().loadMetadata();
                if (get().selectedModelId !== modelId) return;
                const metadata = readyMetadata();
                // A Linked table carries a builder query with its row limit in it. It opens as the query it was made from, with that limit.
                const limited = metadata ? readLimitedBuilderDax(dax, metadata) : null;
                const content = limited ? { ...contentFromDax(limited.dax, builder, metadata), rowLimit: limited.rowLimit } : contentFromDax(dax, builder, metadata);
                addTab(modelId, createTab(name, { content }));
            },
        };
    });
}

export const AppStoreContext = createContext<AppStore | null>(null);

export function useApp<T>(selector: (state: AppState) => T): T {
    const store = useContext(AppStoreContext);
    if (!store) throw new Error("useApp must be used inside an AppStoreContext provider.");
    return useStore(store, selector);
}

/** The store itself, for event handlers that need the latest state without subscribing. */
export function useAppStore(): AppStore {
    const store = useContext(AppStoreContext);
    if (!store) throw new Error("useAppStore must be used inside an AppStoreContext provider.");
    return store;
}

const EMPTY_TABS: readonly QueryTab[] = [];

// Selectors return stored references (never fresh objects), so components only re-render on real changes.

/** The selected model's open tabs. */
export function selectModelTabs(state: AppState): readonly QueryTab[] {
    return (state.selectedModelId && state.tabsByModel[state.selectedModelId]) || EMPTY_TABS;
}

/** The id of the selected model's active tab. */
export function selectActiveTabId(state: AppState): string | null {
    return (state.selectedModelId && state.activeTabByModel[state.selectedModelId]) || null;
}

/** The selected model's active tab. */
export function selectActiveTab(state: AppState): QueryTab | null {
    const id = selectActiveTabId(state);
    return selectModelTabs(state).find((tab) => tab.id === id) ?? null;
}

export function selectSelectedModel(state: AppState): RegisteredModel | null {
    return state.models.find((model) => model.id === state.selectedModelId) ?? null;
}

/** The selected model's metadata state, or null when no model is selected. */
export function selectMetadataState(state: AppState): MetadataState | null {
    return (state.selectedModelId && state.metadataByModel[state.selectedModelId]) || null;
}

/** The selected model's metadata when it has loaded. */
export function selectMetadata(state: AppState): ModelMetadata | null {
    const metadata = selectMetadataState(state);
    return metadata?.status === "ready" ? metadata.metadata : null;
}
