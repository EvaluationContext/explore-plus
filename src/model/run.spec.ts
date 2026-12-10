import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtureModels } from "./registry";
import { EMPTY_RESULT_STATE, runSettled, runStarted, startRun } from "./run";
import { ModelError, QUERY_TIMEOUT_MS, type ModelClient, type QueryResult, type RunOutcome } from "./types";

const model = fixtureModels[0];

function resultWithRows(count: number): QueryResult {
    return { columns: [{ name: "[N]", dataType: "int64" }], rows: Array.from({ length: count }, (_, i) => [i]) };
}

/** A client whose single query is settled by the test, and which records the signal it was given. */
function manualClient() {
    let resolve!: (result: QueryResult) => void;
    let reject!: (error: unknown) => void;
    const runQuery = vi.fn<ModelClient["runQuery"]>(
        () =>
            new Promise<QueryResult>((res, rej) => {
                resolve = res;
                reject = rej;
            }),
    );
    const client: ModelClient = {
        listModels: () => fixtureModels,
        probe: async () => ({ status: "available" }),
        loadMetadata: async () => ({ tables: [], relationships: [], definitionsReadable: true }),
        runQuery,
    };
    return { client, runQuery, resolve: (result: QueryResult) => resolve(result), reject: (error: unknown) => reject(error), signal: () => runQuery.mock.calls[0][3]! };
}

function watch(promise: Promise<RunOutcome>): { settled: boolean } {
    const state = { settled: false };
    void promise.then(() => {
        state.settled = true;
    });
    return state;
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("startRun", () => {
    it("passes the model, DAX, row limit and a signal to the client", () => {
        const { client, runQuery, signal } = manualClient();
        startRun(client, model, "EVALUATE x", 500);
        expect(runQuery).toHaveBeenCalledTimes(1);
        expect(runQuery.mock.calls[0].slice(0, 3)).toEqual([model, "EVALUATE x", 500]);
        expect(signal().aborted).toBe(false);
    });

    it("resolves with the result and how long it took", async () => {
        const { client, resolve } = manualClient();
        let clock = 1_000;
        const handle = startRun(client, model, "EVALUATE x", 1000, { now: () => clock });
        clock += 250;
        resolve(resultWithRows(2));
        expect(await handle.promise).toEqual({ status: "success", result: resultWithRows(2), rowLimitReached: false, durationMs: 250 });
        expect(vi.getTimerCount()).toBe(0);
    });

    it.each([
        [3, 3, true],
        [3, 4, false],
    ])("with %i rows and a limit of %i, rowLimitReached is %s", async (rows, limit, reached) => {
        const { client, resolve } = manualClient();
        const handle = startRun(client, model, "EVALUATE x", limit);
        resolve(resultWithRows(rows));
        expect(await handle.promise).toMatchObject({ status: "success", rowLimitReached: reached });
    });

    it("resolves as cancelled at once, aborts the signal and ignores a late result", async () => {
        const { client, resolve, signal } = manualClient();
        let clock = 0;
        const handle = startRun(client, model, "EVALUATE x", 1000, { now: () => clock });
        clock = 40;
        handle.cancel();
        const cancelled: RunOutcome = {
            status: "error",
            failure: { kind: "cancelled", message: "Stopped waiting for the result. The query may still be running on the model." },
            durationMs: 40,
        };
        expect(await handle.promise).toEqual(cancelled);
        expect(signal().aborted).toBe(true);
        expect(vi.getTimerCount()).toBe(0);

        clock = 900;
        resolve(resultWithRows(5));
        await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS);
        expect(await handle.promise).toEqual(cancelled);
    });

    it("ignores a late failure and a second cancel after cancelling", async () => {
        const { client, reject } = manualClient();
        const handle = startRun(client, model, "EVALUATE x", 1000, { now: () => 0 });
        handle.cancel();
        reject(new ModelError({ kind: "dax", message: "too late" }));
        handle.cancel();
        expect(await handle.promise).toMatchObject({ status: "error", failure: { kind: "cancelled" } });
    });

    it("times out after five minutes by default", async () => {
        const { client, signal } = manualClient();
        let clock = 0;
        const handle = startRun(client, model, "EVALUATE x", 1000, { now: () => clock });
        const watched = watch(handle.promise);
        await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS - 1);
        expect(watched.settled).toBe(false);
        clock = QUERY_TIMEOUT_MS;
        await vi.advanceTimersByTimeAsync(1);
        expect(await handle.promise).toEqual({
            status: "error",
            failure: { kind: "timeout", message: "No response after 5 minutes." },
            durationMs: QUERY_TIMEOUT_MS,
        });
        expect(signal().aborted).toBe(true);
    });

    it.each([
        [60_000, "No response after 1 minute."],
        [1_500, "No response after 1.5 seconds."],
    ])("times out at the configured %i ms", async (timeoutMs, message) => {
        const { client, resolve } = manualClient();
        const handle = startRun(client, model, "EVALUATE x", 1000, { timeoutMs });
        const watched = watch(handle.promise);
        await vi.advanceTimersByTimeAsync(timeoutMs - 1);
        expect(watched.settled).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(watched.settled).toBe(true);
        resolve(resultWithRows(1));
        expect(await handle.promise).toMatchObject({ status: "error", failure: { kind: "timeout", message } });
    });

    it("maps a ModelError to its kind and message", async () => {
        const { client, reject } = manualClient();
        let clock = 0;
        const handle = startRun(client, model, "EVALUATE x", 1000, { now: () => clock });
        clock = 12;
        reject(new ModelError({ kind: "tooLarge", message: "The result is too large." }));
        expect(await handle.promise).toEqual({ status: "error", failure: { kind: "tooLarge", message: "The result is too large." }, durationMs: 12 });
        expect(vi.getTimerCount()).toBe(0);
    });

    it.each<[string, unknown, string]>([
        ["an ordinary Error", new TypeError("fetch failed"), "fetch failed"],
        ["a string", "boom", "boom"],
    ])("maps %s thrown by the client to a service failure", async (_name, thrown, message) => {
        const { client, reject } = manualClient();
        const handle = startRun(client, model, "EVALUATE x", 1000);
        reject(thrown);
        expect(await handle.promise).toMatchObject({ status: "error", failure: { kind: "service", message } });
    });

    it("reports a client that throws synchronously instead of rejecting", async () => {
        const { client, runQuery } = manualClient();
        runQuery.mockImplementation(() => {
            throw new Error("not wired up");
        });
        const handle = startRun(client, model, "EVALUATE x", 1000);
        expect(await handle.promise).toMatchObject({ status: "error", failure: { kind: "service", message: "not wired up" } });
    });
});

describe("result state", () => {
    const success = (rows: number): Extract<RunOutcome, { status: "success" }> => ({ status: "success", result: resultWithRows(rows), rowLimitReached: false, durationMs: 10 });
    const failure: RunOutcome = { status: "error", failure: { kind: "dax", message: "Bad DAX." }, durationMs: 5 };

    it("keeps the last successful result while the next run is in flight and after it fails", () => {
        const first = success(2);
        let state = runSettled(runStarted(EMPTY_RESULT_STATE), first);
        expect(runStarted(state)).toEqual({ outcome: first, lastSuccess: first, running: true });
        state = runSettled(runStarted(state), failure);
        expect(state).toEqual({ outcome: failure, lastSuccess: first, running: false });
        state = runSettled(runStarted(state), { status: "error", failure: { kind: "cancelled", message: "Stopped." }, durationMs: 1 });
        expect(state.lastSuccess).toBe(first);
    });

    it("replaces the last successful result when a new query succeeds", () => {
        const second = success(7);
        let state = runSettled(EMPTY_RESULT_STATE, success(2));
        state = runSettled(state, failure);
        state = runSettled(runStarted(state), second);
        expect(state).toEqual({ outcome: second, lastSuccess: second, running: false });
    });
});
