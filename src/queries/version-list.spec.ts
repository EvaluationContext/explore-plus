import { describe, expect, it } from "vitest";
import { LocalQueryStore } from "./local-store";
import { MemoryStorage } from "./memory-storage";
import type { QueryContent, QueryVersion } from "./types";
import { earlierVersions } from "./version-list";

function content(dax: string): QueryContent {
    return { dax, builder: null, attached: false, rowLimit: 1000, visual: null };
}

function version(id: string, dax: string, savedAt: string): QueryVersion {
    return { id, queryId: "q", content: content(dax), savedAt };
}

function setup() {
    const storage = new MemoryStorage();
    let minute = 0;
    const store = new LocalQueryStore(storage, { now: () => new Date(Date.UTC(2026, 0, 1, 0, minute++)) });
    return { storage, store };
}

describe("earlierVersions", () => {
    it("keeps the store's order and every distinct version", () => {
        const versions = [version("v2", "two", "2026-01-01T00:02:00Z"), version("v1", "one", "2026-01-01T00:01:00Z")];
        expect(earlierVersions({ content: content("three"), savedAt: "2026-01-01T00:03:00Z" }, versions)).toEqual(versions);
    });

    it("keeps versions with the same content saved at different times, and different content saved at the same time", () => {
        const sameContent = [version("b", "one", "2026-01-01T00:02:00Z"), version("a", "one", "2026-01-01T00:01:00Z")];
        expect(earlierVersions({ content: content("one"), savedAt: "2026-01-01T00:03:00Z" }, sameContent)).toHaveLength(2);
        const sameTime = [version("b", "two", "2026-01-01T00:01:00Z"), version("a", "one", "2026-01-01T00:01:00Z")];
        expect(earlierVersions({ content: content("three"), savedAt: "2026-01-01T00:01:00Z" }, sameTime)).toHaveLength(2);
    });

    it("shows at most five, the most recent", () => {
        const six = [6, 5, 4, 3, 2, 1].map((n) => version(`v${n}`, `dax ${n}`, `2026-01-01T00:0${n}:00Z`));
        expect(earlierVersions({ content: content("dax 7"), savedAt: "2026-01-01T00:07:00Z" }, six).map((v) => v.id)).toEqual(["v6", "v5", "v4", "v3", "v2"]);
    });

    it("hides the copy of the current state that a save cut off before the query was updated leaves behind", async () => {
        const { storage, store } = setup();
        const query = await store.saveNew({ modelId: "m", name: "Q", description: "", content: content("one") });
        storage.failOnWrite(2);
        await expect(store.saveOver(query.id, content("two"))).rejects.toThrow();

        const current = (await store.getQuery(query.id))!;
        const stored = await store.listVersions(query.id);
        expect(stored).toHaveLength(1);
        expect(earlierVersions(current, stored)).toEqual([]);
    });

    it("shows a state once when a retried save put it in the history twice", async () => {
        const { storage, store } = setup();
        const query = await store.saveNew({ modelId: "m", name: "Q", description: "", content: content("one") });
        storage.failOnWrite(2);
        await expect(store.saveOver(query.id, content("two"))).rejects.toThrow();
        await store.saveOver(query.id, content("two"));

        const current = (await store.getQuery(query.id))!;
        const stored = await store.listVersions(query.id);
        expect(stored.map((v) => v.content.dax)).toEqual(["one", "one"]);
        expect(earlierVersions(current, stored).map((v) => v.content.dax)).toEqual(["one"]);
    });
});
