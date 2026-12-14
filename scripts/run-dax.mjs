// Runs a DAX query against a registered connector through the Rayfin CLI, as the signed-in developer.
// Useful for checking what a real model returns before the app is deployed.
//
//   node scripts/run-dax.mjs sales "EVALUATE INFO.VIEW.TABLES()"
//   node scripts/run-dax.mjs sales path/to/query.dax --rows 5
//
// The connector is the id of an entry in rayfin/models.yml.
//
// This is the developer's identity and the CLI's direct route, not the deployed app's route as a viewer.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [connector, queryOrFile, ...rest] = process.argv.slice(2);
if (!connector || !queryOrFile) {
    console.error("Usage: node scripts/run-dax.mjs <connector> <dax text | file.dax> [--rows n] [--json]");
    process.exit(2);
}
if (!/^[A-Za-z0-9_-]+$/.test(connector)) {
    console.error(`"${connector}" is not a connector name.`);
    process.exit(2);
}
// The project's own CLI, started with this Node and no shell. `npx rayfin` would fetch whatever package
// is called "rayfin" on the registry if the project's dependencies were not installed.
const cliFolder = join("node_modules", "@microsoft", "rayfin-cli");
if (!existsSync(join(cliFolder, "package.json"))) {
    console.error("The Rayfin CLI is not installed. Run `npm install` in the project folder first.");
    process.exit(2);
}
const cli = join(cliFolder, JSON.parse(readFileSync(join(cliFolder, "package.json"), "utf8")).bin.rayfin);
const rowsToShow = rest.includes("--rows") ? Number(rest[rest.indexOf("--rows") + 1]) : 10;
const asJson = rest.includes("--json");

const query = existsSync(queryOrFile) ? readFileSync(queryOrFile, "utf8") : queryOrFile;

// The CLI only reads input files inside the project. rayfin/.temp is git-ignored.
const dir = join("rayfin", ".temp", "run-dax");
mkdirSync(dir, { recursive: true });
const inputFile = join(dir, "input.json");
const outputFile = join(dir, "output.json");
writeFileSync(inputFile, JSON.stringify({ query }));

let stdout;
try {
    stdout = execFileSync(process.execPath, [cli, "connector", "invoke", connector, "executeQuery", "--file", inputFile, "--output-file", outputFile, "--max-inline-bytes", "0", "--json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        maxBuffer: 256 * 1024 * 1024,
    });
} catch (error) {
    stdout = error.stdout ?? "";
}

let envelope;
try {
    envelope = JSON.parse(stdout);
} catch {
    console.error("The CLI did not return JSON:\n" + stdout.slice(0, 2000));
    process.exit(1);
}
const output = envelope.output ?? envelope;

if (asJson) {
    console.log(JSON.stringify(output, null, 2));
} else if (output.status === "success") {
    const { columns, rows } = output.table;
    console.log(`${rows.length} rows, ${columns.length} columns`);
    console.log(columns.map((column) => `${column.name}:${column.dataType}`).join(" | "));
    for (const row of rows.slice(0, rowsToShow)) console.log(row.map((value) => (typeof value === "string" && value.length > 60 ? value.slice(0, 57) + "..." : JSON.stringify(value))).join(" | "));
} else {
    console.log("FAILED");
    console.log(JSON.stringify(output.error ?? output, null, 2));
}
process.exit(output.status === "success" ? 0 : 1);
