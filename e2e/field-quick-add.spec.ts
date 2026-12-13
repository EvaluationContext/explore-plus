import { expect, test, type Page } from "@playwright/test";
import { currentDax, HAND_WRITTEN_QUERY, openApp, setDax } from "./helpers";

const READ_ONLY = "This is an earlier version, shown read-only.";
const HAND_EDITED = "The DAX was edited by hand, so the builder cannot change this query.";
const MEASURE_COMMANDS = ["Add to builder", "Add to DAX query", "Define measure", "Define dependent measures", "Define and expand measure"];

const menu = (page: Page) => page.getByTestId("field-menu");
const menuItems = (page: Page) => menu(page).getByRole("menuitem");
/** The fields in the builder's output, read from the store. */
function builderItems(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tab = state.tabsByModel[state.selectedModelId!].find((one) => one.id === state.activeTabByModel[state.selectedModelId!])!;
        return (tab.content.builder?.items ?? []).map((item) => item.name);
    });
}

/** The names of the measures the active query defines, read from the builder. */
function definedMeasures(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tab = state.tabsByModel[state.selectedModelId!].find((one) => one.id === state.activeTabByModel[state.selectedModelId!])!;
        return (tab.content.builder?.measures ?? []).map((measure) => measure.name);
    });
}

function dataField(page: Page, id: string) {
    return page.getByTestId("region-data").getByTestId(`field-${id}`);
}

async function expand(page: Page, table: string) {
    await page.getByTestId(`table-${table}`).click();
    await expect(page.getByTestId(`table-${table}`)).toHaveAttribute("aria-expanded", "true");
}

/** Waits for the code editor, and puts its cursor at the end of the query. */
async function cursorAtEnd(page: Page) {
    await expect(page.getByTestId("dax-editor")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await page.locator(".monaco-editor .view-lines").click();
    await page.keyboard.press("Control+End");
}

/** Opens the active query as a read-only preview of an earlier version, as Version history does. */
async function previewAsVersion(page: Page) {
    await page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const content = state.tabsByModel[state.selectedModelId!][0].content;
        const now = new Date().toISOString();
        state.previewVersion({ id: "q", modelId: state.selectedModelId!, name: "Saved", description: "", content, savedAt: now }, { id: "v", queryId: "q", content, savedAt: now });
    });
}

test.describe("in the Data pane", () => {
    test("a double-click adds a field to the builder, never removes it, and goes into the DAX at the cursor once the query is DAX only", async ({ page }) => {
        await openApp(page);
        await expand(page, "Product");
        await expand(page, "Sales");

        await dataField(page, "Product[Category]").getByText("Category").dblclick();
        await expect.poll(() => builderItems(page)).toEqual(["Category"]);
        await expect(page.getByTestId("item-Product[Category]")).toBeVisible();
        await dataField(page, "Product[Category]").getByText("Category").dblclick();
        await expect.poll(() => builderItems(page)).toEqual(["Category"]);

        await setDax(page, `${HAND_WRITTEN_QUERY}\n`);
        await cursorAtEnd(page);
        await dataField(page, "[Total Sales]").getByText("Total Sales").dblclick();
        await expect.poll(() => currentDax(page)).toBe(`${HAND_WRITTEN_QUERY}\n[Total Sales]`);
    });

    test("a measure's menu offers the two adds and the three Define commands, and a column's only the adds", async ({ page }) => {
        await openApp(page);
        await expand(page, "Sales");
        await dataField(page, "[Margin %]").click({ button: "right" });
        await expect(menuItems(page)).toHaveText(MEASURE_COMMANDS.map((label) => new RegExp(label)));
        await expect(menuItems(page).and(page.locator('[aria-disabled="true"]'))).toHaveCount(0);

        await page.getByTestId("field-menu-dependents").click();
        await expect(menu(page)).toHaveCount(0);
        // The measure and those it refers to, without the list of measures the ribbon asks from.
        await expect.poll(() => definedMeasures(page)).toEqual(expect.arrayContaining(["Margin %", "Margin", "Total Sales"]));
        await expect(page.getByTestId("define-measures")).toHaveCount(0);

        await dataField(page, "Sales[Quantity]").click({ button: "right" });
        await expect(menuItems(page)).toHaveText([/^Add to builder/, /^Add to DAX query/]);
    });

    test("Add to builder is off in a DAX-only query, and Add to DAX query shows the editor when it is off", async ({ page }) => {
        await openApp(page);
        await setDax(page, `${HAND_WRITTEN_QUERY}\n`);
        await page.getByTestId("view-toggle-dax").click();
        await expect(page.getByTestId("dax-editor")).toHaveCount(0);
        await expand(page, "Sales");

        await dataField(page, "[Total Sales]").click({ button: "right" });
        await expect(page.getByTestId("field-menu-builder")).toHaveAttribute("aria-disabled", "true");
        await expect(page.getByTestId("field-menu-builder")).toContainText(HAND_EDITED);
        await page.getByTestId("field-menu-dax").click();

        await expect(page.getByTestId("dax-editor")).toBeVisible();
        await expect.poll(() => currentDax(page)).toContain("[Total Sales]");
    });

    test("the menu opens from the keyboard on the tick box, moves with the arrows and closes back to it", async ({ page }) => {
        await openApp(page);
        await expand(page, "Sales");
        const tick = dataField(page, "[Total Sales]").getByRole("checkbox");
        await tick.focus();

        await page.keyboard.press("Shift+F10");
        await expect(page.getByTestId("field-menu-builder")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(page.getByTestId("field-menu-dax")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        await expect(tick).toBeFocused();
    });

    test("on a read-only version a double-click changes nothing and every command says why it is off", async ({ page }) => {
        await openApp(page);
        await setDax(page, HAND_WRITTEN_QUERY);
        await previewAsVersion(page);
        await expand(page, "Sales");

        await dataField(page, "[Total Sales]").getByText("Total Sales").dblclick();
        await expect.poll(() => currentDax(page)).toBe(HAND_WRITTEN_QUERY);

        await dataField(page, "[Total Sales]").click({ button: "right" });
        await expect(menuItems(page)).toHaveCount(5);
        for (const item of await menuItems(page).all()) {
            await expect(item).toHaveAttribute("aria-disabled", "true");
            await expect(item).toContainText(READ_ONLY);
        }
    });
});

test.describe("in the model view", () => {
    const cardField = (page: Page, id: string) => page.getByTestId("model-field").and(page.locator(`[data-field="${id}"]`));

    async function showExpandedDiagram(page: Page) {
        await page.getByTestId("view-toggle-model").click();
        await expect(page.getByTestId("view-model")).toBeVisible();
        await page.getByTestId("model-card").first().getByTestId("model-card-menu-button").click();
        await page.getByTestId("model-card-menu-expand-all").click();
        await page.getByTestId("model-fit").click();
    }

    test("a double-click adds a field to the builder, a hidden one too, and its menu opens from a right-click or the keyboard", async ({ page }) => {
        await openApp(page);
        await showExpandedDiagram(page);

        await cardField(page, "Product[Category]").dblclick();
        await expect(page.getByTestId("item-Product[Category]")).toBeVisible();
        await cardField(page, "Sales[UnitPrice]").dblclick();
        await expect(page.getByTestId("item-Sales[UnitPrice]")).toBeVisible();

        await cardField(page, "[Margin %]").click({ button: "right" });
        await expect(menuItems(page)).toHaveText(MEASURE_COMMANDS.map((label) => new RegExp(label)));
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);

        await cardField(page, "[Margin %]").focus();
        await page.keyboard.press("Shift+F10");
        await expect(page.getByTestId("field-menu-builder")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(cardField(page, "[Margin %]")).toBeFocused();
    });
});
