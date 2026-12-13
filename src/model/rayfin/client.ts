import { ModelError, type FailureKind, type ModelClient, type ModelMetadata, type ProbeResult, type QueryResult, type RegisteredModel } from "../types";
import { buildMetadata, mapResultDataType, METADATA_QUERIES, type RawTable } from "./metadata-mapping";

/** What the semantic model connector's `executeQuery` resolves to. Mirrors the SDK's `SemanticModelQueryResult`. */
export type ConnectorQueryResult =
    | { readonly status: "success"; readonly table: RawTable; readonly requestId?: string }
    | {
          readonly status: "error";
          readonly error: { readonly category: string; readonly message: string; readonly code?: string; readonly httpStatus?: number };
          readonly requestId?: string;
      };

/**
 * Runs one DAX query through the named connector, as the signed-in viewer. Never rejects for a query failure:
 * those come back as `status: "error"`. The app passes a function over the Rayfin client; tests pass a fake.
 */
export type ExecuteQuery = (connectorName: string, input: { query: string; resultSetRowCountLimit?: number }) => Promise<ConnectorQueryResult>;

/**
 * Rewrites a query so that the model applies the row limit, or answers null for a query it cannot rewrite.
 * The app passes the builder's own rewrite: only the builder knows the shape of the queries it writes.
 */
export type LimitQuery = (dax: string, rowLimit: number, metadata: ModelMetadata) => string | null;

const PROBE_QUERY = `EVALUATE ROW ( "ok", 1 )`;

const KIND_BY_CATEGORY: Record<string, FailureKind> = {
    query: "dax",
    overflow: "tooLarge",
    network: "network",
    api: "service",
    unknown: "service",
};

function looksLikePermission(error: { message: string; code?: string; httpStatus?: number }): boolean {
    if (error.httpStatus === 401 || error.httpStatus === 403) return true;
    return /permission|forbidden|unauthori[sz]ed|access denied|not authori[sz]ed|\b40[13]\b/i.test(`${error.code ?? ""} ${error.message}`);
}

/** The model client for the deployed app: every call goes through a `fabric-semanticmodel` connector as the viewer. */
export class RayfinModelClient implements ModelClient {
    /** The metadata last loaded for each model, which the rewrite of a query needs. */
    private readonly metadata = new Map<string, ModelMetadata>();

    constructor(
        private readonly models: readonly RegisteredModel[],
        private readonly execute: ExecuteQuery,
        private readonly limitQuery?: LimitQuery,
    ) {}

    listModels(): readonly RegisteredModel[] {
        return this.models;
    }

    /** A one-row query is the cheapest way to learn whether this viewer can query the model. */
    async probe(model: RegisteredModel): Promise<ProbeResult> {
        try {
            const result = await this.execute(model.id, { query: PROBE_QUERY, resultSetRowCountLimit: 1 });
            if (result.status === "success") return { status: "available" };
            // The hint covers the usual cause. The service's own words are kept, as a wrong id or a tenant setting is refused the same way.
            if (looksLikePermission(result.error)) return { status: "unavailable", reason: "permission", message: "You need Build permission on this model.", detail: result.error.message };
            return { status: "unavailable", reason: "error", message: result.error.message };
        } catch (error) {
            return { status: "unavailable", reason: "error", message: error instanceof Error ? error.message : String(error) };
        }
    }

    async loadMetadata(model: RegisteredModel): Promise<ModelMetadata> {
        const run = async (query: string): Promise<RawTable> => (await this.run(model, query, undefined)).table;
        const [tables, columns, measures, relationships] = await Promise.all([
            run(METADATA_QUERIES.tables),
            run(METADATA_QUERIES.columns),
            run(METADATA_QUERIES.measures),
            run(METADATA_QUERIES.relationships),
        ]);
        const metadata = buildMetadata({ tables, columns, measures, relationships });
        this.metadata.set(model.id, metadata);
        return metadata;
    }

    async runQuery(model: RegisteredModel, dax: string, rowLimit: number, signal?: AbortSignal): Promise<QueryResult> {
        // The deployed service returns every row whatever limit is sent. A query the builder wrote is rewritten so
        // that the model itself stops at the limit; any other query is sent as written and its whole result arrives.
        const metadata = this.metadata.get(model.id);
        const limited = metadata && this.limitQuery ? this.limitQuery(dax, rowLimit, metadata) : null;
        const { table } = await this.run(model, limited ?? dax, rowLimit, signal);
        const over = table.rows.length > rowLimit;
        return {
            columns: table.columns.map((column) => ({ name: column.name, dataType: mapResultDataType(column.dataType) })),
            // Still cut here: a rewritten query can return a few more rows than the limit, where rows tie with the last one.
            rows: over ? table.rows.slice(0, rowLimit) : table.rows,
            ...(over && limited === null ? { totalRows: table.rows.length } : {}),
        };
    }

    private async run(model: RegisteredModel, query: string, rowLimit: number | undefined, signal?: AbortSignal): Promise<{ table: RawTable }> {
        if (signal?.aborted) throw new ModelError({ kind: "cancelled", message: "Stopped waiting for the result." });
        const call = this.execute(model.id, { query, ...(rowLimit !== undefined ? { resultSetRowCountLimit: rowLimit } : {}) }).catch((error: unknown): ConnectorQueryResult => ({
            status: "error",
            error: { category: "unknown", message: error instanceof Error ? error.message : String(error) },
        }));
        // The connector has no cancel, so an abort only stops this call waiting; the query runs on.
        const aborted = new Promise<never>((_, reject) => {
            signal?.addEventListener("abort", () => reject(new ModelError({ kind: "cancelled", message: "Stopped waiting for the result." })), { once: true });
        });
        const result = await Promise.race([call, aborted]);
        if (result.status === "success") return { table: result.table };
        throw new ModelError({ kind: KIND_BY_CATEGORY[result.error.category] ?? "service", message: result.error.message });
    }
}
