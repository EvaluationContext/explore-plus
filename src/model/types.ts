/** Data types the app distinguishes. Model and result types are mapped onto these. */
export type DataType = "string" | "int64" | "double" | "decimal" | "dateTime" | "boolean" | "unknown";

export function isNumeric(type: DataType): boolean {
    return type === "int64" || type === "double" || type === "decimal";
}

/** A semantic model registered with the app. `id` is the connector name in rayfin.yml. */
export interface RegisteredModel {
    readonly id: string;
    readonly name: string;
    readonly workspaceName: string;
    readonly workspaceId: string;
    readonly modelId: string;
}

export interface ModelColumn {
    readonly table: string;
    readonly name: string;
    readonly dataType: DataType;
    readonly formatString?: string;
    readonly description?: string;
    readonly isHidden: boolean;
}

export interface ModelMeasure {
    readonly table: string;
    readonly name: string;
    readonly dataType: DataType;
    /** Absent when the model does not return definitions to this viewer. */
    readonly expression?: string;
    readonly formatString?: string;
    readonly description?: string;
    readonly isHidden: boolean;
}

export interface ModelTable {
    readonly name: string;
    readonly description?: string;
    readonly isHidden: boolean;
    readonly columns: readonly ModelColumn[];
    readonly measures: readonly ModelMeasure[];
}

export type Cardinality = "one" | "many";

export interface ModelRelationship {
    readonly fromTable: string;
    readonly fromColumn: string;
    readonly fromCardinality: Cardinality;
    readonly toTable: string;
    readonly toColumn: string;
    readonly toCardinality: Cardinality;
    readonly isActive: boolean;
    /** `single`: the "to" side filters the "from" side. `both`: filters flow both ways. */
    readonly crossFilter: "single" | "both";
}

/**
 * Everything the model reports, hidden objects included: each table, column and measure says whether it `isHidden`.
 * The model view draws them all. Anything a viewer picks from takes `visibleTables` (./visible) instead.
 */
export interface ModelMetadata {
    readonly tables: readonly ModelTable[];
    readonly relationships: readonly ModelRelationship[];
    /** False when measures came back without expressions, which disables the Define commands. */
    readonly definitionsReadable: boolean;
}

export type ProbeResult =
    | { readonly status: "available" }
    | {
          readonly status: "unavailable";
          readonly reason: "permission" | "error";
          readonly message: string;
          /** What the service said, where `message` is the app's own summary of it. */
          readonly detail?: string;
      };

/**
 * Why a query failed, as the specs distinguish them.
 * `dax`: the model rejected the query. `service`: permission or service error.
 * `tooLarge`: result too large or a value out of range. `network`: could not reach the service.
 * `timeout`: no response in time. `cancelled`: the viewer stopped waiting.
 */
export type FailureKind = "dax" | "service" | "tooLarge" | "network" | "timeout" | "cancelled";

export interface QueryFailure {
    readonly kind: FailureKind;
    readonly message: string;
}

/** Thrown by `ModelClient.runQuery` and `loadMetadata`. */
export class ModelError extends Error {
    readonly kind: FailureKind;
    constructor(failure: QueryFailure) {
        super(failure.message);
        this.name = "ModelError";
        this.kind = failure.kind;
    }
}

export interface ResultColumn {
    readonly name: string;
    readonly dataType: DataType;
}

/** Rows are row-major and aligned with `columns`. Dates are ISO strings, blanks are null. */
export interface QueryResult {
    readonly columns: readonly ResultColumn[];
    readonly rows: readonly (readonly unknown[])[];
    /** How many rows the query returns in all, when the model sent every one of them and `rows` is only the first of them. */
    readonly totalRows?: number;
}

/** The outcome of one run, as the run controller reports it. */
export type RunOutcome =
    | { readonly status: "success"; readonly result: QueryResult; readonly rowLimitReached: boolean; readonly durationMs: number }
    | { readonly status: "error"; readonly failure: QueryFailure; readonly durationMs: number };

/**
 * Everything the app needs from a semantic model. Two implementations:
 * `FixtureModelClient` (local, no tenant) and `RayfinModelClient` (the deployed app, through its connectors).
 */
export interface ModelClient {
    listModels(): readonly RegisteredModel[];
    /** Whether this viewer can query the model. Never throws. */
    probe(model: RegisteredModel): Promise<ProbeResult>;
    /** Throws `ModelError` when metadata cannot be loaded. */
    loadMetadata(model: RegisteredModel): Promise<ModelMetadata>;
    /**
     * Runs one DAX query and resolves with at most `rowLimit` rows. Throws `ModelError` on failure.
     * Aborting `signal` stops waiting; it does not stop the query on the model.
     */
    runQuery(model: RegisteredModel, dax: string, rowLimit: number, signal?: AbortSignal): Promise<QueryResult>;
}

export const DEFAULT_ROW_LIMIT = 1000;
export const QUERY_TIMEOUT_MS = 5 * 60 * 1000;
