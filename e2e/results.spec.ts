import { expect, test, type Page } from "@playwright/test";
import { HAND_WRITTEN_QUERY, openApp, RECORDED_QUERY, runQuery, setDax } from "./helpers";

/** The recorded query's shape with a filter that matches nothing. Fixture mode synthesises its (empty) result. */
const EMPTY_QUERY = `EVALUATE
SUMMARIZECOLUMNS (
    'Date'[Year],
    'Product'[Category],
    TREATAS ( { 1900 }, 'Date'[Year] ),
    "Total Sales", [Total Sales],
    "Margin %", [Margin %]
)`;

/** A column and a measure, in the form the builder generates, so fixture mode makes up its five rows. */
const TWO_COLUMN_QUERY = "EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)";

const COLUMNS_ONLY_QUERY = "EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category]\n)";

/** Sales by date with the quarter each date falls in. Fixture mode makes up twelve rows, three for each quarter. */
const DATE_AND_QUARTER_QUERY = "EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Quarter],\n    'Date'[Date],\n    \"Total Sales\", [Total Sales]\n)";

/** The active tab, as plain data. */
function activeTab(page: Page) {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tab = state.tabsByModel[state.selectedModelId!].find((t) => t.id === state.activeTabByModel[state.selectedModelId!])!;
        return { messages: tab.messages.length, gridView: tab.gridView, visual: tab.content.visual, builder: tab.content.builder, dax: tab.content.dax, attached: tab.content.attached };
    });
}

async function runRecorded(page: Page, rowLimit?: number) {
    await openApp(page);
    await setDax(page, RECORDED_QUERY);
    if (rowLimit) await page.getByTestId("row-limit").fill(String(rowLimit));
    await runQuery(page);
}

const rows = (page: Page) => page.getByTestId("results-table").locator("tbody tr[data-row]");
/** The cells of one result column, by its position among the result columns (1-based). */
const cells = (page: Page, column: number) => rows(page).locator(`td:nth-child(${column + 1})`);

async function openColumnMenu(page: Page, label: string) {
    await page.getByRole("button", { name: `Sort and filter ${label}` }).click();
    return page.getByTestId("column-menu");
}

async function showVisual(page: Page) {
    await page.getByTestId("toggle-visual").click();
    await expect(page.getByTestId("result-visual")).toBeVisible();
}

const chart = (page: Page) => page.getByTestId("result-chart");
const visual = (page: Page) => page.getByTestId("result-visual");

async function pick(page: Page, picker: "axis" | "legend", option: string) {
    await page.getByTestId(`visual-${picker}`).click();
    await page.getByTestId(`visual-${picker}-menu`).getByRole("option", { name: option }).click();
}

test.describe("grid", () => {
    test("shows numbered rows, labelled and typed columns, the counts and the model's formatting", async ({ page }) => {
        await runRecorded(page);

        await expect(rows(page)).toHaveCount(10);
        await expect(rows(page).locator("td.i")).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
        const header = page.getByTestId("results-table").locator("thead");
        await expect(header.locator("th[data-column]")).toHaveCount(4);
        await expect(header.getByTestId("column-label")).toHaveText(["Year", "Category", "Total Sales", "Margin %"]);
        await expect(header.getByTestId("column-type")).toHaveText(["Int64", "String", "Decimal", "Double"]);
        await expect(page.getByTestId("row-count")).toHaveText("10 rows");
        await expect(page.getByTestId("column-count")).toHaveText("4 columns");

        // Thousands grouped and a one-decimal percentage, both from the measures' format strings; the year has no separator.
        await expect(rows(page).first().locator("td")).toHaveText(["1", "2026", "Electronics", "4,812,300", "31.2%"]);
        await expect(cells(page, 3).first()).toHaveCSS("text-align", "right");
    });

    test("an empty result keeps its headers and says no rows were returned", async ({ page }) => {
        await openApp(page);
        await setDax(page, EMPTY_QUERY);
        await runQuery(page);

        await expect(page.getByTestId("results-table").getByTestId("column-label")).toHaveText(["Year", "Category", "Total Sales", "Margin %"]);
        await expect(rows(page)).toHaveCount(0);
        await expect(page.getByTestId("no-rows")).toHaveText("The query returned no rows.");
        await expect(page.getByTestId("row-count")).toHaveText("0 rows");
    });

    /** Where the grid's visible width and each column header sit, and whether any header label or value on screen is cut short. */
    const columnFit = (page: Page) => page.getByTestId("results-grid").evaluate((grid) => {
        const left = grid.getBoundingClientRect().left;
        const cut = (selector: string) => [...grid.querySelectorAll(selector)].some((element) => element.scrollWidth > element.clientWidth);
        return {
            left,
            right: left + grid.clientWidth,
            scrolls: grid.scrollWidth > grid.clientWidth,
            headers: [...grid.querySelectorAll("th[data-column]")].map((th) => {
                const box = th.getBoundingClientRect();
                return { left: box.left, right: box.right };
            }),
            labelsCut: cut('[data-testid="column-label"]'),
            valuesCut: cut("tbody tr[data-row] td"),
        };
    });

    test("two narrow columns sit together at the left, and a dragged column keeps its width through a sort and a new run", async ({ page }) => {
        await openApp(page);
        await setDax(page, TWO_COLUMN_QUERY);
        await runQuery(page);

        // Sized to what they hold: one straight after the other behind the row numbers, with most of the pane left empty.
        const fit = await columnFit(page);
        expect(fit.headers).toHaveLength(2);
        expect(fit.headers[0].left - fit.left).toBeLessThan(60);
        expect(Math.abs(fit.headers[1].left - fit.headers[0].right)).toBeLessThanOrEqual(1);
        expect(fit.headers[1].right).toBeLessThan(fit.left + (fit.right - fit.left) / 2);
        expect(fit.labelsCut || fit.valuesCut).toBe(false);

        const width = async () => {
            const [category] = (await columnFit(page)).headers;
            return category.right - category.left;
        };
        const fitted = await width();
        const edge = page.getByRole("separator", { name: "Resize Category" });
        const box = (await edge.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 4 });
        await page.mouse.up();
        await expect.poll(width).toBeCloseTo(fitted + 120, 0);

        const sales = page.getByTestId("results-table").locator('th[data-column="[Total Sales]"]');
        await (await openColumnMenu(page, "Total Sales")).getByRole("button", { name: "Sort descending" }).click();
        await expect(sales).toHaveAttribute("aria-sort", "descending");
        expect(await width()).toBeCloseTo(fitted + 120, 0);

        // A new result starts unsorted, which shows it has arrived; it has the same columns, so the width stays.
        await runQuery(page);
        await expect(sales).not.toHaveAttribute("aria-sort");
        expect(await width()).toBeCloseTo(fitted + 120, 0);

        // Double-clicking the edge fits the column to what it holds again.
        await edge.dblclick();
        await expect.poll(width).toBeCloseTo(fitted, 0);
    });

    test("four columns close up to fit a narrow pane with nothing cut short, and a narrower window scrolls to reach them all", async ({ page }) => {
        await runRecorded(page);
        const wide = await columnFit(page);

        // In a narrower window the pane is a little narrower than the columns would like: they close up to fit, with no sideways scroll.
        await page.setViewportSize({ width: 1030, height: 1000 });
        await expect.poll(async () => {
            const fit = await columnFit(page);
            return !fit.scrolls && fit.headers[3].right < wide.headers[3].right && fit.headers.every((header) => header.left >= fit.left - 0.5 && header.right <= fit.right + 0.5);
        }).toBe(true);
        const closedUp = await columnFit(page);
        expect(closedUp.headers).toHaveLength(4);
        expect(closedUp.labelsCut || closedUp.valuesCut).toBe(false);
        await expect(rows(page).first().locator("td")).toHaveText(["1", "2026", "Electronics", "4,812,300", "31.2%"]);

        // In a window too narrow even for that the grid scrolls sideways, and scrolling to the end brings the last column's far edge into the pane.
        await page.setViewportSize({ width: 800, height: 1000 });
        await expect.poll(async () => {
            await page.getByTestId("results-grid").evaluate((grid) => grid.scrollTo(grid.scrollWidth, 0));
            const fit = await columnFit(page);
            return fit.scrolls && fit.headers[3].right <= fit.right + 0.5;
        }).toBe(true);
        const narrow = await columnFit(page);
        expect(narrow.headers).toHaveLength(4);
        expect(narrow.labelsCut || narrow.valuesCut).toBe(false);
    });

    test("a dragged range of cells copies as one cell per value, and everything selected copies with its headers", async ({ page, context }) => {
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        await runRecorded(page);
        const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

        // From Category in the first row to Total Sales in the second.
        const from = (await cells(page, 2).nth(0).boundingBox())!;
        const to = (await cells(page, 3).nth(1).boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
        await page.mouse.up();
        await page.keyboard.press("ControlOrMeta+c");
        // The grid shows 4,812,300; the clipboard carries what Excel reads as a number, and a range has no header row.
        await expect.poll(clipboard).toBe("Electronics\t4812300\r\nFurniture\t3104870");

        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.press("ControlOrMeta+c");
        await expect.poll(async () => (await clipboard()).split("\r\n")).toHaveLength(11);
        const lines = (await clipboard()).split("\r\n");
        expect(lines[0]).toBe("Year\tCategory\tTotal Sales\tMargin %");
        expect(lines[10]).toBe("2025\tToys\t884720\t0.338");
    });

    test("while a query runs the earlier result is dimmed and out of reach, and is back when the run ends", async ({ page }) => {
        await runRecorded(page);
        const grid = page.getByTestId("results-grid");
        const dimmed = () => grid.evaluate((element) => {
            const style = getComputedStyle(element);
            return style.opacity !== "1" || style.filter !== "none";
        });
        expect(await dimmed()).toBe(false);

        // Slow enough to look at.
        await page.evaluate(() => { window.__exploreFixture!.latencyMs = 1500; });
        await page.getByTestId("run-button").click();
        await expect.poll(dimmed).toBe(true);
        // The rows of the run before are still there, but a click where a header's funnel is does not reach it.
        await expect(rows(page)).toHaveCount(10);
        const funnel = (await page.locator("[data-column-menu-button]").first().boundingBox())!;
        await page.mouse.click(funnel.x + funnel.width / 2, funnel.y + funnel.height / 2);
        await expect(page.getByTestId("column-menu")).toHaveCount(0);

        await expect(page.getByTestId("run-status")).toHaveCount(0);
        await expect.poll(dimmed).toBe(false);
        await expect(rows(page)).toHaveCount(10);
        await expect(await openColumnMenu(page, "Year")).toBeVisible();
    });

    test("a thousand rows are virtualised and scroll to the end", async ({ page }) => {
        await openApp(page);
        // A result the fixture cannot produce: put straight into the store, as a run would leave it.
        await page.evaluate(() => {
            const store = window.__exploreStore!;
            const state = store.getState();
            const modelId = state.selectedModelId!;
            const result = {
                columns: [{ name: "Sales[OrderId]", dataType: "int64" as const }, { name: "[Total Sales]", dataType: "decimal" as const }],
                rows: Array.from({ length: 1000 }, (_, i) => [i + 1, (i + 1) * 1000]),
            };
            const outcome = { status: "success" as const, result, rowLimitReached: false, durationMs: 5 };
            store.setState({
                tabsByModel: {
                    ...state.tabsByModel,
                    [modelId]: state.tabsByModel[modelId].map((tab) => (tab.id === state.activeTabByModel[modelId] ? { ...tab, result: { outcome, lastSuccess: outcome, running: false } } : tab)),
                },
            });
        });

        await expect(page.getByTestId("row-count")).toHaveText("1,000 rows");
        await expect(rows(page).first().locator("td.i")).toHaveText("1");
        expect(await rows(page).count()).toBeLessThan(100);

        await page.getByTestId("results-grid").evaluate((grid) => grid.scrollTo(0, grid.scrollHeight));
        await expect(rows(page).last().locator("td")).toHaveText(["1000", "1,000", "1,000,000"]);
        expect(await rows(page).count()).toBeLessThan(100);
        // The header stays in view above the scrolled rows.
        await expect(page.getByTestId("results-table").getByTestId("column-label").first()).toBeInViewport();
    });
});

test.describe("duration and messages", () => {
    test("shows the duration, lists each run, and a failure comes to the front without losing the rows", async ({ page }) => {
        await runRecorded(page);
        await expect(page.getByTestId("run-duration")).toHaveText(/^[\d,]+ ms$/);

        await page.getByRole("tab", { name: "Messages" }).click();
        await expect(page.getByTestId("message")).toHaveCount(1);
        await expect(page.getByTestId("message").first()).toHaveAttribute("data-kind", "success");
        await expect(page.getByTestId("message").first()).toContainText(/Succeeded.*10 rows in [\d,]+ ms\./);

        await page.getByRole("tab", { name: "Results" }).click();
        await page.evaluate(() => { window.__exploreFixture!.failNext = "network"; });
        await runQuery(page);

        // The store brings Messages forward; the newest entry is last and carries the time, the kind and the text.
        await expect(page.getByRole("tab", { name: "Messages" })).toHaveAttribute("aria-selected", "true");
        await expect(page.getByTestId("message")).toHaveCount(2);
        const failure = page.getByTestId("message").last();
        await expect(failure).toHaveAttribute("data-kind", "network");
        await expect(failure).toContainText("Network error");
        await expect(failure.locator("time")).toHaveText(/^\d{2}:\d{2}:\d{2}$/);

        await page.getByRole("tab", { name: "Results" }).click();
        await expect(rows(page)).toHaveCount(10);
        await expect(page.getByTestId("row-count")).toHaveText("10 rows");
        await expect(page.getByTestId("stale-notice")).toContainText("The last run failed");
    });
});

test.describe("in-place sort and filter", () => {
    test("sorts and filters the returned rows without running the query, and clears", async ({ page }) => {
        await runRecorded(page);
        await expect(cells(page, 2)).toHaveText(["Electronics", "Furniture", "Clothing", "Grocery", "Toys", "Electronics", "Furniture", "Clothing", "Grocery", "Toys"]);

        let menu = await openColumnMenu(page, "Category");
        await menu.getByRole("button", { name: "Sort descending" }).click();
        await expect(menu).toHaveCount(0);
        await expect(cells(page, 2)).toHaveText(["Toys", "Toys", "Grocery", "Grocery", "Furniture", "Furniture", "Electronics", "Electronics", "Clothing", "Clothing"]);
        await expect(page.getByTestId("results-table").locator('th[data-column="Product[Category]"]')).toHaveAttribute("aria-sort", "descending");
        await expect(page.getByTestId("row-count")).toHaveText("10 rows");
        expect((await activeTab(page)).messages).toBe(1);

        menu = await openColumnMenu(page, "Category");
        await expect(menu.getByRole("checkbox")).toHaveCount(6);
        // Searching narrows the list to matching values.
        await menu.getByRole("searchbox", { name: "Search values" }).fill("to");
        await expect(menu.locator("[data-value]")).toHaveText(["Toys"]);
        await menu.getByRole("checkbox", { name: "Toys" }).uncheck();
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);

        await expect(rows(page)).toHaveCount(8);
        expect(await cells(page, 2).allTextContents()).not.toContain("Toys");
        await expect(page.getByTestId("row-count")).toHaveText("8 of 10 rows");
        const tab = await activeTab(page);
        expect(tab.messages).toBe(1);
        expect(tab.gridView).toEqual({ sort: { column: "Product[Category]", direction: "desc" }, filters: [{ column: "Product[Category]", excluded: ["Toys"] }] });

        await page.getByTestId("clear-view").click();
        await expect(rows(page)).toHaveCount(10);
        await expect(page.getByTestId("row-count")).toHaveText("10 rows");
        await expect(cells(page, 2).first()).toHaveText("Electronics");
        await expect(page.getByTestId("clear-view")).toHaveCount(0);
        expect((await activeTab(page)).messages).toBe(1);
    });

    test("a truncated result sorted in place warns, and the sort and a filter can be added to a builder query", async ({ page }) => {
        await runRecorded(page, 3);
        expect((await activeTab(page)).attached).toBe(true);

        let menu = await openColumnMenu(page, "Total Sales");
        await menu.getByRole("button", { name: "Sort ascending" }).click();
        await expect(cells(page, 3)).toHaveText(["2,296,410", "3,104,870", "4,812,300"]);

        await expect(page.getByTestId("in-place-warning")).toHaveText("The sort only covers the rows returned.");
        await expect(page.getByTestId("add-to-query")).toHaveText("Add to query");
        // The column's own menu offers it too.
        await expect((await openColumnMenu(page, "Total Sales")).getByTestId("menu-add-to-query")).toBeVisible();
        await page.keyboard.press("Escape");

        await page.getByTestId("add-to-query").click();
        let tab = await activeTab(page);
        expect(tab.builder!.sort[0]).toEqual({ item: { kind: "measure", name: "Total Sales" }, direction: "asc" });
        expect(tab.dax).toMatch(/ORDER BY \[Total Sales\] ASC/);
        expect(tab.gridView.sort).toBeNull();
        // Moving it into the query does not run it.
        expect(tab.messages).toBe(1);
        await expect(page.getByTestId("in-place-warning")).toHaveCount(0);
        await expect(cells(page, 3)).toHaveText(["4,812,300", "3,104,870", "2,296,410"]);

        // A filter goes into the query as the raw values to exclude, from the column's own menu.
        menu = await openColumnMenu(page, "Category");
        await menu.getByRole("checkbox", { name: "Furniture" }).uncheck();
        await expect(rows(page)).toHaveCount(2);
        await menu.getByTestId("menu-add-to-query").click();
        tab = await activeTab(page);
        expect(tab.builder!.filters).toContainEqual({ table: "Product", column: "Category", operator: "notIn", values: ["Furniture"] });
        expect(tab.dax).toContain("NOT ( 'Product'[Category] IN { \"Furniture\" } )");
        expect(tab.gridView.filters).toEqual([]);
        await expect(rows(page)).toHaveCount(3);

        // Hand-written DAX detaches the query; the result on screen can still be sorted in place, but not added.
        await setDax(page, HAND_WRITTEN_QUERY);
        menu = await openColumnMenu(page, "Year");
        await expect(menu.getByTestId("menu-add-to-query")).toHaveCount(0);
        await menu.getByRole("button", { name: "Sort ascending" }).click();
        await expect(page.getByTestId("in-place-warning")).toHaveText("The sort only covers the rows returned.");
        await expect(page.getByTestId("add-to-query")).toHaveCount(0);
    });
});

test.describe("visual", () => {
    test("Table and Visual show the grid and the chart side by side, and at least one stays on", async ({ page }) => {
        await runRecorded(page);
        await expect(visual(page)).toHaveCount(0);
        await showVisual(page);

        // The chart uses both of the query's columns, so it is drawn from the rows in the table and nothing more is asked of the model.
        await expect(visual(page)).toHaveAttribute("data-source", "result");
        await expect(page.getByTestId("visual-own")).toHaveCount(0);
        expect((await activeTab(page)).messages).toBe(1);
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");
        await expect(chart(page).locator("svg")).toBeVisible();
        expect(await chart(page).locator("svg path[aria-roledescription='bar']").count()).toBe(20);
        // Millions on the value axis are shortened rather than written out.
        await expect(chart(page).locator("svg")).toContainText(/\dM/);
        await expect(chart(page).locator("svg")).not.toContainText("000,000");
        const grid = (await page.getByTestId("results-grid").boundingBox())!;
        const beside = (await visual(page).boundingBox())!;
        expect(grid.x + grid.width).toBeLessThanOrEqual(beside.x + 1);
        expect(Math.abs(grid.y - beside.y)).toBeLessThan(2);
        await expect(rows(page)).toHaveCount(10);
        // With a legend the chart starts stacked, as a Power BI column chart does.
        await expect(page.getByTestId("visual-type-stackedColumn")).toHaveAttribute("aria-pressed", "true");

        // The divider between the two is dragged to give the table more room.
        const divider = (await page.getByRole("separator", { name: "Resize the table and the visual" }).boundingBox())!;
        await page.mouse.move(divider.x, divider.y + divider.height / 2);
        await page.mouse.down();
        await page.mouse.move(divider.x + 150, divider.y + divider.height / 2, { steps: 4 });
        await page.mouse.up();
        await expect.poll(async () => Math.abs((await visual(page).boundingBox())!.width - (beside.width - 150))).toBeLessThan(4);
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");

        // Visual alone takes the width; the last one on cannot be turned off.
        await page.getByTestId("toggle-table").click();
        await expect(page.getByTestId("results-grid")).toHaveCount(0);
        await page.getByTestId("toggle-visual").click();
        await expect(page.getByTestId("toggle-visual")).toHaveAttribute("aria-pressed", "true");
        await expect(chart(page).locator("svg")).toBeVisible();
        await expect.poll(async () => (await chart(page).locator("svg").boundingBox())!.width).toBeGreaterThan(beside.width + 100);
    });

    test("a chart drawn from the result follows the in-place filter", async ({ page }) => {
        await runRecorded(page);
        await showVisual(page);
        await expect(chart(page)).toHaveAttribute("data-categories", "[2026,2025]");

        const menu = await openColumnMenu(page, "Year");
        await menu.getByRole("checkbox", { name: "2025" }).uncheck();
        await page.keyboard.press("Escape");

        await expect(chart(page)).toHaveAttribute("data-categories", "[2026]");
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");
        await expect(chart(page).locator("svg")).not.toContainText("2025");
    });

    test("a result with no numeric column explains why there is no chart", async ({ page }) => {
        await openApp(page);
        await setDax(page, COLUMNS_ONLY_QUERY);
        await runQuery(page);
        await expect(page.getByTestId("column-count")).toHaveText("1 column");

        await showVisual(page);
        await expect(page.getByTestId("visual-message")).toHaveText("A chart needs at least one numeric column.");
        await expect(chart(page)).toHaveCount(0);
    });

    test("a chart by quarter over a query by date waits for Refresh, then shows one point per quarter that the model returned", async ({ page }) => {
        await openApp(page);
        await setDax(page, DATE_AND_QUARTER_QUERY);
        await runQuery(page);
        await expect(page.getByTestId("row-count")).toHaveText("12 rows");

        // By default the quarter is the axis and the date the legend: every column of the query, so the rows in the table draw it.
        await showVisual(page);
        await expect(page.getByTestId("visual-axis")).toHaveText("Quarter");
        await expect(page.getByTestId("visual-legend")).toHaveText("Date");
        await expect(visual(page)).toHaveAttribute("data-source", "result");
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");
        // There is nothing for Refresh to fetch while the table's rows draw the chart.
        await expect(page.getByTestId("visual-refresh")).toBeDisabled();

        // By quarter alone each bar would have three rows. The app does not add them up, and a change of fields sends nothing.
        await pick(page, "legend", "None");
        await expect(visual(page)).toHaveAttribute("data-source", "stale");
        await expect(chart(page)).toHaveCount(0);
        await expect(page.getByTestId("visual-message")).toContainText("has no rows yet");
        await expect(page.getByTestId("visual-refresh-now")).toBeVisible();
        expect((await activeTab(page)).messages).toBe(1);

        await page.getByTestId("visual-refresh").click();
        await expect(visual(page)).toHaveAttribute("data-source", "own");
        await expect(chart(page)).toHaveAttribute("data-categories", '["Q1","Q2","Q3","Q4"]');
        expect(await chart(page).locator("svg path[aria-roledescription='bar']").count()).toBe(4);
        await expect(page.getByTestId("visual-grain")).toHaveText("By Quarter, from the visual's own query: 4 rows.");
        // The table still shows the query's own rows.
        await expect(page.getByTestId("row-count")).toHaveText("12 rows");

        // Another chart type is drawn from the rows the visual has.
        await page.getByRole("button", { name: "Line" }).click();
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");
        expect((await activeTab(page)).messages).toBe(2);

        // Messages lists the visual's run apart from the query's, and recent runs holds the query's alone.
        await page.getByRole("tab", { name: "Messages" }).click();
        await expect(page.getByTestId("message")).toHaveCount(2);
        await expect(page.getByTestId("message").nth(1)).toHaveAttribute("data-source", "visual");
        await expect(page.getByTestId("message").nth(1)).toContainText("4 rows");
        await expect(page.getByTestId("recent-run")).toHaveCount(1);
    });

    test("with Auto refresh on, a change of fields fetches the visual's rows at once, and the choice is kept", async ({ page }) => {
        await openApp(page);
        await setDax(page, DATE_AND_QUARTER_QUERY);
        await runQuery(page);
        await showVisual(page);
        await expect(page.getByTestId("visual-auto-refresh")).toHaveAttribute("aria-pressed", "false");
        await page.getByTestId("visual-auto-refresh").click();
        // Turning it on over a chart the table's rows already draw sends nothing.
        expect((await activeTab(page)).messages).toBe(1);

        await pick(page, "legend", "None");
        await expect(visual(page)).toHaveAttribute("data-source", "own");
        await expect(chart(page)).toHaveAttribute("data-categories", '["Q1","Q2","Q3","Q4"]');
        expect((await activeTab(page)).messages).toBe(2);

        // It is the viewer's setting, not the query's: it is still on after the page is loaded again.
        await page.reload();
        await page.waitForFunction(() => window.__exploreStore?.getState().ready);
        expect(await page.evaluate(() => window.__exploreStore!.getState().layout.visualAutoRefresh)).toBe(true);
    });

    test("a query pasted before the model's metadata has arrived still gets a visual with a query of its own", async ({ page }) => {
        // The metadata is held back, as it is for the first seconds against a real model, and the query is pasted and run meanwhile.
        await openApp(page, "&fixture.metadata=unavailable", { waitForMetadata: false });
        await setDax(page, DATE_AND_QUARTER_QUERY);
        await runQuery(page);
        expect((await activeTab(page)).attached).toBe(false);

        // Then the metadata arrives.
        await page.evaluate(async () => {
            window.__exploreFixture!.metadataUnavailable = false;
            await window.__exploreStore!.getState().loadMetadata(true);
        });
        expect((await activeTab(page)).attached).toBe(true);
        await showVisual(page);
        await pick(page, "legend", "None");
        await expect(visual(page)).toHaveAttribute("data-source", "stale");
        await expect(page.getByTestId("visual-refresh")).toBeEnabled();
    });

    test("Run and turning the Visual on fetch the visual's rows, and its query can be seen and opened as a query", async ({ page }) => {
        await openApp(page);
        await setDax(page, DATE_AND_QUARTER_QUERY);
        // The visual's fields are kept with the query, here with the visual off.
        await page.evaluate(() => window.__exploreStore!.getState().setVisual({ showTable: true, showVisual: false, type: "line", axis: "Date[Quarter]", legend: null, values: ["[Total Sales]"] }));
        await runQuery(page);
        expect((await activeTab(page)).messages).toBe(1);

        // Turning the Visual on asks for it, so its rows are fetched once.
        await showVisual(page);
        await expect(visual(page)).toHaveAttribute("data-source", "own");
        await expect(chart(page)).toHaveAttribute("data-categories", '["Q1","Q2","Q3","Q4"]');
        expect((await activeTab(page)).messages).toBe(2);

        // With the visual on, Run fetches the table's rows and then the visual's.
        await page.getByTestId("run-button").click();
        await expect.poll(async () => (await activeTab(page)).messages).toBe(4);
        await expect(visual(page)).toHaveAttribute("data-source", "own");
        await expect(page.getByTestId("row-count")).toHaveText("12 rows");

        await page.getByTestId("visual-view-query").click();
        await expect(page.getByTestId("visual-query-dax")).toContainText("'Date'[Quarter]");
        await expect(page.getByTestId("visual-query-dax")).not.toContainText("'Date'[Date]");

        await page.getByTestId("visual-open-query").click();
        const opened = await activeTab(page);
        expect(opened.dax).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Date'[Quarter],\n    \"Total Sales\", [Total Sales]\n)\nORDER BY 'Date'[Quarter] ASC");
        expect(opened.attached).toBe(true);
        expect(opened.messages).toBe(0);
    });

    test("a hand-written query more detailed than the chart is not drawn, and nothing is asked of the model", async ({ page }) => {
        // With no metadata nothing attaches to the builder, so this is the same text as a query written by hand.
        await openApp(page, "&fixture.metadata=unavailable", { waitForMetadata: false });
        await setDax(page, DATE_AND_QUARTER_QUERY);
        await runQuery(page);
        expect((await activeTab(page)).attached).toBe(false);

        await showVisual(page);
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");

        await pick(page, "legend", "None");
        await expect(visual(page)).toHaveAttribute("data-source", "result");
        await expect(chart(page)).toHaveCount(0);
        await expect(page.getByTestId("visual-message")).toContainText("Quarter");
        await expect(page.getByTestId("visual-message")).toContainText("Date");
        await expect(page.getByTestId("visual-own")).toHaveCount(0);
        expect((await activeTab(page)).messages).toBe(1);
    });

    test("maps the fields by default and keeps changes with the query", async ({ page }) => {
        await runRecorded(page);
        // Nothing is stored until the viewer changes something.
        expect((await activeTab(page)).visual).toBeNull();

        await showVisual(page);
        await expect(page.getByTestId("visual-axis")).toHaveAttribute("data-value", "Date[Year]");
        await expect(page.getByTestId("visual-legend")).toHaveAttribute("data-value", "Product[Category]");
        await expect(page.getByTestId("visual-values")).toHaveAttribute("data-value", "[Total Sales]|[Margin %]");
        expect((await activeTab(page)).visual).toEqual({ showTable: true, showVisual: true, type: "stackedColumn", axis: "Date[Year]", legend: "Product[Category]", values: ["[Total Sales]", "[Margin %]"] });

        // Taking the legend's column for the axis leaves no legend; the year then goes where the category was.
        await pick(page, "axis", "Category");
        await expect(page.getByTestId("visual-legend")).toHaveText("None");
        await pick(page, "legend", "Year");

        await page.getByTestId("visual-values").click();
        await page.getByTestId("visual-values-menu").getByRole("checkbox", { name: "Margin %" }).uncheck();
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Line" }).click();
        await expect(chart(page)).toHaveAttribute("data-rendered", "true");
        await expect(chart(page)).toHaveAttribute("data-series", "[2026,2025]");

        expect((await activeTab(page)).visual).toMatchObject({ type: "line", axis: "Product[Category]", legend: "Date[Year]", values: ["[Total Sales]"] });
    });
});
