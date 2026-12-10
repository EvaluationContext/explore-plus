import { describe, expect, it } from "vitest";
import { createAppStore, selectActiveTab } from "@/app/store";
import { createTab, isDirty } from "@/app/tab";
import type { ModelClient, RegisteredModel } from "@/model/types";
import { LocalQueryStore } from "./local-store";
import { MemoryStorage } from "./memory-storage";
import { NAME_REQUIRED, restoreChecked, saveAction, saveNewActive, saveOverActive, suggestedName } from "./save-flow";
import type { QueryContent } from "./types";
import { earlierVersions } from "./version-list";

function content(dax: string): QueryContent {
    return { dax, builder: null, attached: false, rowLimit: 1000, visual: null };
}

describe("saveAction", () => {
    it("does nothing without a tab, for an empty query, and for a saved query with no changes", () => {
        expect(saveAction(null)).toBe("none");
        expect(saveAction(createTab("Query 1"))).toBe("none");
        expect(saveAction(createTab("Saved", { savedQueryId: "q", content: content("EVALUATE Sales"), savedContent: content("EVALUATE Sales") }))).toBe("none");
    });

    it("asks for a name when a query that was never saved has some DAX", () => {
        expect(saveAction(createTab("Query 1", { content: content("EVALUATE Sales") }))).toBe("ask-name");
    });

    it("saves over a saved query once any part of it changed", () => {
        const saved = content("EVALUATE Sales");
        expect(saveAction(createTab("Saved", { savedQueryId: "q", content: content("EVALUATE Product"), savedContent: saved }))).toBe("save-over");
        expect(saveAction(createTab("Saved", { savedQueryId: "q", content: { ...saved, rowLimit: 5 }, savedContent: saved }))).toBe("save-over");
    });

    it("never saves a read-only preview", () => {
        expect(saveAction(createTab("Preview", { savedQueryId: "q", readOnly: true, content: content("EVALUATE Sales"), savedContent: content("EVALUATE Product") }))).toBe("none");
    });
});

describe("names", () => {
    it("offers the tab's name unless it is a placeholder", () => {
        expect(suggestedName("Query 1")).toBe("");
        expect(suggestedName("Query 12")).toBe("");
        expect(suggestedName("Margin by category")).toBe("Margin by category");
        expect(suggestedName("Query 1 copy")).toBe("Query 1 copy");
    });
});

const MODEL: RegisteredModel = { id: "m", name: "Model", workspaceName: "Workspace", workspaceId: "w", modelId: "x" };

/** An app store over a storage that can be made to fail, with one model and a query that is saved and then edited. */
async function setup() {
    const storage = new MemoryStorage();
    let minute = 0;
    const queries = new LocalQueryStore(storage, { now: () => new Date(Date.UTC(2026, 0, 1, 0, minute++)) });
    const models: ModelClient = {
        listModels: () => [MODEL],
        probe: async () => ({ status: "available" }),
        loadMetadata: async () => ({ tables: [], relationships: [], definitionsReadable: true }),
        runQuery: async () => {
            throw new Error("Not used by these tests.");
        },
    };
    const app = createAppStore({ models, store: queries });
    await app.getState().init();
    const tab = () => selectActiveTab(app.getState())!;
    const edit = (dax: string) => app.getState().setDax(dax);
    return { storage, queries, app, tab, edit };
}

async function setupSaved() {
    const context = await setup();
    context.edit("v1");
    expect(await saveNewActive(context.app, { name: "Sales", description: "" })).toEqual({ status: "saved" });
    return { ...context, queryId: context.tab().savedQueryId! };
}

describe("saveNewActive", () => {
    it("saves the active tab as a new query and names the tab after it", async () => {
        const { app, tab } = await setupSaved();
        expect(tab().name).toBe("Sales");
        expect(isDirty(tab())).toBe(false);
        expect(app.getState().savedQueries.map((query) => query.name)).toEqual(["Sales"]);
    });

    it("saves nothing without a name and leaves the tab unsaved", async () => {
        const { app, queries, tab, edit } = await setup();
        edit("v1");
        expect(await saveNewActive(app, { name: "  ", description: "" })).toEqual({ status: "failed", message: NAME_REQUIRED });
        expect(await queries.listQueries(MODEL.id)).toEqual([]);
        expect(tab().savedQueryId).toBeNull();
        expect(isDirty(tab())).toBe(true);
    });

    it("saves nothing when the write fails", async () => {
        const { app, queries, storage, tab, edit } = await setup();
        edit("v1");
        storage.failOnWrite(1);
        expect(await saveNewActive(app, { name: "Sales", description: "" })).toEqual({ status: "failed", message: "Simulated storage failure." });
        expect(await queries.listQueries(MODEL.id)).toEqual([]);
        expect(isDirty(tab())).toBe(true);
    });
});

describe("saveOverActive", () => {
    it("saves over and keeps what it replaced as a version", async () => {
        const { app, queries, tab, edit, queryId } = await setupSaved();
        edit("v2");
        expect(await saveOverActive(app, queries)).toEqual({ status: "saved" });
        expect(isDirty(tab())).toBe(false);
        expect((await queries.listVersions(queryId)).map((v) => v.content.dax)).toEqual(["v1"]);
    });

    it("reports a save that did not happen and leaves the tab unsaved", async () => {
        const { app, queries, storage, tab, edit, queryId } = await setupSaved();
        edit("v2");
        // The second write is the one that replaces the query.
        storage.failOnWrite(2);
        expect(await saveOverActive(app, queries)).toEqual({ status: "failed", message: "Simulated storage failure." });
        expect(isDirty(tab())).toBe(true);
        expect((await queries.getQuery(queryId))!.content.dax).toBe("v1");

        // Saving again works, and the state the failed attempt copied into the history is listed once.
        expect(await saveOverActive(app, queries)).toEqual({ status: "saved" });
        const current = (await queries.getQuery(queryId))!;
        expect(earlierVersions(current, await queries.listVersions(queryId)).map((v) => v.content.dax)).toEqual(["v1"]);
    });

    it("treats a save whose pruning failed as saved: the tab is clean and the list is up to date", async () => {
        const { app, queries, storage, tab, edit, queryId } = await setupSaved();
        for (const dax of ["v2", "v3", "v4", "v5", "v6"]) {
            edit(dax);
            expect(await saveOverActive(app, queries)).toEqual({ status: "saved" });
        }
        edit("v7");
        // With five versions already kept, the third write is the prune.
        storage.failOnWrite(3);
        expect(await saveOverActive(app, queries)).toEqual({ status: "saved-with-error", message: "Simulated storage failure." });

        expect((await queries.getQuery(queryId))!.content.dax).toBe("v7");
        expect(isDirty(tab())).toBe(false);
        expect(app.getState().savedQueries[0].content.dax).toBe("v7");
        // Six are stored until the next save prunes; five are shown.
        const stored = await queries.listVersions(queryId);
        expect(stored).toHaveLength(6);
        expect(earlierVersions(app.getState().savedQueries[0], stored).map((v) => v.content.dax)).toEqual(["v6", "v5", "v4", "v3", "v2"]);
    });

    it("keeps edits made after the save started marked as unsaved", async () => {
        const { app, queries, storage, tab, edit } = await setupSaved();
        for (const dax of ["v2", "v3", "v4", "v5", "v6"]) {
            edit(dax);
            await saveOverActive(app, queries);
        }
        edit("v7");
        storage.failOnWrite(3);
        const saving = saveOverActive(app, queries);
        edit("v8");
        expect((await saving).status).toBe("saved-with-error");
        expect(tab().savedContent!.dax).toBe("v7");
        expect(isDirty(tab())).toBe(true);
    });
});

describe("restoreChecked", () => {
    it("makes the version current in the store and in the query's open tab", async () => {
        const { app, queries, tab, edit, queryId } = await setupSaved();
        edit("v2");
        await saveOverActive(app, queries);
        const [v1] = await queries.listVersions(queryId);

        expect(await restoreChecked(app, queries, v1)).toEqual({ status: "saved" });
        expect(tab().content.dax).toBe("v1");
        expect((await queries.listVersions(queryId)).map((v) => v.content.dax)).toEqual(["v2", "v1"]);
    });

    it("reports a restore that did not happen", async () => {
        const { app, queries, storage, tab, edit, queryId } = await setupSaved();
        edit("v2");
        await saveOverActive(app, queries);
        const [v1] = await queries.listVersions(queryId);
        storage.failOnWrite(2);

        expect(await restoreChecked(app, queries, v1)).toEqual({ status: "failed", message: "Simulated storage failure." });
        expect(tab().content.dax).toBe("v2");
        expect((await queries.getQuery(queryId))!.content.dax).toBe("v2");
    });

    it("brings the open tab in line when only the pruning after a restore failed", async () => {
        const { app, queries, storage, tab, edit, queryId } = await setupSaved();
        for (const dax of ["v2", "v3", "v4", "v5", "v6"]) {
            edit(dax);
            await saveOverActive(app, queries);
        }
        const oldest = (await queries.listVersions(queryId)).at(-1)!;
        expect(oldest.content.dax).toBe("v1");
        storage.failOnWrite(3);

        expect(await restoreChecked(app, queries, oldest)).toEqual({ status: "saved-with-error", message: "Simulated storage failure." });
        expect(tab().content.dax).toBe("v1");
        expect(isDirty(tab())).toBe(false);
        expect(app.getState().savedQueries[0].content.dax).toBe("v1");
    });
});
