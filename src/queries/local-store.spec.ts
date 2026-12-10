import { describe, expect, it } from "vitest";
import { LocalQueryStore, ownerKey } from "./local-store";
import { MemoryStorage } from "./memory-storage";
import { MAX_RUNS_PER_MODEL, MAX_VERSIONS } from "./types";
import type { QueryContent, QueryRun, SavedQuery } from "./types";

/** The clock starts here and moves on one minute every time the store reads it. */
function at(minute: number): string {
    return new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
}

function setup() {
    const storage = new MemoryStorage();
    let minute = 0;
    let lastId = 0;
    const store = new LocalQueryStore(storage, {
        now: () => new Date(Date.UTC(2026, 0, 1, 0, minute++)),
        newId: () => `id-${++lastId}`,
    });
    return { storage, store };
}

function content(dax: string): QueryContent {
    return { dax, builder: null, attached: false, rowLimit: 1000, visual: null };
}

function run(modelId: string, minute: number): Omit<QueryRun, "id"> {
    return {
        modelId,
        queryName: `Query ${minute}`,
        dax: `EVALUATE ROW("n", ${minute})`,
        ranAt: at(minute),
        outcome: { status: "success", rowCount: 1, durationMs: 12 },
    };
}

/** Saves "v1" as a new query, then saves "v2".."v<last>" over it. */
async function saveThrough(store: LocalQueryStore, last: number): Promise<SavedQuery> {
    let query = await store.saveNew({ modelId: "retailSales", name: "Sales by year", description: "", content: content("v1") });
    for (let n = 2; n <= last; n++) query = await store.saveOver(query.id, content(`v${n}`));
    return query;
}

async function versionDax(store: LocalQueryStore, queryId: string): Promise<string[]> {
    return (await store.listVersions(queryId)).map((version) => version.content.dax);
}

describe("LocalQueryStore", () => {
    describe("saving and listing", () => {
        it("saves a new query with the name trimmed and the time it was saved", async () => {
            const { store } = setup();
            const saved = await store.saveNew({ modelId: "retailSales", name: "  Sales by year ", description: "Yearly totals", content: content("v1") });
            expect(saved).toEqual({ id: "id-1", modelId: "retailSales", name: "Sales by year", description: "Yearly totals", content: content("v1"), savedAt: at(0) });
        });

        it("rejects a blank name and saves nothing", async () => {
            const { store } = setup();
            await expect(store.saveNew({ modelId: "retailSales", name: "   ", description: "", content: content("v1") })).rejects.toThrow("A name is required.");
            expect(await store.listQueries("retailSales")).toEqual([]);
        });

        it("lists one model's queries by name, ignoring case", async () => {
            const { store } = setup();
            for (const [modelId, name] of [["retailSales", "margin"], ["financePnl", "Budget"], ["retailSales", "Units"], ["retailSales", "Discounts"]]) {
                await store.saveNew({ modelId, name, description: "", content: content(name) });
            }
            expect((await store.listQueries("retailSales")).map((q) => q.name)).toEqual(["Discounts", "margin", "Units"]);
            expect((await store.listQueries("financePnl")).map((q) => q.name)).toEqual(["Budget"]);
            expect(await store.listQueries("inventory")).toEqual([]);
        });
    });

    describe("save over", () => {
        it("keeps the content it replaced as a version, with the time that content was saved", async () => {
            const { store } = setup();
            const saved = await store.saveNew({ modelId: "retailSales", name: "Sales by year", description: "", content: content("v1") });
            const updated = await store.saveOver(saved.id, content("v2"));

            expect(updated).toEqual({ ...saved, content: content("v2"), savedAt: at(1) });
            expect(await store.getQuery(saved.id)).toEqual(updated);
            expect(await store.listVersions(saved.id)).toEqual([{ id: "id-2", queryId: saved.id, content: content("v1"), savedAt: at(0) }]);
        });

        it("keeps the five most recent versions and drops the oldest", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 7);
            expect(query.content.dax).toBe("v7");
            expect(await versionDax(store, query.id)).toEqual(["v6", "v5", "v4", "v3", "v2"]);
        });

        it("does not prune another query's versions", async () => {
            const { store } = setup();
            const other = await store.saveNew({ modelId: "retailSales", name: "Other", description: "", content: content("other 1") });
            await store.saveOver(other.id, content("other 2"));
            const query = await saveThrough(store, 7);
            expect(await versionDax(store, other.id)).toEqual(["other 1"]);
            expect(await store.listVersions(query.id)).toHaveLength(MAX_VERSIONS);
        });

        it("leaves an extra version, not a lost one, when the save stops after the version is written", async () => {
            const { storage, store } = setup();
            const query = await saveThrough(store, 6);
            expect(await versionDax(store, query.id)).toEqual(["v5", "v4", "v3", "v2", "v1"]);

            storage.failOnWrite(2);
            await expect(store.saveOver(query.id, content("v7"))).rejects.toThrow();

            // The query was never touched, and every earlier state is still there plus one row too many.
            expect(await store.getQuery(query.id)).toEqual(query);
            expect(await versionDax(store, query.id)).toEqual(["v6", "v5", "v4", "v3", "v2", "v1"]);

            // Trying again repeats the version insert, so "v6" is held twice until it ages out.
            const retried = await store.saveOver(query.id, content("v7"));
            expect(retried.content.dax).toBe("v7");
            expect(await versionDax(store, query.id)).toEqual(["v6", "v6", "v5", "v4", "v3"]);
        });

        it("leaves an extra version when the save stops before pruning, and the next save removes it", async () => {
            const { storage, store } = setup();
            const query = await saveThrough(store, 6);

            storage.failOnWrite(3);
            await expect(store.saveOver(query.id, content("v7"))).rejects.toThrow();
            expect((await store.getQuery(query.id))?.content.dax).toBe("v7");
            expect(await versionDax(store, query.id)).toEqual(["v6", "v5", "v4", "v3", "v2", "v1"]);

            await store.saveOver(query.id, content("v8"));
            expect(await versionDax(store, query.id)).toEqual(["v7", "v6", "v5", "v4", "v3"]);
        });
    });

    describe("restore", () => {
        it("makes the version current and keeps the content it replaced as a version", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 3);
            const [, oldest] = await store.listVersions(query.id);
            expect(oldest.content.dax).toBe("v1");

            const restored = await store.restoreVersion(query.id, oldest.id);

            expect(restored).toEqual({ ...query, content: content("v1"), savedAt: at(3) });
            expect(await store.getQuery(query.id)).toEqual(restored);
            const versions = await store.listVersions(query.id);
            expect(versions.map((v) => v.content.dax)).toEqual(["v3", "v2", "v1"]);
            expect(versions[0].savedAt).toBe(query.savedAt);
            expect(versions[2].id).toBe(oldest.id);
        });

        it("still leaves five versions when five already exist", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 6);
            const versions = await store.listVersions(query.id);

            const restored = await store.restoreVersion(query.id, versions[2].id);

            expect(restored.content.dax).toBe("v3");
            expect(await versionDax(store, query.id)).toEqual(["v6", "v5", "v4", "v3", "v2"]);
        });

        it("keeps the current content when the restore stops after the version is written", async () => {
            const { storage, store } = setup();
            const query = await saveThrough(store, 3);
            const [, oldest] = await store.listVersions(query.id);

            storage.failOnWrite(2);
            await expect(store.restoreVersion(query.id, oldest.id)).rejects.toThrow();

            expect(await store.getQuery(query.id)).toEqual(query);
            expect(await versionDax(store, query.id)).toEqual(["v3", "v2", "v1"]);
        });

        it("rejects a version that belongs to another query or does not exist", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 2);
            const other = await store.saveNew({ modelId: "retailSales", name: "Other", description: "", content: content("other") });
            const [version] = await store.listVersions(query.id);

            await expect(store.restoreVersion(other.id, version.id)).rejects.toThrow(/No version/);
            await expect(store.restoreVersion(query.id, "missing")).rejects.toThrow(/No version/);
            expect(await store.getQuery(other.id)).toEqual(other);
            expect(await store.listVersions(other.id)).toEqual([]);
        });
    });

    describe("rename and description", () => {
        it("renames without adding a version or changing the save time", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 2);

            const renamed = await store.rename(query.id, "  Sales by quarter ");

            expect(renamed).toEqual({ ...query, name: "Sales by quarter" });
            expect(await store.getQuery(query.id)).toEqual(renamed);
            expect(await versionDax(store, query.id)).toEqual(["v1"]);
        });

        it("rejects a blank new name and keeps the old one", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 1);
            await expect(store.rename(query.id, " ")).rejects.toThrow("A name is required.");
            expect(await store.getQuery(query.id)).toEqual(query);
        });

        it("changes the description without adding a version or changing the save time", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 2);

            const described = await store.setDescription(query.id, "Totals per calendar year");

            expect(described).toEqual({ ...query, description: "Totals per calendar year" });
            expect(await store.getQuery(query.id)).toEqual(described);
            expect(await versionDax(store, query.id)).toEqual(["v1"]);
        });
    });

    describe("duplicate and delete", () => {
        it("duplicates the content, model and description as a new query with no versions", async () => {
            const { store } = setup();
            const query = await store.setDescription((await saveThrough(store, 3)).id, "Yearly totals");

            const copy = await store.duplicate(query.id, " Sales by year (copy) ");

            expect(copy).toEqual({ ...query, id: copy.id, name: "Sales by year (copy)", savedAt: at(3) });
            expect(copy.id).not.toBe(query.id);
            expect(await store.listVersions(copy.id)).toEqual([]);
            expect(await versionDax(store, query.id)).toEqual(["v2", "v1"]);
            expect((await store.listQueries("retailSales")).map((q) => q.name)).toEqual(["Sales by year", "Sales by year (copy)"]);
        });

        it("deletes the query and its versions, leaving other queries alone", async () => {
            const { store } = setup();
            const query = await saveThrough(store, 3);
            const other = await store.saveNew({ modelId: "retailSales", name: "Other", description: "", content: content("other 1") });
            await store.saveOver(other.id, content("other 2"));

            await store.deleteQuery(query.id);

            expect(await store.getQuery(query.id)).toBeNull();
            expect(await store.listVersions(query.id)).toEqual([]);
            expect((await store.listQueries("retailSales")).map((q) => q.id)).toEqual([other.id]);
            expect(await versionDax(store, other.id)).toEqual(["other 1"]);
        });

        it("leaves the query in place when the delete stops after the versions are removed", async () => {
            const { storage, store } = setup();
            const query = await saveThrough(store, 3);

            storage.failOnWrite(2);
            await expect(store.deleteQuery(query.id)).rejects.toThrow();

            expect(await store.getQuery(query.id)).toEqual(query);
            expect(await store.listVersions(query.id)).toEqual([]);

            await store.deleteQuery(query.id);
            expect(await store.getQuery(query.id)).toBeNull();
        });
    });

    describe("runs", () => {
        it("lists a model's runs most recent first, up to the limit", async () => {
            const { store } = setup();
            const failed: Omit<QueryRun, "id"> = { ...run("retailSales", 2), outcome: { status: "error", kind: "dax", message: "Syntax error" } };
            await store.recordRun(run("retailSales", 1));
            const recorded = await store.recordRun(failed);
            await store.recordRun(run("financePnl", 3));
            await store.recordRun(run("retailSales", 4));

            expect(recorded).toEqual({ ...failed, id: "id-2" });
            expect((await store.listRuns("retailSales", 10)).map((r) => r.queryName)).toEqual(["Query 4", "Query 2", "Query 1"]);
            expect((await store.listRuns("retailSales", 10))[1]).toEqual(recorded);
            expect((await store.listRuns("retailSales", 2)).map((r) => r.queryName)).toEqual(["Query 4", "Query 2"]);
            expect(await store.listRuns("retailSales", 0)).toEqual([]);
        });

        it("keeps the fifty most recent runs per model and leaves other models' runs alone", async () => {
            const { store } = setup();
            await store.recordRun(run("financePnl", 0));
            for (let minute = 1; minute <= MAX_RUNS_PER_MODEL + 5; minute++) await store.recordRun(run("retailSales", minute));
            await store.recordRun(run("financePnl", 100));

            const kept = await store.listRuns("retailSales", 1000);
            expect(kept).toHaveLength(MAX_RUNS_PER_MODEL);
            expect(kept[0].queryName).toBe("Query 55");
            expect(kept[kept.length - 1].queryName).toBe("Query 6");
            expect((await store.listRuns("financePnl", 1000)).map((r) => r.queryName)).toEqual(["Query 100", "Query 0"]);
        });
    });

    describe("settings", () => {
        it("round-trips values by key", async () => {
            const { store } = setup();
            await store.setSetting("formatConsent", true);
            await store.setSetting("lastModel", { id: "retailSales", pinned: ["financePnl"] });

            expect(await store.getSetting<boolean>("formatConsent")).toBe(true);
            expect(await store.getSetting("lastModel")).toEqual({ id: "retailSales", pinned: ["financePnl"] });
            expect(await store.getSetting("missing")).toBeNull();
            expect(await store.getSetting("toString")).toBeNull();
        });
    });

    describe("storage", () => {
        it("keeps each table under its own key, readable by a second store", async () => {
            const { storage, store } = setup();
            const query = await saveThrough(store, 2);
            await store.recordRun(run("retailSales", 5));
            await store.setSetting("formatConsent", true);

            expect(JSON.parse(storage.getItem("explore+/queries") ?? "")).toHaveLength(1);
            expect(JSON.parse(storage.getItem("explore+/versions") ?? "")).toHaveLength(1);
            expect(JSON.parse(storage.getItem("explore+/runs") ?? "")).toHaveLength(1);
            expect(JSON.parse(storage.getItem("explore+/settings") ?? "")).toEqual({ formatConsent: true });

            const reopened = new LocalQueryStore(storage);
            expect(await reopened.getQuery(query.id)).toEqual(query);
            expect(await versionDax(reopened, query.id)).toEqual(["v1"]);
        });

        it("treats unreadable JSON as an empty table and carries on", async () => {
            const { storage, store } = setup();
            storage.setItem("explore+/queries", "[{\"id\":");
            storage.setItem("explore+/versions", "{\"not\":\"a list\"}");
            storage.setItem("explore+/runs", "null");
            storage.setItem("explore+/settings", "[1,2]");

            expect(await store.listQueries("retailSales")).toEqual([]);
            expect(await store.listVersions("id-1")).toEqual([]);
            expect(await store.listRuns("retailSales", 10)).toEqual([]);
            expect(await store.getSetting("formatConsent")).toBeNull();

            const query = await saveThrough(store, 2);
            await store.recordRun(run("retailSales", 5));
            await store.setSetting("formatConsent", true);
            expect(await store.listQueries("retailSales")).toEqual([query]);
            expect(await versionDax(store, query.id)).toEqual(["v1"]);
            expect(await store.listRuns("retailSales", 10)).toHaveLength(1);
            expect(await store.getSetting("formatConsent")).toBe(true);
        });

        it("rejects an unknown query id", async () => {
            const { store } = setup();
            await saveThrough(store, 2);
            const attempts = [
                () => store.saveOver("missing", content("x")),
                () => store.rename("missing", "New name"),
                () => store.setDescription("missing", "Text"),
                () => store.duplicate("missing", "Copy"),
                () => store.deleteQuery("missing"),
                () => store.restoreVersion("missing", "id-2"),
            ];
            for (const attempt of attempts) await expect(attempt()).rejects.toThrow("No saved query with id \"missing\".");
            expect(await store.listQueries("retailSales")).toHaveLength(1);
        });
    });
});

describe("LocalQueryStore with an owner", () => {
    const saved = (store: LocalQueryStore) => store.listQueries("retailSales").then((queries) => queries.map((query) => query.name));
    const save = (store: LocalQueryStore, name: string) => store.saveNew({ modelId: "retailSales", name, description: "", content: content(name) });

    it("keeps two viewers in one browser profile apart, settings included", async () => {
        const storage = new MemoryStorage();
        const first = new LocalQueryStore(storage, { owner: ownerKey("viewer one") });
        const second = new LocalQueryStore(storage, { owner: ownerKey("viewer two") });
        await save(first, "Mine");
        await first.setSetting("formatConsent", true);

        expect(await saved(second)).toEqual([]);
        expect(await second.getSetting("formatConsent")).toBeNull();
        // The same viewer, coming back, finds what they left.
        expect(await saved(new LocalQueryStore(storage, { owner: ownerKey("viewer one") }))).toEqual(["Mine"]);
    });

    it("gives what was saved before viewers were kept apart to the first viewer, and to nobody after", async () => {
        const storage = new MemoryStorage();
        await save(new LocalQueryStore(storage), "From before");

        expect(await saved(new LocalQueryStore(storage, { owner: ownerKey("viewer one") }))).toEqual(["From before"]);
        expect(await saved(new LocalQueryStore(storage, { owner: ownerKey("viewer two") }))).toEqual([]);
        expect(await saved(new LocalQueryStore(storage))).toEqual([]);
    });
});

describe("MemoryStorage", () => {
    it("fails the nth write once, storing nothing for it", () => {
        const storage = new MemoryStorage();
        storage.failOnWrite(2);
        storage.setItem("a", "1");
        expect(() => storage.setItem("b", "2")).toThrow();
        storage.setItem("c", "3");
        expect([storage.getItem("a"), storage.getItem("b"), storage.getItem("c")]).toEqual(["1", null, "3"]);
    });
});
