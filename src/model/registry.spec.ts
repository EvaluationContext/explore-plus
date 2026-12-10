import { describe, expect, it } from "vitest";
import { fixtureModels, groupByWorkspace, parseRegisteredModels, searchModels } from "./registry";

describe("the deployed model list", () => {
    it("parses one model per entry", () => {
        expect(parseRegisteredModels("model1|Retail|Analytics - Shared|ws-1|model-1; sales | Sales | Finance | ws-2 | model-2 ;")).toEqual([
            { id: "model1", name: "Retail", workspaceName: "Analytics - Shared", workspaceId: "ws-1", modelId: "model-1" },
            { id: "sales", name: "Sales", workspaceName: "Finance", workspaceId: "ws-2", modelId: "model-2" },
        ]);
    });

    it("is empty when nothing is set, as on a fresh clone", () => {
        expect(parseRegisteredModels(undefined)).toEqual([]);
        expect(parseRegisteredModels("  ")).toEqual([]);
    });

    it("rejects a malformed entry and a repeated connector, naming the problem", () => {
        expect(() => parseRegisteredModels("model1|Retail|Workspace|ws-1")).toThrow(/must be connectorName\|Display name/);
        expect(() => parseRegisteredModels("model1|Retail||ws-1|m-1")).toThrow(/must be connectorName/);
        expect(() => parseRegisteredModels("model1|A|W|w|m;model1|B|W|w|m")).toThrow(/"model1" twice/);
    });
});

describe("model registry", () => {
    it("lists the fixture models grouped by workspace, in registration order", () => {
        const groups = groupByWorkspace(fixtureModels);
        expect(groups.map((g) => g.workspaceName)).toEqual(["Sales Analytics", "Supply Chain"]);
        expect(groups[0].models.map((m) => m.name)).toEqual(["Retail Sales", "Finance P&L"]);
        expect(groups[1].models.map((m) => m.name)).toEqual(["Inventory", "Supplier Scorecard"]);
    });

    it("searches by part of the name, ignoring case", () => {
        expect(searchModels(fixtureModels, "sales").map((m) => m.id)).toEqual(["retailSales"]);
        expect(searchModels(fixtureModels, " INV ").map((m) => m.id)).toEqual(["inventory"]);
        expect(searchModels(fixtureModels, "")).toHaveLength(4);
    });
});
