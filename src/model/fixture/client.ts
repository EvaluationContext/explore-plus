import { columnValuesQuery, VALUE_LIST_LIMIT } from "@/builder/column-values";
import { containsText, tokenize, unquote, type TokenKind } from "@/builder/tokenizer";
import type { BuilderState } from "@/builder/types";
import { fixtureModels } from "../registry";
import { ModelError, type ModelClient, type ModelMeasure, type ModelMetadata, type ProbeResult, type QueryResult, type RegisteredModel } from "../types";
import { defaultControls, type FixtureControls, type SimulatedFailure } from "./controls";
import { fixtures } from "./index";
import { synthesizeResult } from "./synthesize";
import type { ModelFixture } from "./types";

export interface FixtureModelClientOptions {
    readonly controls?: FixtureControls;
    /** Recognises DAX in the builder's form. Until the real parser is injected, nothing is recognised. */
    readonly parseBuilder?: (dax: string, metadata: ModelMetadata) => BuilderState | null;
    /** Reduces DAX to a form in which a query and a recording of it compare equal. */
    readonly normalize?: (dax: string) => string;
}

const NO_PERMISSION = "You need Build permission on this model.";
const HAND_WRITTEN_DAX = "Fixture mode cannot evaluate hand-written DAX. Use the builder, or run this against a real model.";

const FAILURE_MESSAGES: Readonly<Record<SimulatedFailure, string>> = {
    dax: "Query (1, 1) The syntax for the query is incorrect. (Simulated by fixture mode.)",
    service: "The service could not run the query. (Simulated by fixture mode.)",
    tooLarge: "The result is too large to return. Narrow the query. (Simulated by fixture mode.)",
    network: "Could not reach the service. Check your connection and try again. (Simulated by fixture mode.)",
};

function cancelled(): ModelError {
    return new ModelError({ kind: "cancelled", message: "Stopped waiting for the result." });
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(cancelled());
            return;
        }
        if (ms <= 0) {
            resolve();
            return;
        }
        const onAbort = () => {
            clearTimeout(timer);
            reject(cancelled());
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        signal?.addEventListener("abort", onAbort, { once: true });
    });
}

/** Never resolves. Rejects when the caller stops waiting, so a hung query can still be cancelled. */
function untilAborted(signal?: AbortSignal): Promise<never> {
    return new Promise((_, reject) => {
        if (signal?.aborted) reject(cancelled());
        else signal?.addEventListener("abort", () => reject(cancelled()), { once: true });
    });
}

function withoutExpression(measure: ModelMeasure): ModelMeasure {
    const copy: { -readonly [K in keyof ModelMeasure]: ModelMeasure[K] } = { ...measure };
    delete copy.expression;
    return copy;
}

/** The fixture as a real model reports it: hidden objects included and flagged, as the deployed app's mapping keeps them. */
function fixtureMetadata(fixture: ModelFixture, definitionsUnreadable: boolean): ModelMetadata {
    const tables = definitionsUnreadable ? fixture.tables.map((table) => ({ ...table, measures: table.measures.map(withoutExpression) })) : fixture.tables;
    return { tables, relationships: fixture.relationships, definitionsReadable: !definitionsUnreadable };
}

/** The local, no-tenant `ModelClient`. Metadata and results come from ./index; `controls` makes it misbehave on demand. */
export class FixtureModelClient implements ModelClient {
    readonly controls: FixtureControls;
    private readonly parseBuilder: (dax: string, metadata: ModelMetadata) => BuilderState | null;
    private readonly normalize: (dax: string) => string;

    constructor(options: FixtureModelClientOptions = {}) {
        this.controls = options.controls ?? defaultControls();
        this.parseBuilder = options.parseBuilder ?? (() => null);
        this.normalize = options.normalize ?? ((dax) => dax.replace(/\s+/g, " ").trim());
    }

    listModels(): readonly RegisteredModel[] {
        return this.controls.noModels ? [] : fixtureModels;
    }

    async probe(model: RegisteredModel): Promise<ProbeResult> {
        if (this.controls.probeError) {
            return { status: "unavailable", reason: "error", message: "Could not check access to this model. (Simulated by fixture mode.)" };
        }
        const fixture: ModelFixture | undefined = fixtures[model.id];
        if (!fixture) return { status: "unavailable", reason: "error", message: `Fixture mode has no model '${model.id}'.` };
        if (fixture.access === "noPermission") {
            return { status: "unavailable", reason: "permission", message: NO_PERMISSION, detail: "The service refused the viewer. (Simulated by fixture mode.)" };
        }
        return { status: "available" };
    }

    async loadMetadata(model: RegisteredModel): Promise<ModelMetadata> {
        await wait(this.controls.latencyMs);
        if (this.controls.metadataUnavailable) {
            throw new ModelError({ kind: "service", message: "The model's metadata could not be loaded. (Simulated by fixture mode.)" });
        }
        return fixtureMetadata(this.fixtureFor(model), this.controls.definitionsUnreadable);
    }

    async runQuery(model: RegisteredModel, dax: string, rowLimit: number, signal?: AbortSignal): Promise<QueryResult> {
        const { controls } = this;
        await wait(controls.latencyMs, signal);
        if (controls.hang) await untilAborted(signal);

        const failure = controls.failNext ?? controls.failAlways;
        controls.failNext = null;
        if (failure) throw new ModelError({ kind: failure, message: FAILURE_MESSAGES[failure] });

        const result = this.evaluate(this.fixtureFor(model), dax);
        return { columns: result.columns, rows: result.rows.slice(0, Math.max(0, rowLimit)) };
    }

    private fixtureFor(model: RegisteredModel): ModelFixture {
        const fixture: ModelFixture | undefined = fixtures[model.id];
        if (!fixture) throw new ModelError({ kind: "service", message: `Fixture mode has no model '${model.id}'.` });
        if (fixture.access === "noPermission") throw new ModelError({ kind: "service", message: NO_PERMISSION });
        return fixture;
    }

    private evaluate(fixture: ModelFixture, dax: string): QueryResult {
        const text = this.normalize(dax);
        const recording = fixture.recordings.find((candidate) => this.normalize(candidate.dax) === text);
        if (recording) return recording.result;

        const metadata = fixtureMetadata(fixture, this.controls.definitionsUnreadable);
        const list = this.valueList(dax, text);
        if (list) {
            // A filter's value list is the column on its own, in order, as a one-column builder query gives it.
            const item = { kind: "column", table: list.table, name: list.column } as const;
            const keep = list.search === "" ? ({ operator: "isNotBlank", values: [] } as const) : ({ operator: "contains", values: [list.search] } as const);
            const state: BuilderState = { items: [item], filters: [{ table: list.table, column: list.column, ...keep }], measures: [], sort: [{ item, direction: "asc" }] };
            const result = synthesizeResult(state, fixture, metadata);
            return { ...result, rows: result.rows.slice(0, VALUE_LIST_LIMIT + 1) };
        }

        const state = this.parseBuilder(dax, metadata);
        if (state) return synthesizeResult(state, fixture, metadata);

        throw new ModelError({ kind: "dax", message: HAND_WRITTEN_DAX });
    }

    /** The column and search text of a value-list query (see builder/column-values), or null for any other DAX. */
    private valueList(dax: string, text: string): { table: string; column: string; search: string } | null {
        const tokens = tokenize(dax);
        const first = (kind: TokenKind) => {
            const token = tokens.find((candidate) => candidate.kind === kind);
            return token ? unquote(token) : null;
        };
        const table = first("quotedName");
        const column = first("bracketed");
        if (table === null || column === null) return null;
        const search = containsText(first("string") ?? "");
        // Writing the query again from what was read is the check that the DAX is that query and nothing else.
        return this.normalize(columnValuesQuery(table, column, search)) === text ? { table, column, search } : null;
    }
}
