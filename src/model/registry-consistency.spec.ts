// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

interface ConnectorEntry {
    name: string;
    type: string;
    config?: { workspaceId?: string; itemId?: string };
    auth?: { type?: string };
}

const root = resolve(import.meta.dirname, "../..");

/**
 * The semantic model connectors in rayfin.yml: none in the repository, and those `npm run models` wrote in a
 * deployer's clone. Whether they match rayfin/models.yml is `npm run models check`'s job, before every deployment build.
 */
const connectors = ((parse(readFileSync(resolve(root, "rayfin/rayfin.yml"), "utf8")) as { connectors?: ConnectorEntry[] }).connectors ?? []).filter(
    (connector) => connector.type === "fabric-semanticmodel",
);

describe("the semantic model connectors in rayfin.yml", () => {
    it("keep workspace and model ids out of the file", () => {
        for (const connector of connectors) {
            expect(connector.config?.workspaceId, connector.name).toMatch(/^\$\{[A-Z0-9_]+\}$/);
            expect(connector.config?.itemId, connector.name).toMatch(/^\$\{[A-Z0-9_]+\}$/);
        }
    });

    it("run as the signed-in viewer", () => {
        for (const connector of connectors) expect(connector.auth?.type, connector.name).toBe("delegated");
    });
});
