// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { parseRegisteredModels } from "./registry";

interface ConnectorEntry {
    name: string;
    type: string;
    config?: { workspaceId?: string; itemId?: string };
    auth?: { type?: string };
}

const root = resolve(import.meta.dirname, "../..");
const rayfinYml = readFileSync(resolve(root, "rayfin/rayfin.yml"), "utf8");
const envPath = resolve(root, "rayfin/.env");

/** KEY=value lines of an env file. Quotes round a value are removed; nothing else is interpreted. */
function readEnv(path: string): Record<string, string> {
    const env: Record<string, string> = {};
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
        const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
        if (match) env[match[1]] = match[2].trim().replace(/^(["'])(.*)\1$/, "$2");
    }
    return env;
}

/** Resolves `${VAR}` and `${VAR:-default}` the way the Rayfin CLI does: the shell first, then the env file. */
function interpolate(text: string, env: Record<string, string>): string {
    return text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_whole, name: string, fallback?: string) => {
        const value = process.env[name] || env[name] || fallback;
        if (!value) throw new Error(`rayfin.yml refers to \${${name}}, which is not set in the shell or in rayfin/.env.`);
        return value;
    });
}

describe("the committed rayfin.yml", () => {
    const raw = parse(rayfinYml) as { connectors?: ConnectorEntry[] };
    const connectors = (raw.connectors ?? []).filter((connector) => connector.type === "fabric-semanticmodel");

    it.each(connectors)("keeps $name's workspace and model ids out of the repo", (connector) => {
        expect(connector.config?.workspaceId).toMatch(/^\$\{[A-Z0-9_]+\}$/);
        expect(connector.config?.itemId).toMatch(/^\$\{[A-Z0-9_]+\}$/);
    });

    it.each(connectors)("$name runs as the signed-in viewer", (connector) => {
        expect(connector.auth?.type).toBe("delegated");
    });
});

/**
 * The browser never sees connector ids, so RAYFIN_PUBLIC_MODELS repeats them for the model picker and the
 * Excel exports. This keeps the list and rayfin.yml from drifting apart. `npm run build:fabric` runs it before
 * a deployment. Without rayfin/.env (a fresh clone, CI) there is nothing to compare, so it is skipped.
 */
describe.skipIf(!existsSync(envPath))("the model list in rayfin/.env matches rayfin.yml", () => {
    const env = existsSync(envPath) ? readEnv(envPath) : {};
    const resolved = () => (parse(interpolate(rayfinYml, env)) as { connectors?: ConnectorEntry[] }).connectors?.filter((connector) => connector.type === "fabric-semanticmodel") ?? [];
    const models = () => parseRegisteredModels(process.env.RAYFIN_PUBLIC_MODELS || env.RAYFIN_PUBLIC_MODELS);

    it("lists one model per semantic model connector, and no others", () => {
        expect(models().map((model) => model.id).sort()).toEqual(resolved().map((connector) => connector.name).sort());
    });

    it("points each model at the same workspace and model as its connector", () => {
        for (const connector of resolved()) {
            const model = models().find((entry) => entry.id === connector.name);
            expect(model?.workspaceId, connector.name).toBe(connector.config?.workspaceId);
            expect(model?.modelId, connector.name).toBe(connector.config?.itemId);
        }
    });
});
