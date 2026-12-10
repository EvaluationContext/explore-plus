import { describe, expect, it } from "vitest";
import { generateDax } from "@/builder/generate";
import { parseBuilderDax } from "@/builder/parse";
import { normalizeDax } from "@/builder/tokenizer";
import type { BuilderState } from "@/builder/types";
import { FixtureModelClient } from "@/model/fixture/client";
import { defaultControls } from "@/model/fixture/controls";
import { fixtures } from "@/model/fixture";
import { fixtureModels } from "@/model/registry";

/** The fixture client wired the way the app wires it: with the real builder parser and normaliser. */
function client() {
    return new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 }, parseBuilder: parseBuilderDax, normalize: normalizeDax });
}
const retailSales = fixtureModels.find((m) => m.id === "retailSales")!;

const state: BuilderState = {
    items: [
        { kind: "column", table: "Product", name: "Category" },
        { kind: "measure", name: "Total Sales" },
    ],
    filters: [{ table: "Product", column: "Category", operator: "in", values: ["Electronics", "Toys"] }],
    measures: [],
    sort: [{ item: { kind: "column", table: "Product", name: "Category" }, direction: "asc" }],
};

describe("fixture mode with the real builder", () => {
    it("synthesises rows for any DAX the builder generates", async () => {
        const fixture = client();
        const metadata = await fixture.loadMetadata(retailSales);
        const dax = generateDax(state, metadata);

        const first = await fixture.runQuery(retailSales, dax, 1000);
        expect(first.columns.map((c) => c.name)).toEqual(["Product[Category]", "[Total Sales]"]);
        expect(first.rows.map((row) => row[0])).toEqual(["Electronics", "Toys"]);
        // The same query returns the same numbers every time.
        expect(await fixture.runQuery(retailSales, dax, 1000)).toEqual(first);
    });

    it("the recorded query is one the builder itself generates", async () => {
        const metadata = await client().loadMetadata(retailSales);
        const recorded = fixtures.retailSales.recordings[0].dax;
        const parsed = parseBuilderDax(recorded, metadata);
        expect(parsed).not.toBeNull();
        expect(normalizeDax(generateDax(parsed!, metadata))).toBe(normalizeDax(recorded));
    });
});
