import { expect, type Page } from "@playwright/test";

/** The query from the design mockup. Fixture mode has a recorded result for it (10 rows). */
export const RECORDED_QUERY = `DEFINE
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

/** A query the builder cannot represent, so it is always treated as hand-written. */
export const HAND_WRITTEN_QUERY = "EVALUATE TOPN ( 10, Sales )";

/**
 * Opens the app in fixture mode with no simulated latency and waits for Retail Sales to be selected.
 * `search` adds fixture switches, for example "&fixture.hang=1". Pass `waitForMetadata: false` when a switch stops metadata loading.
 */
export async function openApp(page: Page, search = "", options: { waitForMetadata?: boolean } = {}) {
    await page.goto(`/?fixture.latency=0${search}`);
    // The first load of a page is the slow step on a busy machine, so it gets longer than an ordinary assertion.
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales", { timeout: 15_000 });
    if (options.waitForMetadata !== false) {
        await page.waitForFunction(() => window.__exploreStore?.getState().metadataByModel.retailSales?.status === "ready");
    }
}

/** Sets the active query's DAX as if the viewer had typed it, whatever editor is mounted. */
export async function setDax(page: Page, dax: string) {
    await page.evaluate((text) => window.__exploreStore!.getState().setDax(text), dax);
}

/** The active query's DAX, read from the store so it does not depend on which editor is mounted. */
export function currentDax(page: Page): Promise<string> {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tabs = state.tabsByModel[state.selectedModelId!];
        return tabs.find((tab) => tab.id === state.activeTabByModel[state.selectedModelId!])!.content.dax;
    });
}

/** The last successful result, read from the store so it does not depend on how the grid draws it. */
export function lastResult(page: Page): Promise<{ columns: string[]; rows: unknown[][] }> {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tabs = state.tabsByModel[state.selectedModelId!];
        const result = tabs.find((tab) => tab.id === state.activeTabByModel[state.selectedModelId!])!.result.lastSuccess!.result;
        return { columns: result.columns.map((column) => column.name), rows: result.rows.map((row) => [...row]) };
    });
}

/** Runs the active query and waits for the run to settle. */
export async function runQuery(page: Page) {
    await page.getByTestId("run-button").click();
    await page.waitForFunction(() => {
        const state = window.__exploreStore!.getState();
        const tabs = state.tabsByModel[state.selectedModelId!];
        const tab = tabs.find((t) => t.id === state.activeTabByModel[state.selectedModelId!]);
        return !!tab && !tab.result.running && tab.messages.length > 0;
    });
}

/** Switches model through the picker. */
export async function selectModel(page: Page, modelId: string, name: string) {
    await page.getByTestId("model-picker").click();
    await page.getByTestId(`model-option-${modelId}`).click();
    await expect(page.getByTestId("status-model")).toHaveText(name);
}
