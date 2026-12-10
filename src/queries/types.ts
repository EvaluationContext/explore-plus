import type { BuilderState } from "@/builder/types";
import type { FailureKind } from "@/model/types";
import type { VisualSettings } from "@/results/types";

/** Everything that makes up a query at one point in time. This is what a version stores. */
export interface QueryContent {
    readonly dax: string;
    /** The builder's last state, or null for a query that never had one. */
    readonly builder: BuilderState | null;
    /** True while the DAX is the builder's own output. */
    readonly attached: boolean;
    readonly rowLimit: number;
    readonly visual: VisualSettings | null;
}

export interface SavedQuery {
    readonly id: string;
    /** `RegisteredModel.id` of the model the query was written on. */
    readonly modelId: string;
    readonly name: string;
    readonly description: string;
    readonly content: QueryContent;
    /** ISO timestamp of the last save of `content`. Rename and description edits do not change it. */
    readonly savedAt: string;
}

/** The state a query had before a save or a restore replaced it. */
export interface QueryVersion {
    readonly id: string;
    readonly queryId: string;
    readonly content: QueryContent;
    /** ISO timestamp of when this content was saved as the current state. */
    readonly savedAt: string;
}

export type RunRecordOutcome =
    | { readonly status: "success"; readonly rowCount: number; readonly durationMs: number }
    | { readonly status: "error"; readonly kind: FailureKind; readonly message: string };

export interface QueryRun {
    readonly id: string;
    readonly modelId: string;
    readonly queryName: string;
    /** The DAX exactly as it ran. */
    readonly dax: string;
    readonly ranAt: string;
    readonly outcome: RunRecordOutcome;
}

export const MAX_VERSIONS = 5;
export const MAX_RUNS_PER_MODEL = 50;

/**
 * Per-viewer persistence. Every method only ever sees the current viewer's rows.
 * Two implementations: `LocalQueryStore` (localStorage) and, later, Rayfin data entities.
 */
export interface QueryStore {
    listQueries(modelId: string): Promise<SavedQuery[]>;
    getQuery(id: string): Promise<SavedQuery | null>;
    /** Saves a new query. Rejects when `name` is blank. */
    saveNew(input: { modelId: string; name: string; description: string; content: QueryContent }): Promise<SavedQuery>;
    /** Replaces a query's content, keeping what it replaced as a version and pruning to `MAX_VERSIONS`. */
    saveOver(id: string, content: QueryContent): Promise<SavedQuery>;
    /** Neither of these creates a version or changes `savedAt`. */
    rename(id: string, name: string): Promise<SavedQuery>;
    setDescription(id: string, description: string): Promise<SavedQuery>;
    /** A new query with the same content and no versions. */
    duplicate(id: string, name: string): Promise<SavedQuery>;
    /** Removes the query and its versions. */
    deleteQuery(id: string): Promise<void>;
    /** Most recent first. */
    listVersions(queryId: string): Promise<QueryVersion[]>;
    /** Makes a version's content current, keeping the content it replaced as a version. */
    restoreVersion(queryId: string, versionId: string): Promise<SavedQuery>;
    recordRun(run: Omit<QueryRun, "id">): Promise<QueryRun>;
    /** Most recent first. */
    listRuns(modelId: string, limit: number): Promise<QueryRun[]>;
    getSetting<T>(key: string): Promise<T | null>;
    setSetting<T>(key: string, value: T): Promise<void>;
}
