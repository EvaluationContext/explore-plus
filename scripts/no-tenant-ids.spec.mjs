// @vitest-environment node
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

// The repository is public, so a workspace, model, tenant or app id must never be committed.
// Every GUID in a file git tracks, or would add, has to be made up or one of these published constants.
const PUBLISHED = new Map([
    ["929d0ec0-7a41-4b1e-bc7c-b754a28bddcc", "Power BI's sign-in resource, which a linked workbook's connection names"],
    ["2662979b-1795-4f74-8f37-6a1ba8059b61", "the RowNumber column every Analysis Services table has"],
    ["725ae2ae-9491-48be-b2b4-4eb974fc3084", "an Office Open XML extension: x14 pivot cache"],
    ["48a13866-0669-42a6-8768-4e36796ae8c3", "an Office Open XML extension: implicit measure support"],
    ["f4336242-56ee-4dd3-a5f7-e900642bf6e9", "an Office Open XML extension: pivot data source clean"],
    ["747a6164-185a-40dc-8aa5-f01512510d54", "an Office Open XML extension: pivot default layout"],
]);

const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Made-up ids in this repository repeat a few digits, like 11111111-1111-4111-8111-111111111111. A random GUID uses about fourteen. */
function isMadeUp(guid) {
    return new Set(guid.replace(/-/g, "").toLowerCase()).size <= 6;
}

/** `file:line guid` for each GUID in the text that is neither made up nor published. */
function tenantIds(file, text) {
    return text.split(/\r?\n/).flatMap((line, index) =>
        [...line.matchAll(GUID)].map(([guid]) => guid).filter((guid) => !isMadeUp(guid) && !PUBLISHED.has(guid.toLowerCase())).map((guid) => `${file}:${index + 1} ${guid}`),
    );
}

const root = resolve(import.meta.dirname, "..");

/** Tracked files, and untracked ones git does not ignore, so an id is caught before it is committed. */
function filesGitWouldKeep() {
    return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
        .split("\0")
        .filter((file) => file && existsSync(resolve(root, file)));
}

describe("ids in the repository", () => {
    it("holds no GUID that is not made up or published", () => {
        const found = filesGitWouldKeep().flatMap((file) => {
            const bytes = readFileSync(resolve(root, file));
            return bytes.includes(0) ? [] : tenantIds(file, bytes.toString("utf8"));
        });
        expect(found, "Replace these with placeholders, or keep them in an ignored file such as rayfin/models.yml or rayfin/.env").toEqual([]);
    });

    it("tells a real GUID from a made-up or published one", () => {
        const real = randomUUID();
        expect(tenantIds("a.txt", `one\nid: ${real}`)).toEqual([`a.txt:2 ${real}`]);
        expect(tenantIds("a.txt", "aaaaaaaa-0001-4000-8000-000000000001 11111111-1111-4111-8111-111111111111")).toEqual([]);
        expect(tenantIds("a.txt", [...PUBLISHED.keys()].join(" ").toUpperCase())).toEqual([]);
    });
});

// A deployment writes its connectors into its own copy of rayfin.yml, so this reads what is staged or
// committed and not the file on disk. Their names come from real semantic models, and the repository is public.
it("ships with no connector", () => {
    const staged = execFileSync("git", ["show", ":rayfin/rayfin.yml"], { cwd: root, encoding: "utf8" });
    expect(parse(staged).connectors, "Keep a deployment's connectors out of the commit: git restore --staged rayfin/rayfin.yml").toEqual([]);
});
