import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuilderState } from "@/builder/types";
import { fixtureModels } from "../registry";
import type { RegisteredModel } from "../types";
import { FixtureModelClient, type FixtureModelClientOptions } from "./client";
import { defaultControls, type FixtureControls } from "./controls";
import { fixtures } from "./index";

function model(id: string): RegisteredModel {
    return fixtureModels.find((m) => m.id === id)!;
}

function clientWith(controls: Partial<FixtureControls> = {}, options: Omit<FixtureModelClientOptions, "controls"> = {}): FixtureModelClient {
    return new FixtureModelClient({ ...options, controls: { ...defaultControls(), latencyMs: 0, ...controls } });
}

const retailSales = model("retailSales");
const supplierScorecard = model("supplierScorecard");
const recordedDax = fixtures.retailSales.recordings[0].dax;

const yearByCategory: BuilderState = {
    items: [
        { kind: "column", table: "Date", name: "Year" },
        { kind: "column", table: "Product", name: "Category" },
        { kind: "measure", name: "Order Count" },
    ],
    filters: [],
    measures: [],
    sort: [],
};

afterEach(() => {
    vi.useRealTimers();
});

describe("FixtureModelClient", () => {
    describe("probe", () => {
        it("reports a model the viewer can query as available, and one without Build permission as unavailable, with the reason", async () => {
            expect(await clientWith().probe(retailSales)).toEqual({ status: "available" });
            expect(await clientWith().probe(supplierScorecard)).toEqual({
                status: "unavailable",
                reason: "permission",
                message: "You need Build permission on this model.",
                detail: "The service refused the viewer. (Simulated by fixture mode.)",
            });
        });

        it("reports every model as unavailable with an error when probeError is on", async () => {
            const client = clientWith({ probeError: true });
            for (const m of fixtureModels) {
                expect(await client.probe(m)).toMatchObject({ status: "unavailable", reason: "error", message: expect.stringMatching(/\S/) });
            }
        });
    });

    describe("loadMetadata", () => {
        it("reports Retail Sales with its hidden table, its hidden columns and the relationship to the hidden table", async () => {
            const metadata = await clientWith().loadMetadata(retailSales);
            expect(metadata.tables.filter((t) => t.isHidden).map((t) => t.name)).toEqual(["Currency"]);
            const sales = metadata.tables.find((t) => t.name === "Sales")!;
            expect(sales.columns.filter((c) => c.isHidden).map((c) => c.name)).toEqual(["CurrencyKey", "UnitPrice"]);
            // The hidden key is one end of the relationship to the hidden table.
            expect(metadata.relationships).toContainEqual(expect.objectContaining({ fromTable: "Sales", fromColumn: "CurrencyKey", toTable: "Currency" }));
        });

        it("strips measure expressions and clears the flag when definitions are unreadable", async () => {
            const metadata = await clientWith({ definitionsUnreadable: true }).loadMetadata(retailSales);
            const measures = metadata.tables.flatMap((t) => t.measures);
            expect(measures).toHaveLength(7);
            expect(measures.some((m) => "expression" in m)).toBe(false);
            expect(measures.every((m) => m.formatString)).toBe(true);
            expect(metadata.definitionsReadable).toBe(false);
            // The fixture itself must be left alone, or the switch could not be turned off again.
            expect(fixtures.retailSales.tables.flatMap((t) => t.measures).every((m) => m.expression)).toBe(true);
        });

        it("throws a service error when metadata is unavailable", async () => {
            await expect(clientWith({ metadataUnavailable: true }).loadMetadata(retailSales)).rejects.toMatchObject({ name: "ModelError", kind: "service" });
        });
    });

    describe("runQuery", () => {
        it("returns the recorded Retail Sales result, whatever the query's whitespace", async () => {
            const result = await clientWith().runQuery(retailSales, recordedDax, 1000);
            expect(result.columns.map((c) => c.name)).toEqual(["Date[Year]", "Product[Category]", "[Total Sales]", "[Margin %]"]);
            expect(result.rows).toHaveLength(10);
            expect(result.rows[0]).toEqual([2026, "Electronics", 4812300, 0.312]);

            const reflowed = `\n  ${recordedDax.replace(/\s+/g, "\n\t")}  \n`;
            expect(await clientWith().runQuery(retailSales, reflowed, 1000)).toEqual(result);
        });

        it("uses the injected normalizer to match recordings", async () => {
            const client = clientWith({}, { normalize: (dax) => dax.replace(/--.*$/gm, "").replace(/\s+/g, "") });
            const result = await client.runQuery(retailSales, `-- margin by category\n${recordedDax.replace(/ \(/g, "(")}`, 1000);
            expect(result.rows).toHaveLength(10);
        });

        it("truncates the result to the row limit", async () => {
            const result = await clientWith().runQuery(retailSales, recordedDax, 3);
            expect(result.rows).toHaveLength(3);
            expect(result.rows[2]).toEqual([2026, "Clothing", 2296410, 0.425]);
            expect(fixtures.retailSales.recordings[0].result.rows).toHaveLength(10);
        });

        it("rejects hand-written DAX with a dax error when nothing recognises it", async () => {
            await expect(clientWith().runQuery(retailSales, "EVALUATE 'Product'", 1000)).rejects.toMatchObject({
                name: "ModelError",
                kind: "dax",
                message: "Fixture mode cannot evaluate hand-written DAX. Use the builder, or run this against a real model.",
            });
        });

        it("synthesises rows when the injected parser recognises the DAX, and applies the row limit", async () => {
            const parseBuilder = vi.fn(() => yearByCategory);
            const client = clientWith({}, { parseBuilder });
            const result = await client.runQuery(retailSales, "EVALUATE SUMMARIZECOLUMNS ( ... )", 1000);
            expect(result.columns.map((c) => c.name)).toEqual(["Date[Year]", "Product[Category]", "[Order Count]"]);
            expect(result.rows).toHaveLength(15);
            expect(parseBuilder).toHaveBeenCalledWith("EVALUATE SUMMARIZECOLUMNS ( ... )", await client.loadMetadata(retailSales));
            expect((await client.runQuery(retailSales, "EVALUATE SUMMARIZECOLUMNS ( ... )", 4)).rows).toEqual(result.rows.slice(0, 4));
        });

        it("prefers a recording over the parser", async () => {
            const parseBuilder = vi.fn(() => yearByCategory);
            const result = await clientWith({}, { parseBuilder }).runQuery(retailSales, recordedDax, 1000);
            expect(result.rows).toHaveLength(10);
            expect(parseBuilder).not.toHaveBeenCalled();
        });

        it("fails once when failNext is set, then recovers", async () => {
            const client = clientWith({ failNext: "tooLarge" });
            await expect(client.runQuery(retailSales, recordedDax, 1000)).rejects.toMatchObject({ name: "ModelError", kind: "tooLarge", message: expect.stringMatching(/\S/) });
            expect(client.controls.failNext).toBeNull();
            expect((await client.runQuery(retailSales, recordedDax, 1000)).rows).toHaveLength(10);
        });

        it("fails every time when failAlways is set", async () => {
            const client = clientWith({ failAlways: "dax" });
            await expect(client.runQuery(retailSales, recordedDax, 1000)).rejects.toMatchObject({ name: "ModelError", kind: "dax" });
            await expect(client.runQuery(retailSales, recordedDax, 1000)).rejects.toMatchObject({ name: "ModelError", kind: "dax" });
            client.controls.failAlways = null;
            expect((await client.runQuery(retailSales, recordedDax, 1000)).rows).toHaveLength(10);
        });

        it("uses failNext before failAlways", async () => {
            const client = clientWith({ failNext: "network", failAlways: "service" });
            await expect(client.runQuery(retailSales, recordedDax, 1000)).rejects.toMatchObject({ kind: "network" });
            await expect(client.runQuery(retailSales, recordedDax, 1000)).rejects.toMatchObject({ kind: "service" });
        });

        it("refuses a query, and the metadata, of a model without Build permission", async () => {
            const refused = { name: "ModelError", kind: "service", message: "You need Build permission on this model." };
            await expect(clientWith().runQuery(supplierScorecard, recordedDax, 1000)).rejects.toMatchObject(refused);
            await expect(clientWith().loadMetadata(supplierScorecard)).rejects.toMatchObject(refused);
        });

        it("waits the latency before answering", async () => {
            vi.useFakeTimers();
            let settled = false;
            void clientWith({ latencyMs: 300 })
                .runQuery(retailSales, recordedDax, 1000)
                .then(() => {
                    settled = true;
                });
            await vi.advanceTimersByTimeAsync(299);
            expect(settled).toBe(false);
            await vi.advanceTimersByTimeAsync(1);
            expect(settled).toBe(true);
        });

        it("rejects with cancelled when aborted during the latency, or before the run starts", async () => {
            vi.useFakeTimers();
            const abort = new AbortController();
            const run = clientWith({ latencyMs: 300 }).runQuery(retailSales, recordedDax, 1000, abort.signal);
            const rejection = expect(run).rejects.toMatchObject({ name: "ModelError", kind: "cancelled" });
            await vi.advanceTimersByTimeAsync(100);
            abort.abort();
            await rejection;
            expect(vi.getTimerCount()).toBe(0);
            await expect(clientWith().runQuery(retailSales, recordedDax, 1000, abort.signal)).rejects.toMatchObject({ kind: "cancelled" });
        });

        it("does not consume failNext when the run is aborted before it would have failed", async () => {
            vi.useFakeTimers();
            const client = clientWith({ latencyMs: 300, failNext: "dax" });
            const abort = new AbortController();
            const rejection = expect(client.runQuery(retailSales, recordedDax, 1000, abort.signal)).rejects.toMatchObject({ kind: "cancelled" });
            abort.abort();
            await rejection;
            expect(client.controls.failNext).toBe("dax");
        });

        it("never settles while hang is on, until the caller stops waiting", async () => {
            vi.useFakeTimers();
            const abort = new AbortController();
            let settled = false;
            const run = clientWith({ latencyMs: 300, hang: true }).runQuery(retailSales, recordedDax, 1000, abort.signal);
            const rejection = expect(run).rejects.toMatchObject({ name: "ModelError", kind: "cancelled" });
            void run.then(
                () => {
                    settled = true;
                },
                () => {
                    settled = true;
                },
            );
            await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
            expect(settled).toBe(false);
            abort.abort();
            await rejection;
        });
    });
});
