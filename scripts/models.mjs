// Registers the semantic models listed in rayfin/models.yml. See docs/get-started/models.md.
//
//   npm run models          checks the file, looks each model up in Fabric, writes names left out back into it,
//                           and writes the connectors into rayfin/rayfin.yml and the ids and the picker's list
//                           into rayfin/.env. Run it after changing rayfin/models.yml, then deploy.
//   npm run models check    says whether rayfin/rayfin.yml and rayfin/.env match rayfin/models.yml. Writes nothing
//                           and needs no network. Every deployment build runs it.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
    ModelsFileError,
    PUBLIC_LIST_KEY,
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

const root = resolve(import.meta.dirname, "..");
const MODELS = join(root, "rayfin", "models.yml");
const RAYFIN_YML = join(root, "rayfin", "rayfin.yml");
const ENV = join(root, "rayfin", ".env");

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : "");

function fail(...lines) {
    console.error(`\n✖ ${lines.join("\n  ")}\n`);
    process.exit(1);
}

function models() {
    try {
        return readModelsFile(read(MODELS));
    } catch (error) {
        if (error instanceof ModelsFileError) fail("rayfin/models.yml has problems. Nothing was written.", ...error.problems.map((problem) => `- ${problem}`));
        throw error;
    }
}

function noModelsFile() {
    return readEnv(read(ENV)).get(PUBLIC_LIST_KEY)
        ? "There is no rayfin/models.yml. Run `npm run models` to make it from the models in rayfin/.env."
        : "There is no rayfin/models.yml. Copy rayfin/models.example.yml to rayfin/models.yml, list your semantic models in it, and run `npm run models`.";
}

/** The project's own Rayfin CLI, started with this Node and no shell, so `npx` never fetches a package of the same name. */
function rayfin(args) {
    const folder = join(root, "node_modules", "@microsoft", "rayfin-cli");
    if (!existsSync(join(folder, "package.json"))) throw new Error("the Rayfin CLI is not installed. Run `npm install` first.");
    const cli = join(folder, JSON.parse(readFileSync(join(folder, "package.json"), "utf8")).bin.rayfin);
    let stdout;
    try {
        stdout = execFileSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
    } catch (error) {
        stdout = error.stdout ?? "";
    }
    const envelope = JSON.parse(stdout.slice(stdout.indexOf("{")) || "{}");
    if (envelope.status !== "ok") throw new Error(String(envelope.error?.message ?? envelope.error ?? "the Rayfin CLI gave no answer. Run `npx rayfin login`.").split("\n")[0]);
    return envelope;
}

/**
 * Looks every model up in its workspace, as the signed-in developer. Returns the names Fabric gives, and a line
 * for each model it could not find. `offline` is set when Fabric could not be asked at all.
 */
function lookUp(list) {
    const names = new Map();
    const problems = [];
    let offline;
    for (const workspaceId of new Set(list.map((model) => model.workspaceId))) {
        let sources;
        try {
            sources = rayfin(["connector", "search", "--workspace-id", workspaceId, "--type", "fabric-semanticmodel", "--json"]).sources ?? [];
        } catch (error) {
            const ids = list.filter((model) => model.workspaceId === workspaceId).map((model) => model.id).join(", ");
            if (/not found|404/i.test(error.message)) problems.push(`${ids}: workspace ${workspaceId} was not found, or you have no access to it. Check workspaceId.`);
            else offline = error.message;
            continue;
        }
        for (const model of list.filter((entry) => entry.workspaceId === workspaceId)) {
            const source = sources.find((candidate) => candidate.itemId?.toLowerCase() === model.modelId);
            if (!source) problems.push(`${model.id}: workspace ${sources[0]?.workspaceName ?? workspaceId} has no semantic model ${model.modelId} that you can see. Check modelId.`);
            else names.set(model.id, { name: source.displayName, workspace: source.workspaceName ?? model.workspace });
        }
    }
    return { names, problems, offline };
}

function sync() {
    if (!existsSync(MODELS)) {
        const list = readEnv(read(ENV)).get(PUBLIC_LIST_KEY);
        if (!list) fail(noModelsFile());
        writeFileSync(MODELS, modelsFileText(modelsFromPublicList(list)));
        console.log("Made rayfin/models.yml from the models in rayfin/.env. From now on, list your models there.");
    }
    let list = models();

    console.log(`Looking up ${list.length} ${list.length === 1 ? "model" : "models"} in Fabric…`);
    const { names, problems, offline } = lookUp(list);
    if (problems.length) fail("Some models were not found. Nothing was written.", ...problems.map((problem) => `- ${problem}`));
    const unnamed = list.filter((model) => !model.name || !model.workspace);
    if (offline && unnamed.length) {
        fail(`Fabric could not be asked for the names of ${unnamed.map((model) => model.id).join(", ")}: ${offline}`, "Run `npx rayfin login`, or write name and workspace into rayfin/models.yml yourself. Nothing was written.");
    }
    if (offline) console.warn(`⚠ The ids were not checked in Fabric: ${offline}`);
    if (unnamed.length) {
        writeFileSync(MODELS, withNames(read(MODELS), names));
        list = models();
        console.log(`Wrote the names of ${unnamed.map((model) => model.id).join(", ")} into rayfin/models.yml.`);
    }

    const rayfinYml = read(RAYFIN_YML);
    const envText = read(ENV);
    for (const line of renames(readEnv(envText).get(PUBLIC_LIST_KEY), list)) console.warn(`⚠ ${line}`);
    writeFileSync(RAYFIN_YML, writeRayfinYml(rayfinYml, list));
    writeFileSync(ENV, writeEnv(envText, list, placeholdersIn(rayfinYml)));

    console.log(`\n✔ ${list.length} ${list.length === 1 ? "model" : "models"} registered in rayfin/rayfin.yml and rayfin/.env:`);
    for (const model of list) console.log(`  ${model.id.padEnd(20)} ${model.name}  (${model.workspace})`);
    console.log("\nDeploy to apply: npx rayfin up\n");
}

function check() {
    if (!existsSync(MODELS)) fail(noModelsFile());
    const list = models();
    const stale = staleFiles(list, read(RAYFIN_YML), read(ENV));
    if (stale.length) fail(...stale, "Run `npm run models`, then deploy again.");
    console.log(`✔ rayfin/rayfin.yml and rayfin/.env match the ${list.length} ${list.length === 1 ? "model" : "models"} in rayfin/models.yml.`);
}

const command = process.argv[2] ?? "sync";
if (command === "sync") sync();
else if (command === "check") check();
else fail(`Unknown command "${command}". Use \`npm run models\` or \`npm run models check\`.`);
