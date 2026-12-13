import type { DefineMode } from "@/app/store";
import type { QueryTab } from "@/app/tab";
import type { QueryContent } from "@/queries/types";
import type { OutputItem } from "./types";

/**
 * How the query stands with the builder.
 * `empty`: nothing yet. `attached`: the DAX is the builder's output. `outOfDate`: hand-edited DAX with a
 * builder state behind it. `daxOnly`: hand-written DAX that never had one. `readOnly`: an earlier version.
 */
export type QueryState = "empty" | "attached" | "outOfDate" | "daxOnly" | "readOnly";

function hasBuilderState(content: QueryContent): boolean {
    // Query measures alone count: the builder writes them as a DEFINE block
    return (content.builder?.items.length ?? 0) > 0 || (content.builder?.measures.length ?? 0) > 0;
}

export function queryState(tab: QueryTab | null): QueryState {
    if (!tab) return "empty";
    if (tab.readOnly) return "readOnly";
    const { content } = tab;
    if (content.attached) return hasBuilderState(content) ? "attached" : "empty";
    if (hasBuilderState(content)) return "outOfDate";
    return content.dax.trim() === "" ? "empty" : "daxOnly";
}

/** The three Define commands, as the ribbon's menu and a measure's menu offer them. */
export const DEFINE_COMMANDS: readonly { readonly mode: DefineMode; readonly label: string; readonly description: string }[] = [
    { mode: "define", label: "Define measure", description: "Copy a model measure into DEFINE" },
    { mode: "dependents", label: "Define dependent measures", description: "Also define every measure it references" },
    { mode: "expand", label: "Define and expand measure", description: "Inline the referenced measures into one expression" },
];

export const READ_ONLY = "This is an earlier version, shown read-only.";
export const DEFINITIONS_UNREADABLE = "You need write permission on the model to read measure definitions.";
export const METADATA_UNAVAILABLE = "Model metadata is unavailable";

/** Why the builder cannot change this query right now, or null when it can. */
export function builderLock(tab: QueryTab | null): string | null {
    if (!tab) return "No query is open.";
    if (tab.readOnly) return READ_ONLY;
    if (tab.content.attached) return null;
    return "The DAX was edited by hand, so the builder cannot change this query.";
}

/** One name for a field across test ids and keys: `Table[Column]` or `[Measure]`, as result columns are named. */
export function fieldId(item: OutputItem): string {
    return item.kind === "column" ? `${item.table}[${item.name}]` : `[${item.name}]`;
}
