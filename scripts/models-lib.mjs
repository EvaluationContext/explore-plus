// What `npm run models` does, without reading or writing files, so it can be tested.
// rayfin/models.yml is the one place models are listed. From it come the semantic model connectors in
// rayfin/rayfin.yml, with placeholders in place of ids, and the ids and the picker's list in rayfin/.env.

import { isMap, isSeq, parse, parseDocument } from "yaml";

/** Rayfin's own rule for a connector name. */
const CONNECTOR_NAME = /^[A-Za-z0-9_-]+$/;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENTRY_KEYS = ["id", "name", "workspace", "workspaceId", "modelId"];
/** The picker's list is `|` and `;` separated and written in double quotes, so a name cannot hold these. */
const NAME_FORBIDDEN = /[|;"\r\n]/;

export const PUBLIC_LIST_KEY = "RAYFIN_PUBLIC_MODELS";
const ENV_HEADER = "# Semantic models, written by `npm run models` from rayfin/models.yml. Do not edit.";
/** The keys `npm run models` owns in rayfin/.env, besides the picker's list. */
const OWNED_ID_KEY = /^RAYFIN_MODEL_[A-Z0-9_]+_(WORKSPACE|ITEM)_ID$/;

export class ModelsFileError extends Error {
    /** @param {string[]} problems */
    constructor(problems) {
        super(problems.join("\n"));
        this.name = "ModelsFileError";
        this.problems = problems;
    }
}

/**
 * The prefix of a model's id keys in rayfin/.env. It never starts `RAYFIN_PUBLIC_`, so `rayfin env` does not pass
 * the ids to the browser whatever the connector is called.
 */
export function envPrefix(id) {
    return `RAYFIN_MODEL_${id.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/-/g, "_").toUpperCase()}`;
}

/**
 * Reads and checks rayfin/models.yml. Throws `ModelsFileError` with every problem found, each naming its entry.
 * @returns {{ id: string, workspaceId: string, modelId: string, name?: string, workspace?: string }[]}
 */
export function readModelsFile(text) {
    let raw;
    try {
        raw = parse(text);
    } catch (error) {
        throw new ModelsFileError([`rayfin/models.yml is not valid YAML: ${error.message}`]);
    }
    if (!raw || !Array.isArray(raw.models)) throw new ModelsFileError(["rayfin/models.yml must have a `models:` list. See rayfin/models.example.yml."]);

    const problems = [];
    const models = raw.models.map((entry, index) => {
        const label = `Model ${index + 1}${entry && typeof entry.id === "string" ? ` (${entry.id})` : ""}`;
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            problems.push(`${label}: must be a set of keys: ${ENTRY_KEYS.join(", ")}.`);
            return null;
        }
        for (const key of Object.keys(entry)) {
            if (!ENTRY_KEYS.includes(key)) problems.push(`${label}: unknown key "${key}". The keys are ${ENTRY_KEYS.join(", ")}.`);
        }
        if (typeof entry.id !== "string" || !CONNECTOR_NAME.test(entry.id)) {
            problems.push(`${label}: id must be a connector name, made of letters, digits, - and _.`);
        }
        for (const key of ["workspaceId", "modelId"]) {
            if (typeof entry[key] !== "string" || !GUID.test(entry[key])) problems.push(`${label}: ${key} must be a GUID, like 00000000-0000-0000-0000-000000000000.`);
        }
        for (const key of ["name", "workspace"]) {
            if (entry[key] === undefined || entry[key] === null) continue;
            if (typeof entry[key] !== "string" || !entry[key].trim()) problems.push(`${label}: ${key} must be text, or be left out to be looked up.`);
            else if (NAME_FORBIDDEN.test(entry[key])) problems.push(`${label}: ${key} cannot hold |, ; or ".`);
        }
        const model = { id: entry.id, workspaceId: String(entry.workspaceId ?? "").toLowerCase(), modelId: String(entry.modelId ?? "").toLowerCase() };
        if (typeof entry.name === "string" && entry.name.trim()) model.name = entry.name.trim();
        if (typeof entry.workspace === "string" && entry.workspace.trim()) model.workspace = entry.workspace.trim();
        return model;
    });

    const valid = models.filter(Boolean);
    const seen = (key, message, unless = () => false) => {
        const firsts = new Map();
        for (const model of valid) {
            const value = key(model);
            if (!firsts.has(value)) firsts.set(value, model);
            else if (!unless(firsts.get(value), model)) problems.push(message(firsts.get(value), model));
        }
    };
    seen((model) => model.id, (_first, model) => `Model ${model.id}: the id is used twice.`);
    seen((model) => envPrefix(model.id), (first, model) => `Models ${first.id} and ${model.id}: the ids are too alike, as both give the keys ${envPrefix(model.id)}_*. Rename one.`, (first, model) => first.id === model.id);
    seen((model) => `${model.workspaceId}/${model.modelId}`, (first, model) => `Models ${first.id} and ${model.id}: both point at the same semantic model.`);

    if (problems.length) throw new ModelsFileError(problems);
    return valid;
}

/** The connectors `npm run models` writes into rayfin.yml: placeholders, never ids, and every one runs as the viewer. */
export function connectorsFor(models) {
    return models.map((model) => ({
        name: model.id,
        config: { workspaceId: `\${${envPrefix(model.id)}_WORKSPACE_ID}`, itemId: `\${${envPrefix(model.id)}_ITEM_ID}` },
        auth: { type: "delegated" },
        version: "1",
        operations: [{ name: "executeQuery" }],
        type: "fabric-semanticmodel",
    }));
}

/** rayfin.yml with its connectors replaced. Everything else in the file, comments included, is kept. */
export function writeRayfinYml(text, models) {
    const doc = parseDocument(text);
    doc.set("connectors", doc.createNode(connectorsFor(models)));
    return doc.toString({ lineWidth: 0 });
}

/** The placeholders the semantic model connectors in rayfin.yml name, which `npm run models` takes over. */
export function placeholdersIn(rayfinYml) {
    const connectors = parse(rayfinYml)?.connectors ?? [];
    return connectors
        .filter((connector) => connector?.type === "fabric-semanticmodel")
        .flatMap((connector) => [connector.config?.workspaceId, connector.config?.itemId])
        .map((value) => /^\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}$/.exec(String(value ?? ""))?.[1])
        .filter(Boolean);
}

/** The picker's list, in the format src/model/registry.ts reads. Every model must have its names by now. */
export function publicList(models) {
    return models.map((model) => [model.id, model.name, model.workspace, model.workspaceId, model.modelId].join("|")).join(";");
}

/** The keys `npm run models` writes into rayfin/.env, in order. */
export function envValues(models) {
    const values = new Map();
    for (const model of models) {
        values.set(`${envPrefix(model.id)}_WORKSPACE_ID`, model.workspaceId);
        values.set(`${envPrefix(model.id)}_ITEM_ID`, model.modelId);
    }
    values.set(PUBLIC_LIST_KEY, publicList(models));
    return values;
}

/** KEY=value lines of an env file. Quotes round a value are removed; nothing else is interpreted. */
export function readEnv(text) {
    const env = new Map();
    for (const line of text.split(/\r?\n/)) {
        const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
        if (match) env.set(match[1], match[2].trim().replace(/^(["'])(.*)\1$/, "$2"));
    }
    return env;
}

/**
 * rayfin/.env with the models' keys written at its end. The keys `npm run models` owns are removed first, with
 * any key in `alsoOwned` (the placeholders rayfin.yml named before), and every other line is kept as it was.
 */
export function writeEnv(text, models, alsoOwned = []) {
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const owned = (key) => OWNED_ID_KEY.test(key) || key === PUBLIC_LIST_KEY || alsoOwned.includes(key);
    const kept = text.split(/\r?\n/).filter((line) => {
        if (line.trim() === ENV_HEADER) return false;
        const key = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];
        return !key || !owned(key);
    });
    while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
    const lines = [...envValues(models)].map(([key, value]) => `${key}="${value}"`);
    return [...kept, ...(kept.length ? [""] : []), ENV_HEADER, ...lines, ""].join(eol);
}

/** Reads the picker's list written by an earlier deployment, to make rayfin/models.yml from it. */
export function modelsFromPublicList(value) {
    return (value ?? "")
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((entry) => {
            const [id, name, workspace, workspaceId, modelId] = entry.split("|").map((field) => field.trim());
            return { id, name, workspace, workspaceId, modelId };
        });
}

const MODELS_FILE_HEADER = [
    "# The semantic models Explore+ can query. Version control ignores this file: it holds ids.",
    "# After a change, run `npm run models`, then deploy. See docs/get-started/models.md.",
    "#   id          the connector name. Saved queries are kept under it, so do not rename it.",
    "#   workspaceId  the workspace the semantic model is in",
    "#   modelId      the semantic model",
    "#   name         what the picker calls the model       (looked up when left out)",
    "#   workspace    what the picker calls the workspace   (looked up when left out)",
].join("\n");

/** A new rayfin/models.yml listing these models. */
export function modelsFileText(models) {
    const doc = parseDocument("models: []\n");
    doc.set("models", doc.createNode(models.map(({ id, workspaceId, modelId, name, workspace }) => ({ id, workspaceId, modelId, ...(name ? { name } : {}), ...(workspace ? { workspace } : {}) }))));
    doc.commentBefore = MODELS_FILE_HEADER.replace(/^#/gm, "");
    return doc.toString({ lineWidth: 0 });
}

/** rayfin/models.yml with the names that were looked up written into their entries. Comments are kept. */
export function withNames(text, names) {
    const doc = parseDocument(text);
    const list = doc.get("models");
    if (!isSeq(list)) return text;
    for (const item of list.items) {
        if (!isMap(item)) continue;
        const found = names.get(String(item.get("id")));
        if (!found) continue;
        if (!item.get("name")) item.set("name", found.name);
        if (!item.get("workspace")) item.set("workspace", found.workspace);
    }
    return doc.toString({ lineWidth: 0 });
}

/** One line for each model whose connector name changed since the list was last written. */
export function renames(previousList, models) {
    return modelsFromPublicList(previousList).flatMap((before) => {
        const now = models.find((model) => model.workspaceId === before.workspaceId?.toLowerCase() && model.modelId === before.modelId?.toLowerCase());
        return now && now.id !== before.id
            ? [`${now.id} was called ${before.id}. Viewers' saved queries are kept under the connector name, so theirs stay under ${before.id}.`]
            : [];
    });
}

/**
 * What differs between rayfin.yml and rayfin/.env and what `npm run models` would write from the models.
 * Empty when they agree.
 */
export function staleFiles(models, rayfinYml, envText) {
    const stale = [];
    const missing = models.filter((model) => !model.name || !model.workspace).map((model) => model.id);
    if (missing.length) stale.push(`rayfin/models.yml has no names for ${missing.join(", ")}; \`npm run models\` looks them up.`);
    const connectors = (parse(rayfinYml)?.connectors ?? []).filter((connector) => connector?.type === "fabric-semanticmodel");
    if (JSON.stringify(connectors) !== JSON.stringify(connectorsFor(models))) stale.push("rayfin/rayfin.yml does not declare the connectors rayfin/models.yml lists.");
    const env = readEnv(envText);
    const wrong = [...envValues(models)].filter(([key, value]) => env.get(key) !== value).map(([key]) => key);
    if (!missing.length && wrong.length) stale.push(`rayfin/.env does not hold what rayfin/models.yml says for ${wrong.join(", ")}.`);
    return stale;
}
