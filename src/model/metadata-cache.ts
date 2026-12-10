import type { ModelClient, ModelMetadata, RegisteredModel } from "./types";

/** Holds each model's metadata for the session, so switching back to a model does not reload it. */
export class MetadataCache {
    private readonly client: ModelClient;
    // Promises, not values, so callers that ask while a load is in flight share that load.
    private readonly loads = new Map<string, Promise<ModelMetadata>>();

    constructor(client: ModelClient) {
        this.client = client;
    }

    get(model: RegisteredModel): Promise<ModelMetadata> {
        return this.loads.get(model.id) ?? this.refresh(model);
    }

    refresh(model: RegisteredModel): Promise<ModelMetadata> {
        const load = (async () => this.client.loadMetadata(model))();
        this.loads.set(model.id, load);
        load.catch(() => {
            // A failure is forgotten so the next `get` tries again, unless a newer load has already replaced it.
            if (this.loads.get(model.id) === load) this.loads.delete(model.id);
        });
        return load;
    }
}
