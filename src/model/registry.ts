import type { RegisteredModel } from "./types";

/**
 * Parses the list of deployed models from `RAYFIN_PUBLIC_MODELS` in rayfin/.env, which reaches the app as
 * `VITE_RAYFIN_MODELS`. One model per `;`, five fields per model separated by `|`:
 *
 *   connectorName|Display name|Workspace name|workspaceId|modelId
 *
 * The format has no quotes on purpose, so it survives every .env parser unchanged.
 * Throws with the offending entry when one is malformed, because a wrong registry should stop a deployment build.
 */
export function parseRegisteredModels(value: string | undefined): RegisteredModel[] {
    const models: RegisteredModel[] = [];
    for (const entry of (value ?? "").split(";").map((part) => part.trim()).filter(Boolean)) {
        const fields = entry.split("|").map((field) => field.trim());
        if (fields.length !== 5 || fields.some((field) => field === "")) {
            throw new Error(`RAYFIN_PUBLIC_MODELS entry "${entry}" must be connectorName|Display name|Workspace name|workspaceId|modelId.`);
        }
        const [id, name, workspaceName, workspaceId, modelId] = fields;
        if (models.some((model) => model.id === id)) throw new Error(`RAYFIN_PUBLIC_MODELS lists the connector "${id}" twice.`);
        models.push({ id, name, workspaceName, workspaceId, modelId });
    }
    return models;
}

/**
 * Models registered for the deployed app. Each mirrors a `fabric-semanticmodel` connector in rayfin/rayfin.yml
 * (`id` is the connector name). The ids stay out of the repo: they come from rayfin/.env. See docs/get-started/models.md.
 */
export const deployedModels: readonly RegisteredModel[] = parseRegisteredModels(import.meta.env.VITE_RAYFIN_MODELS);

/** Made-up models used in fixture mode. Their data lives in ./fixture. */
export const fixtureModels: readonly RegisteredModel[] = [
    { id: "retailSales", name: "Retail Sales", workspaceName: "Sales Analytics", workspaceId: "11111111-1111-4111-8111-111111111111", modelId: "aaaaaaaa-0001-4000-8000-000000000001" },
    { id: "financePnl", name: "Finance P&L", workspaceName: "Sales Analytics", workspaceId: "11111111-1111-4111-8111-111111111111", modelId: "aaaaaaaa-0002-4000-8000-000000000002" },
    { id: "inventory", name: "Inventory", workspaceName: "Supply Chain", workspaceId: "22222222-2222-4222-8222-222222222222", modelId: "aaaaaaaa-0003-4000-8000-000000000003" },
    { id: "supplierScorecard", name: "Supplier Scorecard", workspaceName: "Supply Chain", workspaceId: "22222222-2222-4222-8222-222222222222", modelId: "aaaaaaaa-0004-4000-8000-000000000004" },
];

export interface WorkspaceGroup {
    readonly workspaceName: string;
    readonly models: readonly RegisteredModel[];
}

/** Groups models under their workspace, keeping the order workspaces and models were registered in. */
export function groupByWorkspace(models: readonly RegisteredModel[]): WorkspaceGroup[] {
    const groups = new Map<string, RegisteredModel[]>();
    for (const model of models) {
        const group = groups.get(model.workspaceName);
        if (group) group.push(model);
        else groups.set(model.workspaceName, [model]);
    }
    return [...groups].map(([workspaceName, grouped]) => ({ workspaceName, models: grouped }));
}

/** Case-insensitive match on the model name, for the picker's search box. */
export function searchModels(models: readonly RegisteredModel[], text: string): RegisteredModel[] {
    const needle = text.trim().toLowerCase();
    return needle ? models.filter((m) => m.name.toLowerCase().includes(needle)) : [...models];
}
