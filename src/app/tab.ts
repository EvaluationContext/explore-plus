import { generateDax } from "@/builder/generate";
import { isBuilderDax, parseBuilderDax } from "@/builder/parse";
import { EMPTY_BUILDER, type BuilderState, type OutputItem } from "@/builder/types";
import { EMPTY_RESULT_STATE, type ResultState } from "@/model/run";
import { DEFAULT_ROW_LIMIT, type FailureKind, type ModelMetadata } from "@/model/types";
import type { QueryContent } from "@/queries/types";
import { EMPTY_GRID_VIEW, type GridView } from "@/results/types";
import type { RanQuery, VisualRun } from "@/results/visual-query";

/** One line in a tab's Messages view. */
export interface RunMessage {
    /** ISO timestamp. */
    readonly at: string;
    readonly kind: "success" | FailureKind;
    readonly text: string;
    /** Set on a run of the visual's own query, which Messages lists apart from the query's runs. */
    readonly source?: "visual";
}

/** One open query and everything that belongs to it, so switching tabs loses nothing. */
export interface QueryTab {
    readonly id: string;
    readonly name: string;
    /** The saved query this tab edits, or null for a query that has not been saved. */
    readonly savedQueryId: string | null;
    /** True for a preview of an earlier version: it can be read and run, not edited or saved. */
    readonly readOnly: boolean;
    readonly content: QueryContent;
    /** The content as last saved, used to tell whether the tab has unsaved changes. */
    readonly savedContent: QueryContent | null;
    readonly result: ResultState;
    /** The query as it was when `result.lastSuccess` was run, or null before the first result. */
    readonly ran: RanQuery | null;
    /** The visual's own query for that result and how it ended, or null when none has been sent. */
    readonly visualRun: VisualRun | null;
    readonly gridView: GridView;
    readonly messages: readonly RunMessage[];
    readonly resultsTab: "results" | "messages";
}

export const EMPTY_CONTENT: QueryContent = { dax: "", builder: EMPTY_BUILDER, attached: true, rowLimit: DEFAULT_ROW_LIMIT, visual: null };

let tabCounter = 0;

export function createTab(name: string, init: Partial<Pick<QueryTab, "savedQueryId" | "readOnly" | "content" | "savedContent">> = {}): QueryTab {
    return {
        id: `tab-${++tabCounter}`,
        name,
        savedQueryId: null,
        readOnly: false,
        content: EMPTY_CONTENT,
        savedContent: null,
        result: EMPTY_RESULT_STATE,
        ran: null,
        visualRun: null,
        gridView: EMPTY_GRID_VIEW,
        messages: [],
        resultsTab: "results",
        ...init,
    };
}

/** The next free "Query n" name among the given tabs. */
export function nextQueryName(tabs: readonly QueryTab[]): string {
    const used = tabs.map((tab) => /^Query (\d+)$/.exec(tab.name)).filter(Boolean).map((match) => Number(match![1]));
    return `Query ${used.length ? Math.max(...used) + 1 : 1}`;
}

/** A saved query is dirty when its content differs from what was saved; an unsaved one when it has any DAX. */
export function isDirty(tab: QueryTab): boolean {
    if (tab.readOnly) return false;
    if (!tab.savedContent) return tab.content.dax.trim() !== "";
    return JSON.stringify(tab.content) !== JSON.stringify(tab.savedContent);
}

/**
 * The generated query always returns group-by columns before measures, so the builder
 * keeps its items in that order too. Order within columns and within measures is kept.
 */
export function normalizeItems(items: readonly OutputItem[]): OutputItem[] {
    return [...items.filter((item) => item.kind === "column"), ...items.filter((item) => item.kind === "measure")];
}

/** Whether the content holds a query to run. A builder query with nothing in its output is only its DEFINE block, which the model refuses. */
export function hasQueryToRun(content: QueryContent): boolean {
    if (content.dax.trim() === "") return false;
    return !content.attached || (content.builder?.items.length ?? 0) > 0;
}

/** The content after the builder changed: the DAX is regenerated and the query is attached. */
export function contentAfterBuilderUpdate(content: QueryContent, builder: BuilderState, metadata: ModelMetadata): QueryContent {
    const normalized = { ...builder, items: normalizeItems(builder.items) };
    return { ...content, builder: normalized, dax: generateDax(normalized, metadata), attached: true };
}

/**
 * The content after the DAX text was edited by hand. Text the builder can represent keeps the
 * query attached and updates the builder to match; anything else detaches it and keeps the
 * builder's last state so the viewer can regenerate from it.
 */
export function contentAfterDaxEdit(content: QueryContent, dax: string, metadata: ModelMetadata | null): QueryContent {
    if (metadata && isBuilderDax(dax, metadata)) {
        const parsed = parseBuilderDax(dax, metadata)!;
        // With nothing in the output the text holds only the definitions, so the filters and sort waiting for an output are kept.
        const builder = parsed.items.length === 0 && content.builder ? { ...parsed, filters: content.builder.filters, sort: content.builder.sort } : parsed;
        return { ...content, dax, builder, attached: true };
    }
    const builderIsEmpty = !content.builder || content.builder.items.length === 0;
    if (dax.trim() === "" && builderIsEmpty) return { ...content, dax, builder: EMPTY_BUILDER, attached: true };
    return { ...content, dax, attached: false };
}
