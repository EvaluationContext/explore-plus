import { ModelError, QUERY_TIMEOUT_MS, type ModelClient, type QueryFailure, type RegisteredModel, type RunOutcome } from "./types";

export interface RunHandle {
    /** Never rejects. */
    readonly promise: Promise<RunOutcome>;
    /** Stops waiting. The query may carry on running on the model. */
    cancel(): void;
}

export interface RunOptions {
    readonly timeoutMs?: number;
    readonly now?: () => number;
}

const CANCELLED_MESSAGE = "Stopped waiting for the result. The query may still be running on the model.";

function describeDuration(ms: number): string {
    const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`;
    return ms >= 60_000 && ms % 60_000 === 0 ? plural(ms / 60_000, "minute") : plural(Math.round(ms / 100) / 10, "second");
}

function toFailure(error: unknown): QueryFailure {
    if (error instanceof ModelError) return { kind: error.kind, message: error.message };
    return { kind: "service", message: error instanceof Error && error.message ? error.message : String(error) };
}

/**
 * Runs one query and reports how it ended. Whichever of result, failure, timeout and cancel
 * comes first settles the run; anything that arrives afterwards is ignored.
 */
export function startRun(client: ModelClient, model: RegisteredModel, dax: string, rowLimit: number, options: RunOptions = {}): RunHandle {
    const now = options.now ?? (() => performance.now());
    const timeoutMs = options.timeoutMs ?? QUERY_TIMEOUT_MS;
    const started = now();
    const abort = new AbortController();
    let settled = false;
    let resolveOutcome!: (outcome: RunOutcome) => void;
    const promise = new Promise<RunOutcome>((resolve) => {
        resolveOutcome = resolve;
    });

    const settle = (outcome: (durationMs: number) => RunOutcome): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolveOutcome(outcome(Math.round(now() - started)));
    };
    const fail = (failure: QueryFailure): void => settle((durationMs) => ({ status: "error", failure, durationMs }));

    // Both settle before aborting, so the client's own "cancelled" rejection arrives too late to be reported.
    const timer = setTimeout(() => {
        fail({ kind: "timeout", message: `No response after ${describeDuration(timeoutMs)}.` });
        abort.abort();
    }, timeoutMs);
    const cancel = (): void => {
        fail({ kind: "cancelled", message: CANCELLED_MESSAGE });
        abort.abort();
    };

    // Called inside an async function so a client that throws synchronously is reported like one that rejects.
    (async () => client.runQuery(model, dax, rowLimit, abort.signal))().then(
        (result) => settle((durationMs) => ({ status: "success", result, rowLimitReached: result.rows.length >= rowLimit, durationMs })),
        (error: unknown) => fail(toFailure(error)),
    );

    return { promise, cancel };
}

/** What the results area shows. `lastSuccess` stays on screen while a later run is in flight or has failed. */
export interface ResultState {
    readonly outcome: RunOutcome | null;
    readonly lastSuccess: Extract<RunOutcome, { status: "success" }> | null;
    readonly running: boolean;
}

export const EMPTY_RESULT_STATE: ResultState = { outcome: null, lastSuccess: null, running: false };

export function runStarted(state: ResultState): ResultState {
    return { ...state, running: true };
}

export function runSettled(state: ResultState, outcome: RunOutcome): ResultState {
    return { outcome, lastSuccess: outcome.status === "success" ? outcome : state.lastSuccess, running: false };
}
