import { expect, test, type Page } from "@playwright/test";
import { currentDax, HAND_WRITTEN_QUERY, openApp, RECORDED_QUERY, runQuery, selectModel, setDax } from "./helpers";

/** The tab button of an open query, by its exact name. */
function tab(page: Page, name: string) {
    return page.getByTestId("region-tabs").getByRole("tab", { name, exact: true });
}

/**
 * The whole tab: the name button, the unsaved marker and the close button. Found by its text rather than
 * its role, because an open dialog hides the rest of the page from the accessibility tree.
 */
function tabItem(page: Page, name: string) {
    return page.getByTestId("query-tab").filter({ has: page.getByText(name, { exact: true }) });
}

/** Waits for the open tabs to be exactly these, in order. */
async function expectTabs(page: Page, names: string[]) {
    await expect(page.getByTestId("query-tab")).toHaveText(names);
}

function savedQueryNames(page: Page): Promise<string[]> {
    return page.evaluate(() => window.__exploreStore!.getState().savedQueries.map((query) => query.name));
}

test("switching tabs keeps the edits, results and row limit of each", async ({ page }) => {
    await openApp(page);
    await setDax(page, RECORDED_QUERY);
    await page.getByTestId("row-limit").fill("3");
    await runQuery(page);
    await expect(page.getByTestId("results-table").locator("tbody tr")).toHaveCount(3);

    await page.getByRole("button", { name: "New query" }).click();
    await expect(tab(page, "Query 2")).toHaveAttribute("aria-selected", "true");
    await expect(tab(page, "Query 1")).toHaveAttribute("aria-selected", "false");
    // The new tab starts empty: no DAX, the default row limit, nothing run.
    expect(await currentDax(page)).toBe("");
    await expect(page.getByTestId("row-limit")).toHaveValue("1000");
    await expect(page.getByTestId("results-table")).toHaveCount(0);
    await setDax(page, HAND_WRITTEN_QUERY);
    await page.getByTestId("row-limit").fill("50");

    await tab(page, "Query 1").click();
    expect(await currentDax(page)).toBe(RECORDED_QUERY);
    await expect(page.getByTestId("row-limit")).toHaveValue("3");
    await expect(page.getByTestId("results-table").locator("tbody tr")).toHaveCount(3);

    await tab(page, "Query 2").click();
    expect(await currentDax(page)).toBe(HAND_WRITTEN_QUERY);
    await expect(page.getByTestId("row-limit")).toHaveValue("50");
    await expect(page.getByTestId("results-table")).toHaveCount(0);

    // The arrow keys move between tabs too.
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Query 1")).toHaveAttribute("aria-selected", "true");
    await expect(tab(page, "Query 1")).toBeFocused();
});

test("a tab is marked once it has unsaved changes, and not after they are saved or undone", async ({ page }) => {
    await openApp(page);
    await expect(tabItem(page, "Query 1")).toHaveAttribute("data-dirty", "false");
    await expect(tabItem(page, "Query 1").getByTestId("tab-unsaved")).toHaveCount(0);

    await setDax(page, HAND_WRITTEN_QUERY);
    await expect(tabItem(page, "Query 1")).toHaveAttribute("data-dirty", "true");
    await expect(tabItem(page, "Query 1").getByTestId("tab-unsaved")).toBeVisible();
    // The marker is not part of the tab's name; it is described instead.
    await expect(tab(page, "Query 1")).toHaveAccessibleDescription("Unsaved changes");

    // Emptying a query that was never saved leaves nothing to save.
    await setDax(page, "");
    await expect(tabItem(page, "Query 1")).toHaveAttribute("data-dirty", "false");

    await setDax(page, HAND_WRITTEN_QUERY);
    await page.getByTestId("save-button").click();
    await page.getByTestId("save-name").fill("Top sales");
    await page.getByTestId("save-confirm").click();
    await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "false");

    // A saved query is marked again as soon as it differs from what was saved, and unmarked when it matches again.
    await page.getByTestId("row-limit").fill("7");
    await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "true");
    await page.getByTestId("row-limit").fill("1000");
    await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "false");
});

test.describe("closing a tab with unsaved changes", () => {
    test.beforeEach(async ({ page }) => {
        await openApp(page);
        await page.getByRole("button", { name: "New query" }).click();
        await setDax(page, HAND_WRITTEN_QUERY);
        await tabItem(page, "Query 2").getByTestId("tab-close").click();
        await expect(page.getByTestId("close-dialog")).toContainText('Save changes to "Query 2"?');
    });

    test("Cancel keeps the tab and its edits, and Discard closes it and saves nothing", async ({ page }) => {
        await page.getByTestId("close-cancel").click();
        await expect(page.getByTestId("close-dialog")).toHaveCount(0);
        await expectTabs(page, ["Query 1", "Query 2"]);
        expect(await currentDax(page)).toBe(HAND_WRITTEN_QUERY);
        await expect(tabItem(page, "Query 2")).toHaveAttribute("data-dirty", "true");

        await tabItem(page, "Query 2").getByTestId("tab-close").click();
        await page.getByTestId("close-discard").click();
        await expectTabs(page, ["Query 1"]);
        await expect(tab(page, "Query 1")).toHaveAttribute("aria-selected", "true");
        expect(await savedQueryNames(page)).toEqual([]);
    });

    test("Save asks for a name, keeps the tab open when none is given, and otherwise saves the query and closes the tab", async ({ page }) => {
        await page.getByTestId("close-save").click();
        await page.getByTestId("save-cancel").click();
        await expect(page.getByTestId("save-dialog")).toHaveCount(0);
        await expectTabs(page, ["Query 1", "Query 2"]);
        await expect(tabItem(page, "Query 2")).toHaveAttribute("data-dirty", "true");
        expect(await savedQueryNames(page)).toEqual([]);

        await tabItem(page, "Query 2").getByTestId("tab-close").click();
        await page.getByTestId("close-save").click();
        await expect(page.getByTestId("save-dialog")).toBeVisible();
        // Nothing closes until the save has gone through.
        await expectTabs(page, ["Query 1", "Query 2"]);

        await page.getByTestId("save-name").fill("Top sales");
        await page.getByTestId("save-confirm").click();
        await expect(page.getByTestId("save-dialog")).toHaveCount(0);
        await expectTabs(page, ["Query 1"]);
        await expect(page.getByTestId("saved-query")).toHaveText(/Top sales/);
        expect(await page.evaluate(() => window.__exploreStore!.getState().savedQueries[0].content.dax)).toBe(HAND_WRITTEN_QUERY);
    });
});

test("Save on closing a saved query saves over it without asking for a name", async ({ page }) => {
    await openApp(page);
    await setDax(page, HAND_WRITTEN_QUERY);
    await page.getByTestId("save-button").click();
    await page.getByTestId("save-name").fill("Top sales");
    await page.getByTestId("save-confirm").click();
    await expect(tab(page, "Top sales")).toBeVisible();

    await setDax(page, "EVALUATE TOPN ( 20, Sales )");
    await tabItem(page, "Top sales").getByTestId("tab-close").click();
    await page.getByTestId("close-save").click();
    await expect(page.getByTestId("save-dialog")).toHaveCount(0);
    // It was the only tab, so a fresh query takes its place.
    await expectTabs(page, ["Query 1"]);
    expect(await page.evaluate(() => window.__exploreStore!.getState().savedQueries[0].content.dax)).toBe("EVALUATE TOPN ( 20, Sales )");
});

test("closing a tab that is not in front saves that tab, not the one in front", async ({ page }) => {
    await openApp(page);
    await setDax(page, HAND_WRITTEN_QUERY);
    await page.getByRole("button", { name: "New query" }).click();
    await setDax(page, "EVALUATE Product");

    await tabItem(page, "Query 1").getByTestId("tab-close").click();
    await page.getByTestId("close-save").click();
    // The tab being saved comes to the front while its name is asked for.
    await expect(tabItem(page, "Query 1")).toHaveAttribute("data-active", "true");
    await page.getByTestId("save-name").fill("First");
    await page.getByTestId("save-confirm").click();

    await expectTabs(page, ["Query 2"]);
    expect(await page.evaluate(() => window.__exploreStore!.getState().savedQueries.map((query) => [query.name, query.content.dax]))).toEqual([["First", HAND_WRITTEN_QUERY]]);
    expect(await currentDax(page)).toBe("EVALUATE Product");
});

test("a middle-click closes a tab, asking first when it has unsaved changes", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "New query" }).click();
    await page.getByRole("button", { name: "New query" }).click();
    await expectTabs(page, ["Query 1", "Query 2", "Query 3"]);

    await tab(page, "Query 2").click({ button: "middle" });
    await expectTabs(page, ["Query 1", "Query 3"]);

    await setDax(page, HAND_WRITTEN_QUERY);
    await tab(page, "Query 3").click({ button: "middle" });
    await expect(page.getByTestId("close-dialog")).toBeVisible();
    await page.getByTestId("close-discard").click();
    await expectTabs(page, ["Query 1"]);
});

test("closing the last tab leaves a fresh empty query", async ({ page }) => {
    await openApp(page);
    await setDax(page, HAND_WRITTEN_QUERY);
    await page.getByTestId("row-limit").fill("5");
    await tabItem(page, "Query 1").getByTestId("tab-close").click();
    await page.getByTestId("close-discard").click();

    await expectTabs(page, ["Query 1"]);
    await expect(tab(page, "Query 1")).toHaveAttribute("aria-selected", "true");
    await expect(tabItem(page, "Query 1")).toHaveAttribute("data-dirty", "false");
    expect(await currentDax(page)).toBe("");
    await expect(page.getByTestId("row-limit")).toHaveValue("1000");
    await expect(page.getByTestId("tab-position")).toHaveText("Query 1 of 1");
});

test.describe("more tabs than fit", () => {
    const newQuery = (page: Page) => page.getByRole("button", { name: "New query" });
    const scrollLeft = (page: Page) => page.getByTestId("tabs-scroll-left");
    const scrollRight = (page: Page) => page.getByTestId("tabs-scroll-right");

    async function saveActiveAs(page: Page, name: string) {
        await setDax(page, HAND_WRITTEN_QUERY);
        await page.getByTestId("save-button").click();
        await page.getByTestId("save-name").fill(name);
        await page.getByTestId("save-confirm").click();
        await expect(tabItem(page, name)).toBeVisible();
    }

    /** A saved query in the first tab, fourteen unsaved ones after it, and a saved query in the last tab, which is in front. */
    async function openManyTabs(page: Page) {
        await openApp(page);
        // With one tab there is nothing to scroll, so there are no arrows.
        await expect(scrollLeft(page)).toHaveCount(0);
        await saveActiveAs(page, "First saved");
        for (let opened = 0; opened < 15; opened++) await newQuery(page).click();
        await saveActiveAs(page, "Last saved");
        await expect(page.getByTestId("query-tab")).toHaveCount(16);
    }

    test("New query stays on screen, the newest tab is in view, and the arrows scroll back to the first", async ({ page }) => {
        await openManyTabs(page);

        await expect(newQuery(page)).toBeInViewport({ ratio: 1 });
        await expect(tabItem(page, "Last saved")).toBeInViewport({ ratio: 1 });
        await expect(tabItem(page, "First saved")).not.toBeInViewport();
        // New query sits after the tabs, inside the strip.
        const strip = (await page.getByTestId("region-tabs").boundingBox())!;
        const plus = (await newQuery(page).boundingBox())!;
        expect(plus.x + plus.width).toBeLessThanOrEqual(strip.x + strip.width);
        const last = (await tabItem(page, "Last saved").boundingBox())!;
        expect(last.x + last.width).toBeLessThanOrEqual(plus.x);

        // At the right-hand end only the left arrow has somewhere to go.
        await expect(scrollLeft(page)).toBeEnabled();
        await expect(scrollRight(page)).toBeDisabled();

        await scrollLeft(page).click();
        await expect(scrollRight(page)).toBeEnabled();
        // Keep going until there is nothing further to the left. The scroll is animated, so the arrow
        // can turn disabled between looking at it and clicking it: each try is short and is retried.
        await expect(async () => {
            if (await scrollLeft(page).isEnabled()) await scrollLeft(page).click({ timeout: 1_000 });
            await expect(scrollLeft(page)).toBeDisabled({ timeout: 1_000 });
        }).toPass();
        await expect(tabItem(page, "First saved")).toBeInViewport({ ratio: 1 });
        await expect(tabItem(page, "Last saved")).not.toBeInViewport();
        await expect(newQuery(page)).toBeInViewport({ ratio: 1 });

        // Scrolling does not change which query is in front.
        await expect(tabItem(page, "Last saved")).toHaveAttribute("data-active", "true");
    });

    test("the tab in front is brought into view however it got there, and the arrows go when the tabs fit again", async ({ page }) => {
        await openManyTabs(page);
        const savedQuery = (name: string) => page.getByTestId("saved-query").filter({ has: page.getByText(name, { exact: true }) }).getByTestId("saved-query-open");

        // From the Queries list, towards the start and back towards the end.
        await savedQuery("First saved").click();
        await expect(tabItem(page, "First saved")).toHaveAttribute("data-active", "true");
        await expect(tabItem(page, "First saved")).toBeInViewport({ ratio: 1 });
        await expect(tabItem(page, "Last saved")).not.toBeInViewport();
        await savedQuery("Last saved").click();
        await expect(tabItem(page, "Last saved")).toHaveAttribute("data-active", "true");
        await expect(tabItem(page, "Last saved")).toBeInViewport({ ratio: 1 });

        // From the keyboard.
        await tab(page, "Last saved").focus();
        await page.keyboard.press("Home");
        await expect(tabItem(page, "First saved")).toHaveAttribute("data-active", "true");
        await expect(tabItem(page, "First saved")).toBeInViewport({ ratio: 1 });
        await page.keyboard.press("End");
        await expect(tabItem(page, "Last saved")).toBeInViewport({ ratio: 1 });

        // After a model switch and back, the strip opens on the tab that was in front, not at its start.
        await selectModel(page, "financePnl", "Finance P&L");
        await expect(page.getByTestId("query-tab")).toHaveCount(1);
        await expect(scrollLeft(page)).toHaveCount(0);
        await selectModel(page, "retailSales", "Retail Sales");
        await expect(page.getByTestId("query-tab")).toHaveCount(16);
        await expect(tabItem(page, "Last saved")).toHaveAttribute("data-active", "true");
        await expect(tabItem(page, "Last saved")).toBeInViewport({ ratio: 1 });
        await expect(newQuery(page)).toBeInViewport({ ratio: 1 });

        // The arrows go when the tabs fit again: close unsaved empty tabs until they do.
        for (let n = 14; n >= 5; n--) await tabItem(page, `Query ${n}`).getByTestId("tab-close").click();
        await expect(page.getByTestId("query-tab")).toHaveCount(6);
        await expect(scrollLeft(page)).toHaveCount(0);
        await expect(tabItem(page, "First saved")).toBeInViewport({ ratio: 1 });
        await expect(tabItem(page, "Last saved")).toBeInViewport({ ratio: 1 });
    });
});
