import { FixtureModelClient } from "@/model/fixture/client";
import { defaultControls } from "@/model/fixture/controls";
import type { Cardinality, ModelMetadata, ModelRelationship, ModelTable } from "@/model/types";

/** The fixture models a viewer can open, for the layout and routing specs. */
export const FIXTURE_MODEL_IDS = ["retailSales", "financePnl", "inventory"] as const;

/** A fixture model's metadata as the app receives it, hidden objects included. */
export async function fixtureMetadata(modelId: string): Promise<ModelMetadata> {
    const client = new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 } });
    const model = client.listModels().find((candidate) => candidate.id === modelId);
    if (!model) throw new Error(`No fixture model "${modelId}".`);
    return client.loadMetadata(model);
}

export function table(name: string, columns: readonly string[] = ["Key"]): ModelTable {
    return { name, isHidden: false, columns: columns.map((column) => ({ table: name, name: column, dataType: "string", isHidden: false })), measures: [] };
}

export function relationship(fromTable: string, toTable: string, options: { from?: Cardinality; to?: Cardinality; column?: string } = {}): ModelRelationship {
    return {
        fromTable,
        fromColumn: options.column ?? "Key",
        fromCardinality: options.from ?? "many",
        toTable,
        toColumn: "Key",
        toCardinality: options.to ?? "one",
        isActive: true,
        crossFilter: "single",
    };
}

export function model(tables: readonly ModelTable[], relationships: readonly ModelRelationship[] = []): ModelMetadata {
    return { tables, relationships, definitionsReadable: true };
}
