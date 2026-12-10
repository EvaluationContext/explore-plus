import { limitBuilderDax } from "@/builder/parse";
import type { SemanticModelConnectors } from "@/lib/connectors";
import { getRayfinClient } from "@/lib/rayfin-client";
import { toThrownQueryResult } from "@/lib/semantic-model-errors";
import { RayfinModelClient, type ConnectorQueryResult, type ExecuteQuery } from "@/model/rayfin/client";
import { deployedModels } from "@/model/registry";
import { LocalQueryStore, ownerKey } from "@/queries/local-store";
import { PLATFORM_CHECKS_AVAILABLE } from "@/spikes/available";
import { browserStorage } from "./browser-storage";
import type { Services } from "./services";

/**
 * Services for the deployed app. Models are the connectors in rayfin.yml, queried as the signed-in viewer.
 * Saved queries are kept in this browser's localStorage, by decision, under keys of the signed-in viewer's own.
 */
export function createRayfinServices(): Services {
    const execute: ExecuteQuery = async (connectorName, input) => {
        try {
            const connectors = getRayfinClient().connectors as SemanticModelConnectors;
            return (await connectors[connectorName].executeQuery(input)) as ConnectorQueryResult;
        } catch (error) {
            // Transport and auth failures throw; fold them into the same result shape as query failures.
            return toThrownQueryResult(error, connectorName) as ConnectorQueryResult;
        }
    };
    // This runs once the viewer is signed in, so the session names them. Without a name the store is nobody's in particular.
    const viewerId = getRayfinClient().auth.getSession().user?.id;
    return {
        models: new RayfinModelClient(deployedModels, execute, limitBuilderDax),
        store: new LocalQueryStore(browserStorage(), viewerId ? { owner: ownerKey(viewerId) } : {}),
        contextNote: "Queries run as you, the signed-in viewer",
        ...(PLATFORM_CHECKS_AVAILABLE ? { platformChecks: { execute } } : {}),
    };
}
