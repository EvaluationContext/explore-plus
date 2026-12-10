// Retakes the screenshots in docs/assets/screenshots, so they show the app as it is now.
//
//     npm run docs:screenshots                    every picture
//     npm run docs:screenshots -- model-picker    only the ones named
//
// The script starts the app itself, set up as the demo on the docs site is: fixture mode, so made-up
// models and data only, no env file read and nothing connected to. It drives the app in the installed
// Edge, as the browser tests do. Every picture is taken of a 1600 x 1000 window at a device scale of 1,
// once nothing on the page is still moving. A picture of one small feature is cropped to it (CROPS).
//
// To change a picture, change its scene below and run the script again. Look at each picture before
// committing it.

import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "docs/assets/screenshots");
// A port of its own, so it can run beside `npm run dev` and the browser tests.
const PORT = 5207;
const VIEWPORT = { width: 1600, height: 1000 };
/** The part of the window kept, for a picture of one feature that the whole window would make small. */
const CROPS = {
    "model-picker": { x: 0, y: 0, width: 800, height: 460 },
};
/** The same for a picture of one region of the screen, named by its test id: the picture is cropped to wherever that region is. */
const REGIONS = {
    "result-visual": "region-results",
};

/** How "Margin by category" is charted: sales by category, a column for each year. It uses both of the query's columns, so the table's rows draw it. */
const SALES_BY_CATEGORY_AND_YEAR = { showTable: true, showVisual: true, type: "column", axis: "Product[Category]", legend: "Date[Year]", values: ["[Total Sales]"] };

/** The query from the design mockup. Fixture mode has a recorded result for it (10 rows). */
const MARGIN_BY_CATEGORY = `DEFINE
    MEASURE 'Sales'[Margin %] =
        DIVIDE ( [Margin], [Total Sales], 0 )
    MEASURE 'Sales'[Margin] =
        [Total Sales] - [Total Cost]

EVALUATE
SUMMARIZECOLUMNS (
    'Date'[Year],
    'Product'[Category],
    TREATAS ( { 2025, 2026 }, 'Date'[Year] ),
    "Total Sales", [Total Sales],
    "Margin %", [Margin %]
)
ORDER BY 'Date'[Year] DESC, [Total Sales] DESC`;

/** What "Margin by category" was before, oldest first. Each is saved over the last, so each becomes a version. */
const EARLIER_VERSIONS = [
    "EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)",
    "EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Year],\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)",
    // Not in the builder's form, so this one is listed as "DAX only".
    "EVALUATE\nTOPN ( 5, SUMMARIZECOLUMNS ( 'Product'[Category], \"Total Sales\", [Total Sales] ), [Total Sales], DESC )",
    "EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Year],\n    'Product'[Category],\n    \"Total Sales\", [Total Sales],\n    \"Margin %\", [Margin %]\n)",
    "EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Year],\n    'Product'[Category],\n    TREATAS ( { 2025, 2026 }, 'Date'[Year] ),\n    \"Total Sales\", [Total Sales],\n    \"Margin %\", [Margin %]\n)",
];

const TOP_CUSTOMERS = "EVALUATE\nSUMMARIZECOLUMNS (\n    'Customer'[Customer],\n    \"Total Sales\", [Total Sales]\n)\nORDER BY [Total Sales] DESC";

/** Sets the active query's DAX as if the viewer had typed it. */
async function setDax(page, dax) {
    await page.evaluate((text) => window.__exploreStore.getState().setDax(text), dax);
}

/** Saves the active query as new, through the Save button and its dialog. */
async function saveAs(page, name, description) {
    await page.getByTestId("save-button").click();
    await page.getByTestId("save-name").fill(name);
    await page.getByTestId("save-description").fill(description);
    await page.getByTestId("save-confirm").click();
    await savedQuery(page, name).waitFor();
}

/** Changes the active saved query's DAX and saves over it, which keeps what it was as a version. */
async function saveOver(page, dax) {
    await page.evaluate(async (text) => {
        const store = window.__exploreStore;
        store.getState().setDax(text);
        await store.getState().saveActive();
    }, dax);
}

/** Runs the active query and waits for its result. */
async function run(page) {
    const runs = await page.getByTestId("recent-run").count();
    await page.getByTestId("run-button").click();
    await page.getByTestId("recent-run").nth(runs).waitFor();
    await page.getByTestId("results-table").waitFor();
}

function savedQuery(page, name) {
    return page.getByTestId("saved-query").filter({ has: page.getByText(name, { exact: true }) });
}

/** Turns the three views on or off. One always stays on, so the ones wanted are turned on first. */
async function showViews(page, wanted) {
    const keys = ["builder", "dax", "model"];
    for (const on of [true, false]) {
        for (const key of keys.filter((k) => wanted.includes(k) === on)) {
            const toggle = page.getByTestId(`view-toggle-${key}`);
            if ((await toggle.getAttribute("aria-pressed")) !== String(on)) await toggle.click();
        }
    }
}

const card = (page, table) => page.locator(`[data-testid="model-card"][data-table="${table}"]`);
const diagramField = (page, id) => page.locator(`[data-testid="model-field"][data-field="${id}"]`);

/** Fits the diagram to its pane and waits until it has stopped moving. */
async function fitDiagram(page) {
    await page.getByTestId("model-fit").click();
    const group = page.getByTestId("model-diagram").locator("> g");
    let last = "";
    for (;;) {
        const now = (await group.getAttribute("transform")) ?? "";
        if (now !== "" && now === last) return;
        last = now;
        await page.waitForTimeout(100);
    }
}

/**
 * Where on screen the editor shows `text`, on the first line that has `lead` straight before it.
 * The editor draws a line in pieces, so the text is found by its characters.
 */
function editorText(page, lead, text) {
    return page.evaluate(([before, wanted]) => {
        for (const line of document.querySelectorAll(".monaco-editor .view-line")) {
            const nodes = [];
            const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) nodes.push(walker.currentNode);
            // The editor draws a space as a no-break space.
            const found = nodes.map((node) => node.data).join("").replaceAll(String.fromCharCode(160), " ").indexOf(before + wanted);
            if (found < 0) continue;
            let start = found + before.length;
            const node = nodes.find((one) => {
                if (start < one.length) return true;
                start -= one.length;
                return false;
            });
            const range = document.createRange();
            range.setStart(node, start);
            range.setEnd(node, Math.min(node.length, start + wanted.length));
            const box = range.getBoundingClientRect();
            return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }
        throw new Error(`The editor does not show "${before}${wanted}".`);
    }, [lead, text]);
}

/** Puts the pointer where it rests on nothing, so no hover highlight or card is in the picture. */
async function pointerAway(page) {
    await page.mouse.move(700, 16);
}

/** Closes whatever menu is open. */
async function closeMenu(page, testId) {
    await page.keyboard.press("Escape");
    await page.getByTestId(testId).waitFor({ state: "detached" });
}

/** Takes one picture, once the fonts are loaded and no transition or animation is still running. */
async function shot(page, name) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() =>
        !document.getAnimations().some((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime)),
    );
    // Two frames, so the last change has been painted.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    // A picture of anything but fixture mode is never written.
    const note = await page.getByTestId("context-note").textContent();
    if (!note?.startsWith("Fixture mode")) throw new Error(`Not in fixture mode: "${note}". No picture taken.`);
    const clip = REGIONS[name] ? await page.getByTestId(REGIONS[name]).boundingBox() : CROPS[name];
    await page.screenshot({ path: resolve(OUT, `${name}.png`), animations: "disabled", clip: clip ?? undefined });
    console.log(`  ${name}.png`);
}

/** The chart, once it has been drawn from the rows named: the table's (`result`) or the visual's own (`own`). */
async function chartDrawn(page, source) {
    await page.locator(`[data-testid="result-visual"][data-source="${source}"] [data-testid="result-chart"][data-rendered="true"]`).waitFor();
}

/** Sets how the active query's result is shown, as the viewer does with the visual's pickers. */
async function setVisual(page, settings) {
    await page.evaluate((visual) => window.__exploreStore.getState().setVisual(visual), settings);
}

/** Saves two queries on Retail Sales and leaves "Margin by category" open, run, with five earlier versions and its result as a table and a chart. */
async function prepare(page) {
    await page.goto(`http://localhost:${PORT}/`);
    await page.getByTestId("status-model").filter({ hasText: "Retail Sales" }).waitFor({ timeout: 60_000 });
    await page.waitForFunction(() => window.__exploreStore?.getState().metadataByModel.retailSales?.status === "ready");
    await page.locator('[data-testid="dax-editor"][data-state="ready"]').waitFor({ timeout: 60_000 });

    await setDax(page, TOP_CUSTOMERS);
    await saveAs(page, "Top customers", "Customers by sales, largest first.");
    await run(page);

    await page.getByRole("button", { name: "New query" }).click();
    await setDax(page, EARLIER_VERSIONS[0]);
    await saveAs(page, "Margin by category", "Sales and margin % by year and category.");
    for (const dax of EARLIER_VERSIONS.slice(1)) await saveOver(page, dax);
    // The visual is set before the last save, so it is saved with the query and the tab has nothing unsaved.
    await setVisual(page, SALES_BY_CATEGORY_AND_YEAR);
    await saveOver(page, MARGIN_BY_CATEGORY);
    await run(page);
    await chartDrawn(page, "result");

    // The Data pane shows the tables the query uses open, so the ticked fields can be seen.
    for (const table of ["Sales", "Product", "Date"]) await page.getByTestId(`table-${table}`).click();
}

const scenes = {
    /** The builder beside the DAX editor, with the result below as a table and a chart. */
    "builder-dax": async (page) => {
        await pointerAway(page);
    },

    /** The Pick values list of the In filter on Year. */
    "pick-values": async (page) => {
        await page.getByTestId("filter-row").getByTestId("filter-pick-values").click();
        await page.getByTestId("values-picker").getByRole("menuitemcheckbox").first().waitFor();
        await pointerAway(page);
        return () => closeMenu(page, "values-picker");
    },

    /** The Define measure menu on the ribbon. */
    "define-measure": async (page) => {
        await page.getByTestId("define-button").click();
        await page.getByTestId("define-menu").waitFor();
        await pointerAway(page);
        return () => closeMenu(page, "define-menu");
    },

    /** The menu of the Category column in the result grid. */
    "result-filter": async (page) => {
        await page.getByRole("button", { name: "Sort and filter Category" }).click();
        await page.getByTestId("column-menu").waitFor();
        await pointerAway(page);
        return () => closeMenu(page, "column-menu");
    },

    /** The results alone: the table by year and category, and a chart by category that has asked the model for rows of its own. */
    "result-visual": async (page) => {
        const height = await page.evaluate(() => window.__exploreStore.getState().layout.resultsHeight);
        const setHeight = (resultsHeight) => page.evaluate((value) => window.__exploreStore.getState().updateLayout((layout) => ({ ...layout, resultsHeight: value })), resultsHeight);
        await setHeight(420);
        // Without the year the chart leaves out a column of the query, so the rows in the table cannot draw it.
        await page.getByTestId("visual-legend").click();
        await page.getByTestId("visual-legend-menu").getByRole("option", { name: "None" }).click();
        await page.getByTestId("visual-refresh").click();
        await chartDrawn(page, "own");
        await pointerAway(page);
        return async () => {
            await setVisual(page, SALES_BY_CATEGORY_AND_YEAR);
            await setHeight(height);
            await chartDrawn(page, "result");
        };
    },

    /** The model picker, open. */
    "model-picker": async (page) => {
        await page.getByTestId("model-picker").click();
        await page.getByTestId("model-picker-menu").waitFor();
        await pointerAway(page);
        return () => closeMenu(page, "model-picker-menu");
    },

    /** The menu of a saved query, open on its version history. */
    "saved-queries": async (page) => {
        await savedQuery(page, "Margin by category").getByTestId("saved-query-more").click();
        await page.getByTestId("query-menu-versions").click();
        await page.getByTestId("version").nth(EARLIER_VERSIONS.length).waitFor();
        return async () => {
            await page.keyboard.press("Escape");
            await closeMenu(page, "query-menu");
        };
    },

    /** The DAX editor beside the model view, with the editor's card for a measure. */
    "dax-model": async (page) => {
        await showViews(page, ["dax", "model"]);
        // The tables the query uses are opened, so the fields it uses can be seen.
        for (const table of ["Sales", "Date", "Product"]) await card(page, table).getByTestId("model-card-collapse").click();
        await fitDiagram(page);
        // The measure in the output list: its card opens over the editor, clear of the diagram.
        const measure = await editorText(page, '"Total Sales", ', "[Total Sales]");
        await page.mouse.move(measure.x, measure.y);
        await page.locator(".monaco-hover:not(.hidden)").waitFor();
        return () => pointerAway(page);
    },

    /** The model view with room to read it, and the card the diagram shows for a measure. */
    "model-info-card": async (page) => {
        // The results are collapsed and the model view is made the wider of the two, as a viewer would with the dividers.
        await page.evaluate(() => window.__exploreStore.getState().updateLayout((layout) => ({
            ...layout,
            collapsed: { ...layout.collapsed, results: true },
            viewSizes: { ...layout.viewSizes, dax: 0.7, model: 1.3 },
        })));
        await fitDiagram(page);
        await diagramField(page, "[Margin %]").hover();
        await page.getByTestId("info-card").waitFor();
        return async () => {
            await pointerAway(page);
            await page.getByTestId("info-card").waitFor({ state: "detached" });
        };
    },

    /** The diagram as a model first shows it, every table collapsed, with a field clicked in it marked in the Data pane. */
    "model-collapsed": async (page) => {
        await page.getByTestId("model-collapse-all").click();
        await fitDiagram(page);
        // Customer is closed in the Data pane, so the click opens it there.
        await diagramField(page, "Customer[CustomerKey]").click();
        await page.getByTestId("region-data").locator("[aria-current]").waitFor();
        await pointerAway(page);
        await page.getByTestId("info-card").waitFor({ state: "detached" });
    },
};

async function main() {
    const only = process.argv.slice(2);
    const unknown = only.filter((name) => !(name in scenes));
    if (unknown.length > 0) throw new Error(`No such picture: ${unknown.join(", ")}. The pictures are ${Object.keys(scenes).join(", ")}.`);
    await mkdir(OUT, { recursive: true });
    // "demo" is the mode the docs site's demo is built in: see vite.config.ts.
    const server = await createServer({ root: ROOT, mode: "demo", logLevel: "warn", server: { port: PORT, strictPort: true } });
    await server.listen();
    let browser;
    try {
        browser = await chromium.launch({ channel: "msedge" });
        const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, reducedMotion: "reduce", locale: "en-GB", timezoneId: "Europe/London" });
        const page = await context.newPage();
        await prepare(page);
        console.log(`Writing to ${OUT}`);
        for (const [name, arrange] of Object.entries(scenes)) {
            if (only.length > 0 && !only.includes(name)) continue;
            const tidy = await arrange(page);
            await shot(page, name);
            if (typeof tidy === "function") await tidy();
        }
    } finally {
        await browser?.close();
        await server.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
