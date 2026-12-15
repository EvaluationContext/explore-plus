import { describe, expect, it, vi } from "vitest";
import { generateDax } from "@/builder/generate";
import { parseBuilderDax } from "@/builder/parse";
import { normalizeDax } from "@/builder/tokenizer";
import { resultColumnToItem, type BuilderState } from "@/builder/types";
import { FixtureModelClient } from "@/model/fixture/client";
import { defaultControls } from "@/model/fixture/controls";
import { LocalQueryStore } from "@/queries/local-store";
import { MemoryStorage } from "@/queries/memory-storage";
import { createAppStore, selectActiveTab } from "./store";

async function startedStore() {
    const models = new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 }, parseBuilder: parseBuilderDax, normalize: normalizeDax });
    const store = createAppStore({ models, store: new LocalQueryStore(new MemoryStorage()) });
    await store.getState().init();
    await store.getState().loadMetadata();
    return store;
}

const ledgerByAccount: BuilderState = {
    items: [
        { kind: "column", table: "Account", name: "Account Group" },
        { kind: "measure", name: "Actual" },
    ],
    filters: [],
    measures: [],
    sort: [],
};

describe("app store", () => {
    it("starts on the first available model with one empty, attached query", async () => {
        const store = await startedStore();
        expect(store.getState().selectedModelId).toBe("retailSales");
        const tab = selectActiveTab(store.getState())!;
        expect(tab.name).toBe("Query 1");
        expect(tab.content).toMatchObject({ dax: "", attached: true });
    });

    it("will not select a model the viewer cannot query", async () => {
        const store = await startedStore();
        store.getState().selectModel("supplierScorecard");
        expect(store.getState().selectedModelId).toBe("retailSales");
    });

    it("ticking a field builds the query, and a hand edit detaches it without losing the builder", async () => {
        const store = await startedStore();
        store.getState().toggleField({ kind: "column", table: "Product", name: "Category" });
        store.getState().toggleField({ kind: "measure", name: "Total Sales" });
        const attached = selectActiveTab(store.getState())!.content;
        expect(attached.attached).toBe(true);
        expect(attached.dax).toContain("'Product'[Category]");

        store.getState().setDax("EVALUATE TOPN ( 10, Sales )");
        const detached = selectActiveTab(store.getState())!.content;
        expect(detached.attached).toBe(false);
        expect(detached.builder).toEqual(attached.builder);

        // Builder changes are not written over hand-edited DAX.
        store.getState().toggleField({ kind: "column", table: "Product", name: "Brand" });
        expect(selectActiveTab(store.getState())!.content.dax).toBe("EVALUATE TOPN ( 10, Sales )");

        store.getState().regenerateFromBuilder();
        expect(selectActiveTab(store.getState())!.content).toEqual(attached);
    });

    it("opens outside DAX on another model attached to the builder, waiting for that model's metadata", async () => {
        const store = await startedStore();
        const financeMetadata = await new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 } })
            .loadMetadata(store.getState().models.find((model) => model.id === "financePnl")!);
        const dax = generateDax(ledgerByAccount, financeMetadata);

        // Finance P&L's metadata has not been loaded by the store at this point.
        expect(store.getState().metadataByModel.financePnl).toBeUndefined();
        await store.getState().openExternal("financePnl", "From Excel", dax, null);

        expect(store.getState().selectedModelId).toBe("financePnl");
        const tab = selectActiveTab(store.getState())!;
        expect(tab.name).toBe("From Excel");
        expect(tab.content.attached).toBe(true);
        expect(tab.content.builder).toEqual(ledgerByAccount);

        // A Linked table's query has its row limit in it, and opens as the builder query with that limit.
        await store.getState().openExternal("financePnl", "Limited", generateDax(ledgerByAccount, financeMetadata, 50), null);
        expect(selectActiveTab(store.getState())!.content).toMatchObject({ dax, builder: ledgerByAccount, attached: true, rowLimit: 50 });
    });

    it("records a run and keeps the last result when the next run fails", async () => {
        const store = await startedStore();
        store.getState().toggleField({ kind: "measure", name: "Total Sales" });
        await store.getState().run();
        const first = selectActiveTab(store.getState())!;
        expect(first.result.lastSuccess?.result.rows).toHaveLength(1);
        expect(store.getState().recentRuns).toHaveLength(1);

        store.getState().setDax("EVALUATE TOPN ( 10, Sales )");
        await store.getState().run();
        const second = selectActiveTab(store.getState())!;
        expect(second.result.outcome).toMatchObject({ status: "error", failure: { kind: "dax" } });
        expect(second.result.lastSuccess).toBe(first.result.lastSuccess);
        expect(second.resultsTab).toBe("messages");
        expect(store.getState().recentRuns).toHaveLength(2);
    });

    it("counts each model's saved queries when the app opens, and keeps the count in step with a save, a duplicate and a delete", async () => {
        const queries = new LocalQueryStore(new MemoryStorage());
        await queries.saveNew({ modelId: "financePnl", name: "Variance", description: "", content: { dax: "EVALUATE Ledger", builder: null, attached: false, rowLimit: 1000, visual: null } });
        // One model's count cannot be read. The app still opens, and that model simply has no count.
        const listQueries = queries.listQueries.bind(queries);
        queries.listQueries = (modelId) => (modelId === "inventory" ? Promise.reject(new Error("The store did not answer.")) : listQueries(modelId));

        const models = new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 } });
        const store = createAppStore({ models, store: queries });
        await store.getState().init();
        await store.getState().loadMetadata();
        expect(store.getState()).toMatchObject({ ready: true, selectedModelId: "retailSales" });
        // Read for every registered model, the one that cannot be queried included, not only the selected one.
        await vi.waitFor(() => expect(store.getState().savedCounts).toEqual({ retailSales: 0, financePnl: 1, supplierScorecard: 0 }));

        store.getState().toggleField({ kind: "measure", name: "Total Sales" });
        await store.getState().saveActive({ name: "Sales", description: "" });
        expect(store.getState().savedCounts.retailSales).toBe(1);
        await store.getState().duplicateSaved(store.getState().savedQueries[0].id);
        expect(store.getState().savedCounts.retailSales).toBe(2);
        await store.getState().deleteSaved(store.getState().savedQueries[0].id);
        expect(store.getState().savedCounts).toEqual({ retailSales: 1, financePnl: 1, supplierScorecard: 0 });
    });
});

describe("the visual's own query", () => {
    const byCategory = { showTable: true, showVisual: true, type: "column", axis: "Product[Category]", legend: null, values: ["[Total Sales]"] } as const;

    /** Sales by year and category, run with a visual by category alone, and the queries sent to the model since then. */
    async function ranWithVisual() {
        const controls = { ...defaultControls(), latencyMs: 0 };
        const models = new FixtureModelClient({ controls, parseBuilder: parseBuilderDax, normalize: normalizeDax });
        const sent: string[] = [];
        const runQuery = models.runQuery.bind(models);
        models.runQuery = (model, dax, ...rest) => {
            sent.push(dax);
            return runQuery(model, dax, ...rest);
        };
        const store = createAppStore({ models, store: new LocalQueryStore(new MemoryStorage()) });
        await store.getState().init();
        await store.getState().loadMetadata();
        for (const item of [{ kind: "column", table: "Date", name: "Year" }, { kind: "column", table: "Product", name: "Category" }, { kind: "measure", name: "Total Sales" }] as const) store.getState().toggleField(item);
        store.getState().setVisual(byCategory);
        await store.getState().run();
        return { store, controls, sent, tab: () => selectActiveTab(store.getState())! };
    }

    it("runs after the query, is listed in Messages apart from it and stays out of recent runs", async () => {
        const { store, sent, tab } = await ranWithVisual();
        expect(sent).toHaveLength(2);
        expect(sent[1]).toContain("'Product'[Category]");
        expect(sent[1]).not.toContain("'Date'[Year]");
        expect(tab().visualRun).toMatchObject({ dax: sent[1], running: false, outcome: { status: "success" } });
        expect(tab().messages.map((message) => message.source)).toEqual([undefined, "visual"]);
        expect(store.getState().recentRuns).toHaveLength(1);
    });

    it("sends nothing on a change of fields, and Refresh asks about the query as it ran", async () => {
        const { store, sent, tab } = await ranWithVisual();
        const byYear = { ...byCategory, axis: "Date[Year]" };
        store.getState().setVisual(byYear);
        // The builder moves on after the run; the table on screen is still the query as it ran.
        store.getState().toggleField({ kind: "column", table: "Product", name: "Brand" });
        expect(sent).toHaveLength(2);

        await store.getState().loadVisual(byYear, true);
        expect(sent).toHaveLength(3);
        expect(sent[2]).toContain("'Date'[Year]");
        expect(sent[2]).not.toContain("'Product'[Brand]");
        expect(tab().visualRun?.fields.columns).toEqual(["Date[Year]"]);

        // Turning the Visual on again finds rows that cover it, and asks for nothing.
        await store.getState().loadVisual(byYear);
        expect(sent).toHaveLength(3);
    });

    it("drops the answer to a request that a change of fields has overtaken", async () => {
        const { store, controls, sent, tab } = await ranWithVisual();
        const byYear = { ...byCategory, axis: "Date[Year]" };

        // Rows by year are asked for while rows by category are still on their way.
        controls.latencyMs = 20;
        const first = store.getState().loadVisual(byCategory, true);
        const second = store.getState().loadVisual(byYear);
        await Promise.all([first, second]);

        expect(sent).toHaveLength(4);
        expect(tab().visualRun).toMatchObject({ fields: { columns: ["Date[Year]"] }, running: false, outcome: { status: "success" } });
        // The request that was overtaken leaves no message: only the first visual run and the one by year.
        expect(tab().messages.filter((message) => message.source === "visual")).toHaveLength(2);
    });

    it("writes the visual's query for a query that was pasted and run before the model's metadata arrived", async () => {
        const controls = { ...defaultControls(), latencyMs: 0 };
        const models = new FixtureModelClient({ controls, parseBuilder: parseBuilderDax, normalize: normalizeDax });
        const store = createAppStore({ models, store: new LocalQueryStore(new MemoryStorage()) });
        await store.getState().init();
        // The metadata is still on its way: `init` starts loading it and does not wait.
        const tab = () => selectActiveTab(store.getState())!;
        store.getState().setDax("EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Year],\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)");
        expect(tab().content.attached).toBe(false);
        await store.getState().run();
        expect(tab().ran?.attached).toBe(false);

        await store.getState().loadMetadata();
        expect(tab().content).toMatchObject({ attached: true, builder: { items: [{ name: "Year" }, { name: "Category" }, { name: "Total Sales" }] } });
        expect(tab().ran?.attached).toBe(true);

        await store.getState().loadVisual(byCategory, true);
        expect(tab().visualRun).toMatchObject({ fields: { columns: ["Product[Category]"] }, outcome: { status: "success" } });
    });

    it("leaves the table as it is when it fails or is cancelled", async () => {
        const { store, controls, tab } = await ranWithVisual();
        const table = tab().result;

        controls.failNext = "service";
        await store.getState().loadVisual(byCategory, true);
        expect(tab().visualRun?.outcome).toMatchObject({ status: "error", failure: { kind: "service" } });
        expect(tab().result).toBe(table);
        expect(tab().resultsTab).toBe("results");

        controls.hang = true;
        const waiting = store.getState().loadVisual(byCategory, true);
        expect(tab().visualRun?.running).toBe(true);
        store.getState().cancelRun();
        await waiting;
        expect(tab().visualRun?.outcome).toMatchObject({ status: "error", failure: { kind: "cancelled" } });
        expect(tab().result).toBe(table);
    });
});

describe("a result column's name", () => {
    it("is read back as its field, even when the field's name holds brackets", () => {
        expect(resultColumnToItem("Product[Category]")).toEqual({ kind: "column", table: "Product", name: "Category" });
        expect(resultColumnToItem("[Total Sales]")).toEqual({ kind: "measure", name: "Total Sales" });
        // The name starts at the first bracket: a table's name cannot hold one, a column's can.
        expect(resultColumnToItem("Cost Centre[Budget [GBP]]")).toEqual({ kind: "column", table: "Cost Centre", name: "Budget [GBP]" });
        expect(resultColumnToItem("[Net [adj]]")).toEqual({ kind: "measure", name: "Net [adj]" });
        expect(resultColumnToItem("Value")).toBeNull();
    });
});

describe("inserting into the DAX editor", () => {
    it("shows the DAX view, and hands the text to the editor of that tab once", async () => {
        const store = await startedStore();
        store.getState().updateLayout((layout) => ({ ...layout, views: { ...layout.views, dax: false } }));
        const tabId = selectActiveTab(store.getState())!.id;

        store.getState().insertIntoDax("[Total Sales]");
        expect(store.getState().layout.views.dax).toBe(true);
        expect(store.getState().takeDaxInsert("another tab")).toBeNull();
        expect(store.getState().takeDaxInsert(tabId)).toBe("[Total Sales]");
        expect(store.getState().takeDaxInsert(tabId)).toBeNull();
    });
});
