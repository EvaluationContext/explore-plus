/** A failure `runQuery` can be told to simulate. Timeouts and cancels come from the run controller, so they are not listed. */
export type SimulatedFailure = "dax" | "service" | "tooLarge" | "network";

/**
 * Switches that make fixture mode misbehave on demand. The object is mutable on purpose:
 * the client reads it on every call, so a test can flip a switch between two calls.
 */
export interface FixtureControls {
    latencyMs: number;
    /** The next `runQuery` fails this way, then the switch resets to null. */
    failNext: SimulatedFailure | null;
    /** Every `runQuery` fails this way. */
    failAlways: SimulatedFailure | null;
    /** `runQuery` never settles, for exercising cancel and timeout. */
    hang: boolean;
    /** Metadata comes back with no measure expressions. */
    definitionsUnreadable: boolean;
    /** `loadMetadata` fails. */
    metadataUnavailable: boolean;
    /** `probe` fails with a non-permission error for every model. */
    probeError: boolean;
    /** `listModels` returns none, as in a deployment that registered no model. */
    noModels: boolean;
}

export function defaultControls(): FixtureControls {
    return {
        latencyMs: 300,
        failNext: null,
        failAlways: null,
        hang: false,
        definitionsUnreadable: false,
        metadataUnavailable: false,
        probeError: false,
        noModels: false,
    };
}

const FAILURES: readonly SimulatedFailure[] = ["dax", "service", "tooLarge", "network"];

function failureKind(value: string | null): SimulatedFailure | undefined {
    return FAILURES.find((kind) => kind === value);
}

/**
 * Reads the `fixture.*` parameters of a URL query string. Only switches that are present with a
 * recognised value are returned, so the result can be spread over `defaultControls()`.
 */
export function controlsFromSearch(search: string): Partial<FixtureControls> {
    const params = new URLSearchParams(search);
    const controls: Partial<FixtureControls> = {};

    const latency = params.get("fixture.latency");
    if (latency !== null && /^\d+$/.test(latency)) controls.latencyMs = Number(latency);

    const failAlways = failureKind(params.get("fixture.fail"));
    if (failAlways) controls.failAlways = failAlways;

    const failNext = failureKind(params.get("fixture.failNext"));
    if (failNext) controls.failNext = failNext;

    if (params.get("fixture.hang") === "1") controls.hang = true;
    if (params.get("fixture.definitions") === "hidden") controls.definitionsUnreadable = true;
    if (params.get("fixture.metadata") === "unavailable") controls.metadataUnavailable = true;
    if (params.get("fixture.probe") === "error") controls.probeError = true;
    if (params.get("fixture.models") === "none") controls.noModels = true;

    return controls;
}
