// @vitest-environment node
import { expect, it } from "vitest";
import { releaseNotes } from "./release-notes.mjs";

const SITE = "https://example.com/app/";

it("takes one version's entry, and makes it readable on GitHub", () => {
    const changelog = [
        "# Changelog",
        "",
        "## [0.4.0](https://example.com/releases/0.4.0) - January 2027",
        "",
        "### :material-export: Excel",
        "",
        "- :material-import: **A way back.** [Export](using/excel.md#export), [Install](get-started/index.md) and [Issue](https://example.com/1).",
        "",
        "## 0.3.0 - December 2026",
        "",
        "The version before.",
    ].join("\n");

    expect(releaseNotes(changelog, "0.4.0", SITE)).toBe(
        [
            "### Excel",
            "",
            "- **A way back.** [Export](https://example.com/app/using/excel/#export), [Install](https://example.com/app/get-started/) and [Issue](https://example.com/1).",
        ].join("\n"),
    );
    expect(releaseNotes(changelog, "0.3.0", SITE)).toBe("The version before.");
    expect(() => releaseNotes(changelog, "0.4", SITE)).toThrow("no entry for 0.4");
});
