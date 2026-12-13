// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { parseRegisteredModels } from "../src/model/registry";
import {
    ModelsFileError,
    modelsFileText,
    modelsFromPublicList,
    placeholdersIn,
    readEnv,
    readModelsFile,
    renames,
    staleFiles,
    withNames,
    writeEnv,
    writeRayfinYml,
} from "./models-lib.mjs";

const WS_A = "11111111-1111-4111-8111-111111111111";
const WS_B = "22222222-2222-4222-8222-222222222222";
const M_1 = "aaaaaaaa-0001-4000-8000-000000000001";
const M_2 = "aaaaaaaa-0002-4000-8000-000000000002";

const MODELS_YML = `# my models
models:
  - id: retailSales
    workspaceId: ${WS_A}
    modelId: ${M_1}
    name: Retail Sales
    workspace: Sales Analytics
  - id: finance
    workspaceId: ${WS_B}
    modelId: ${M_2}
    name: Finance P&L
    workspace: Finance
`;

const RAYFIN_YML = `id: explore-plus
services:
  # A comment that must survive
  auth:
    enabled: true
connectors:
  - name: model1
    config:
      workspaceId: \${RAYFIN_MODEL1_WORKSPACE_ID}
      itemId: \${RAYFIN_MODEL1_ITEM_ID}
    auth:
      type: delegated
    version: "1"
    operations:
      - name: executeQuery
    type: fabric-semanticmodel
`;

const ENV = `# Rayfin environment configuration\r\nRAYFIN_PUBLIC_API_URL=https://example.invalid\r\nRAYFIN_MODEL1_WORKSPACE_ID=${WS_A}\r\nRAYFIN_MODEL1_ITEM_ID=${M_1}\r\nRAYFIN_PUBLIC_MODELS="model1|Retail Sales|Sales Analytics|${WS_A}|${M_1}"\r\n`;

const problemsOf = (text) => {
    try {
        readModelsFile(text);
        return [];
    } catch (error) {
        if (!(error instanceof ModelsFileError)) throw error;
        return error.problems;
    }
};

describe("rayfin/models.yml", () => {
    it("reports every malformed entry by name, and what is wrong with it", () => {
        const problems = problemsOf(`models:
  - id: bad name
    workspaceId: not-a-guid
    modelId: ${M_1}
  - id: sales
    workspaceId: ${WS_A}
    modelId: ${M_2}
    name: "A | B"
    modelID: typo
  - id: sales
    workspaceId: ${WS_B}
    modelId: ${M_1}
  - id: Sales-Copy
    workspaceId: ${WS_A}
    modelId: ${M_2}
  - id: sales_copy
    workspaceId: ${WS_B}
    modelId: ${M_2}
`);
        expect(problems).toEqual([
            "Model 1 (bad name): id must be a connector name, made of letters, digits, - and _.",
            "Model 1 (bad name): workspaceId must be a GUID, like 00000000-0000-0000-0000-000000000000.",
            'Model 2 (sales): unknown key "modelID". The keys are id, name, workspace, workspaceId, modelId.',
            "Model 2 (sales): name cannot hold |, ; or \".",
            "Model sales: the id is used twice.",
            "Models Sales-Copy and sales_copy: the ids are too alike, as both give the keys RAYFIN_MODEL_SALES_COPY_*. Rename one.",
            "Models sales and Sales-Copy: both point at the same semantic model.",
        ]);
        expect(problemsOf("connectors: []")).toEqual(["rayfin/models.yml must have a `models:` list. See rayfin/models.example.yml."]);
    });

    it("writes connectors with placeholders only, and keeps the rest of rayfin.yml", () => {
        const models = readModelsFile(MODELS_YML);
        const written = writeRayfinYml(RAYFIN_YML, models);
        expect(written).toContain("# A comment that must survive");
        expect(written).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
        expect(parse(written).connectors).toEqual([
            { name: "retailSales", config: { workspaceId: "${RAYFIN_MODEL_RETAIL_SALES_WORKSPACE_ID}", itemId: "${RAYFIN_MODEL_RETAIL_SALES_ITEM_ID}" }, auth: { type: "delegated" }, version: "1", operations: [{ name: "executeQuery" }], type: "fabric-semanticmodel" },
            { name: "finance", config: { workspaceId: "${RAYFIN_MODEL_FINANCE_WORKSPACE_ID}", itemId: "${RAYFIN_MODEL_FINANCE_ITEM_ID}" }, auth: { type: "delegated" }, version: "1", operations: [{ name: "executeQuery" }], type: "fabric-semanticmodel" },
        ]);
    });

    it("writes the ids and a list the app reads back, and leaves the rest of rayfin/.env alone", () => {
        const models = readModelsFile(MODELS_YML);
        const written = writeEnv(ENV, models, placeholdersIn(RAYFIN_YML));
        const env = readEnv(written);
        expect(written).toContain("RAYFIN_PUBLIC_API_URL=https://example.invalid\r\n");
        expect(env.has("RAYFIN_MODEL1_WORKSPACE_ID")).toBe(false);
        expect(env.get("RAYFIN_MODEL_FINANCE_ITEM_ID")).toBe(M_2);
        expect(parseRegisteredModels(env.get("RAYFIN_PUBLIC_MODELS"))).toEqual([
            { id: "retailSales", name: "Retail Sales", workspaceName: "Sales Analytics", workspaceId: WS_A, modelId: M_1 },
            { id: "finance", name: "Finance P&L", workspaceName: "Finance", workspaceId: WS_B, modelId: M_2 },
        ]);
        expect(writeEnv(written, models)).toBe(written);
    });

    it("finds nothing stale once written, and says what changed when the file is edited", () => {
        const models = readModelsFile(MODELS_YML);
        const rayfinYml = writeRayfinYml(RAYFIN_YML, models);
        const env = writeEnv(ENV, models, placeholdersIn(RAYFIN_YML));
        expect(staleFiles(models, rayfinYml, env)).toEqual([]);
        expect(staleFiles(models, RAYFIN_YML, ENV)).toEqual([
            "rayfin/rayfin.yml does not declare the connectors rayfin/models.yml lists.",
            "rayfin/.env does not hold what rayfin/models.yml says for RAYFIN_MODEL_RETAIL_SALES_WORKSPACE_ID, RAYFIN_MODEL_RETAIL_SALES_ITEM_ID, RAYFIN_MODEL_FINANCE_WORKSPACE_ID, RAYFIN_MODEL_FINANCE_ITEM_ID, RAYFIN_PUBLIC_MODELS.",
        ]);
        const unnamed = readModelsFile(`models:\n  - id: x\n    workspaceId: ${WS_A}\n    modelId: ${M_1}\n`);
        expect(staleFiles(unnamed, rayfinYml, env)[0]).toBe("rayfin/models.yml has no names for x; `npm run models` looks them up.");
    });

    it("is made from the list an earlier deployment left in rayfin/.env", () => {
        const before = modelsFromPublicList(readEnv(ENV).get("RAYFIN_PUBLIC_MODELS"));
        expect(readModelsFile(modelsFileText(before))).toEqual([{ id: "model1", workspaceId: WS_A, modelId: M_1, name: "Retail Sales", workspace: "Sales Analytics" }]);
    });

    it("gets the names that were looked up, keeping its comments and the names already there", () => {
        const text = `# keep me\nmodels:\n  - id: a # and me\n    workspaceId: ${WS_A}\n    modelId: ${M_1}\n  - id: b\n    workspaceId: ${WS_B}\n    modelId: ${M_2}\n    name: Mine\n`;
        const named = withNames(text, new Map([["a", { name: "Sales", workspace: "Shared" }], ["b", { name: "Theirs", workspace: "Finance" }]]));
        expect(named).toContain("# keep me");
        expect(named).toContain("# and me");
        expect(readModelsFile(named).map(({ id, name, workspace }) => ({ id, name, workspace }))).toEqual([
            { id: "a", name: "Sales", workspace: "Shared" },
            { id: "b", name: "Mine", workspace: "Finance" },
        ]);
    });

    it("says when a model's connector was renamed, as its saved queries stay under the old name", () => {
        expect(renames(readEnv(ENV).get("RAYFIN_PUBLIC_MODELS"), readModelsFile(MODELS_YML))).toEqual([
            "retailSales was called model1. Viewers' saved queries are kept under the connector name, so theirs stay under model1.",
        ]);
    });
});
