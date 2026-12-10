import { describe, expect, it, vi } from "vitest";
import { MetadataCache } from "./metadata-cache";
import { fixtureModels } from "./registry";
import { ModelError, type ModelClient, type ModelMetadata } from "./types";

const [retailSales, financePnl] = fixtureModels;

function metadataNamed(table: string): ModelMetadata {
    return { tables: [{ name: table, isHidden: false, columns: [], measures: [] }], relationships: [], definitionsReadable: true };
}

function clientLoading(loadMetadata: ModelClient["loadMetadata"]) {
    const spy = vi.fn(loadMetadata);
    const client: ModelClient = {
        listModels: () => fixtureModels,
        probe: async () => ({ status: "available" }),
        loadMetadata: spy,
        runQuery: async () => ({ columns: [], rows: [] }),
    };
    return { client, loadMetadata: spy };
}

describe("MetadataCache", () => {
    it("loads a model once, however often it is asked for", async () => {
        const { client, loadMetadata } = clientLoading(async (model) => metadataNamed(model.id));
        const cache = new MetadataCache(client);
        const first = await cache.get(retailSales);
        const second = await cache.get(retailSales);
        expect(second).toBe(first);
        expect(loadMetadata).toHaveBeenCalledTimes(1);
        expect(loadMetadata).toHaveBeenCalledWith(retailSales);
    });

    it("shares one load between concurrent requests", async () => {
        let release!: (metadata: ModelMetadata) => void;
        const { client, loadMetadata } = clientLoading(() => new Promise<ModelMetadata>((resolve) => (release = resolve)));
        const cache = new MetadataCache(client);
        const both = Promise.all([cache.get(retailSales), cache.get(retailSales)]);
        expect(loadMetadata).toHaveBeenCalledTimes(1);
        release(metadataNamed("Sales"));
        const [a, b] = await both;
        expect(a).toBe(b);
        expect(loadMetadata).toHaveBeenCalledTimes(1);
    });

    it("keeps each model's metadata separately", async () => {
        const { client, loadMetadata } = clientLoading(async (model) => metadataNamed(model.id));
        const cache = new MetadataCache(client);
        expect((await cache.get(retailSales)).tables[0].name).toBe("retailSales");
        expect((await cache.get(financePnl)).tables[0].name).toBe("financePnl");
        await cache.get(retailSales);
        expect(loadMetadata).toHaveBeenCalledTimes(2);
    });

    it("reloads on refresh, and later gets see the refreshed metadata", async () => {
        let version = 0;
        const { client, loadMetadata } = clientLoading(async () => metadataNamed(`v${++version}`));
        const cache = new MetadataCache(client);
        expect((await cache.get(retailSales)).tables[0].name).toBe("v1");
        expect((await cache.refresh(retailSales)).tables[0].name).toBe("v2");
        expect((await cache.get(retailSales)).tables[0].name).toBe("v2");
        expect(loadMetadata).toHaveBeenCalledTimes(2);
    });

    it("does not cache a failure", async () => {
        const { client, loadMetadata } = clientLoading(async () => metadataNamed("Sales"));
        loadMetadata.mockRejectedValueOnce(new ModelError({ kind: "service", message: "Unavailable." }));
        const cache = new MetadataCache(client);
        await expect(cache.get(retailSales)).rejects.toMatchObject({ kind: "service", message: "Unavailable." });
        expect((await cache.get(retailSales)).tables[0].name).toBe("Sales");
        expect(loadMetadata).toHaveBeenCalledTimes(2);
    });

    it("drops the earlier metadata when a refresh fails", async () => {
        const { client, loadMetadata } = clientLoading(async () => metadataNamed("Sales"));
        const cache = new MetadataCache(client);
        await cache.get(retailSales);
        loadMetadata.mockRejectedValueOnce(new ModelError({ kind: "service", message: "Unavailable." }));
        await expect(cache.refresh(retailSales)).rejects.toMatchObject({ kind: "service" });
        await cache.get(retailSales);
        expect(loadMetadata).toHaveBeenCalledTimes(3);
    });

    it("keeps a refresh that started while an earlier load was failing", async () => {
        let failFirst!: (error: unknown) => void;
        const { client, loadMetadata } = clientLoading(async () => metadataNamed("fresh"));
        loadMetadata.mockImplementationOnce(() => new Promise<ModelMetadata>((_, reject) => (failFirst = reject)));
        const cache = new MetadataCache(client);
        const first = cache.get(retailSales);
        const refreshed = cache.refresh(retailSales);
        failFirst(new ModelError({ kind: "service", message: "Unavailable." }));
        await expect(first).rejects.toMatchObject({ kind: "service" });
        expect((await refreshed).tables[0].name).toBe("fresh");
        expect((await cache.get(retailSales)).tables[0].name).toBe("fresh");
        expect(loadMetadata).toHaveBeenCalledTimes(2);
    });

    it("turns a client that throws synchronously into a rejected load", async () => {
        const { client } = clientLoading(() => {
            throw new Error("not wired up");
        });
        await expect(new MetadataCache(client).get(retailSales)).rejects.toThrow("not wired up");
    });
});
