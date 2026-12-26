// Prints the GitHub release notes of one version, taken from its entry in docs/changelog.md.
// Stops when the version is not the one in package.json and the lockfile.
//
//   node scripts/release-notes.mjs 0.4.0
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SITE_URL = "https://evaluationcontext.com/explore-plus/";

/** The entry as GitHub can show it: without the site's icons, and with links to the site's pages. */
export function releaseNotes(changelog, version, siteUrl) {
    const entries = changelog.replaceAll("\r\n", "\n").split(/^## /m).slice(1);
    const entry = entries.find((text) => text.startsWith(`${version} `) || text.startsWith(`[${version}]`));
    if (!entry) throw new Error(`docs/changelog.md has no entry for ${version}`);
    return entry
        .slice(entry.indexOf("\n"))
        .replace(/:(?:material|fontawesome|octicons|simple|lucide)-[a-z0-9-]+: ?/g, "")
        .replace(/\]\((?!https?:)([^)#]+)\.md(#[^)]*)?\)/g, (_, path, anchor = "") => {
            const page = path.replace(/(^|\/)index$/, "$1").replace(/([^/])$/, "$1/");
            return `](${siteUrl}${page}${anchor})`;
        })
        .trim();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    const version = process.argv[2];
    try {
        for (const file of ["package.json", "package-lock.json"]) {
            const found = JSON.parse(read(file)).version;
            if (found !== version) throw new Error(`${file} says ${found}, not ${version}`);
        }
        console.log(releaseNotes(read("docs/changelog.md"), version, SITE_URL));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
