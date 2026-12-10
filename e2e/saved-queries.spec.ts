import { expect, test, type Page } from "@playwright/test";
import { HAND_WRITTEN_QUERY, openApp, RECORDED_QUERY, runQuery, selectModel, setDax } from "./helpers";

const SAVED_TODAY = String.raw`Saved today \d\d:\d\d`;

/** The row of a saved query in the Queries pane, by its exact name. */
function row(page: Page, name: string) {
    return page.getByTestId("saved-query").filter({ has: page.getByText(name, { exact: true }) });
}

/** The whole tab of an open query. Found by text: an open dialog hides the page from role-based locators. */
function tabItem(page: Page, name: string) {
    return page.getByTestId("query-tab").filter({ has: page.getByText(name, { exact: true }) });
}

async function expectTabs(page: Page, names: (string | RegExp)[]) {
    await expect(page.getByTestId("query-tab")).toHaveText(names);
}

/** The active tab's query, read from the store so it does not depend on which views are mounted. */
function activeTab(page: Page) {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tab = state.tabsByModel[state.selectedModelId!].find((t) => t.id === state.activeTabByModel[state.selectedModelId!])!;
        return { name: tab.name, savedQueryId: tab.savedQueryId, readOnly: tab.readOnly, content: tab.content };
    });
}

/** Saves the active query through the Save button and its name dialog. */
async function saveAs(page: Page, name: string, description = "") {
    await page.getByTestId("save-button").click();
    await page.getByTestId("save-name").fill(name);
    if (description) await page.getByTestId("save-description").fill(description);
    await page.getByTestId("save-confirm").click();
    await expect(page.getByTestId("save-dialog")).toHaveCount(0);
    await expect(row(page, name)).toBeVisible();
}

/** Sets the DAX and saves the active query as new, for tests whose subject is something other than saving. */
async function saveNew(page: Page, name: string, dax: string, description = "") {
    await setDax(page, dax);
    await saveAs(page, name, description);
}

/** Changes the active saved query's DAX and saves over it through the store, which is what the Save button does. */
async function saveOver(page: Page, dax: string) {
    await page.evaluate(async (text) => {
        const store = window.__exploreStore!;
        store.getState().setDax(text);
        await store.getState().saveActive();
    }, dax);
}

/** What localStorage holds for a saved query: the query row and the DAX of each of its versions, oldest first. */
function stored(page: Page, name: string) {
    return page.evaluate((queryName) => {
        const read = (table: string) => JSON.parse(window.localStorage.getItem(`explore+/${table}`) ?? "[]") as { id: string; queryId: string; name: string; savedAt: string; description: string; content: { dax: string } }[];
        const query = read("queries").find((q) => q.name === queryName) ?? null;
        const versions = query ? read("versions").filter((v) => v.queryId === query.id).map((v) => v.content.dax) : [];
        return { query, versions };
    }, name);
}

async function openMenu(page: Page, name: string) {
    await row(page, name).getByTestId("saved-query-more").click();
    await expect(page.getByTestId("query-menu")).toBeVisible();
}

async function openVersionHistory(page: Page, name: string) {
    await openMenu(page, name);
    await page.getByTestId("query-menu-versions").click();
    await expect(page.getByTestId("version-history")).toBeVisible();
    // The earlier versions load after the flyout opens.
    await expect(page.getByTestId("version-history")).not.toContainText("Loading");
}

/** Points at a saved query until its card opens. The pointer starts elsewhere, so the row is entered afresh. */
async function hoverCard(page: Page, name: string) {
    await page.getByTestId("status-model").hover();
    await row(page, name).hover();
    const card = page.getByTestId("query-card");
    await expect(card.locator("b")).toHaveText(name);
    return card;
}

test.describe("saving", () => {
    test("saving a new query asks for a name, lists it under Saved queries and names its tab", async ({ page }) => {
        await openApp(page);
        // There is nothing to save yet.
        await expect(page.getByTestId("save-button")).toBeDisabled();
        await expect(page.getByTestId("saved-empty")).toBeVisible();
        await setDax(page, RECORDED_QUERY);
        await page.getByTestId("save-button").click();

        await expect(page.getByTestId("save-dialog")).toBeVisible();
        // A placeholder name such as "Query 1" is not offered as the query's name.
        await expect(page.getByTestId("save-name")).toHaveValue("");
        // Nothing is saved without a name, and spaces are not a name.
        await page.getByTestId("save-name").fill("   ");
        await page.getByTestId("save-name").press("Enter");
        await expect(page.getByTestId("save-dialog")).toContainText("A name is required.");
        expect(await page.evaluate(() => window.localStorage.getItem("explore+/queries"))).toBeNull();

        await page.getByTestId("save-name").fill("Margin by category");
        await page.getByTestId("save-description").fill("Sales and margin % by category.");
        await page.getByTestId("save-confirm").click();
        await expect(page.getByTestId("save-dialog")).toHaveCount(0);

        await expect(page.getByTestId("saved-empty")).toHaveCount(0);
        await expect(page.getByTestId("saved-query")).toHaveCount(1);
        await expect(row(page, "Margin by category")).toHaveAttribute("data-selected", "true");
        await expectTabs(page, ["Margin by category"]);
        await expect(tabItem(page, "Margin by category")).toHaveAttribute("data-dirty", "false");
        await expect(page.getByTestId("save-button")).toBeDisabled();

        const saved = await stored(page, "Margin by category");
        expect(saved.query).toMatchObject({ modelId: "retailSales", description: "Sales and margin % by category.", content: { dax: RECORDED_QUERY } });
        expect(saved.versions).toEqual([]);
    });

    test("Ctrl+S in the editor saves, and focus goes back to the editor afterwards", async ({ page }) => {
        await openApp(page);
        await expect(page.getByTestId("dax-editor")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
        await setDax(page, HAND_WRITTEN_QUERY);
        await page.locator(".monaco-editor .view-lines").click();

        await page.keyboard.press("Control+s");
        await page.getByTestId("save-name").fill("Top sales");
        await page.getByTestId("save-name").press("Enter");
        await expect(row(page, "Top sales")).toBeVisible();
        // Typing carries on in the query, not in the page behind the dialog.
        await expect(page.locator(".monaco-editor textarea, .monaco-editor .native-edit-context").first()).toBeFocused();
    });

    test("a failed save is reported and leaves the query unsaved", async ({ page }) => {
        await openApp(page);
        await setDax(page, HAND_WRITTEN_QUERY);
        // The next write of the saved queries fails once, as a full or blocked storage would.
        const failNextWrite = (table: string) => page.evaluate((key) => {
            const original = Storage.prototype.setItem;
            Storage.prototype.setItem = function (this: Storage, k: string, v: string) {
                if (k !== key) return original.call(this, k, v);
                Storage.prototype.setItem = original;
                throw new Error("The storage is full.");
            };
        }, `explore+/${table}`);

        await failNextWrite("queries");
        await page.getByTestId("save-button").click();
        await page.getByTestId("save-name").fill("Top sales");
        await page.getByTestId("save-confirm").click();
        // The dialog stays open with the name in it, and says what went wrong.
        await expect(page.getByTestId("save-error")).toHaveText("The storage is full.");
        await expect(page.getByTestId("save-name")).toHaveValue("Top sales");
        await expect(page.getByTestId("app-notice")).toHaveAttribute("data-kind", "error");
        await expect(page.getByTestId("app-notice")).toContainText('"Top sales" was not saved: The storage is full.');
        await expect(page.getByTestId("saved-query")).toHaveCount(0);

        // Trying again works and clears the report.
        await page.getByTestId("save-confirm").click();
        await expect(row(page, "Top sales")).toBeVisible();
        await expect(page.getByTestId("app-notice")).toHaveCount(0);

        // The same for saving over: the tab stays marked, and nothing is lost.
        await setDax(page, "EVALUATE TOPN ( 20, Sales )");
        await failNextWrite("queries");
        await page.getByTestId("save-button").click();
        await expect(page.getByTestId("app-notice")).toContainText('"Top sales" was not saved: The storage is full.');
        await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "true");
        expect((await stored(page, "Top sales")).query!.content.dax).toBe(HAND_WRITTEN_QUERY);

        await page.getByTestId("save-button").click();
        await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "false");
        await expect(page.getByTestId("app-notice")).toHaveCount(0);
        expect((await stored(page, "Top sales")).query!.content.dax).toBe("EVALUATE TOPN ( 20, Sales )");
    });

    test("reopening a saved builder query in a fresh page load restores the builder, DAX, row limit and visual", async ({ page }) => {
        await openApp(page);
        await page.evaluate((dax) => {
            const state = window.__exploreStore!.getState();
            state.setDax(dax);
            state.setRowLimit(25);
            state.setVisual({ showTable: true, showVisual: true, type: "bar", axis: "Product[Category]", legend: "Date[Year]", values: ["[Total Sales]"] });
        }, RECORDED_QUERY);
        const before = (await activeTab(page)).content;
        // The recorded query is one the builder generates, so it is saved as a builder query with the builder's state.
        expect(before.attached).toBe(true);
        expect(before.builder!.items.length).toBeGreaterThan(0);
        await saveAs(page, "Margin by category");

        await openApp(page);
        await expectTabs(page, ["Query 1"]);
        await row(page, "Margin by category").getByTestId("saved-query-open").click();

        await expectTabs(page, ["Query 1", "Margin by category"]);
        await expect(tabItem(page, "Margin by category")).toHaveAttribute("data-active", "true");
        await expect(tabItem(page, "Margin by category")).toHaveAttribute("data-dirty", "false");
        const after = await activeTab(page);
        expect(after.content).toEqual(before);
        expect(after.content.visual).toEqual({ showTable: true, showVisual: true, type: "bar", axis: "Product[Category]", legend: "Date[Year]", values: ["[Total Sales]"] });
        // And on screen: the builder shows the query's fields, and the row limit is the saved one.
        await expect(page.getByTestId("row-limit")).toHaveValue("25");
        await expect(page.getByTestId("well-items").locator("li")).toHaveCount(before.builder!.items.length);
        await expect(page.getByTestId("item-Product[Category]")).toBeVisible();
    });

    test("opening a saved query goes to its tab when it is already open, and marks the one in front", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "First", HAND_WRITTEN_QUERY);
        await page.getByRole("button", { name: "New query" }).click();
        await saveNew(page, "Second", "EVALUATE Product");
        await expectTabs(page, ["First", "Second"]);
        await expect(row(page, "Second")).toHaveAttribute("data-selected", "true");
        await expect(row(page, "First")).toHaveAttribute("data-selected", "false");

        await row(page, "First").getByTestId("saved-query-open").click();
        await expectTabs(page, ["First", "Second"]);
        await expect(tabItem(page, "First")).toHaveAttribute("data-active", "true");
        await expect(row(page, "First")).toHaveAttribute("data-selected", "true");
        await expect(row(page, "Second")).toHaveAttribute("data-selected", "false");

        // Closed, it opens again in a new tab with what was saved.
        await tabItem(page, "First").getByTestId("tab-close").click();
        await expectTabs(page, ["Second"]);
        await row(page, "First").getByTestId("saved-query-open").click();
        await expectTabs(page, ["Second", "First"]);
        expect((await activeTab(page)).content.dax).toBe(HAND_WRITTEN_QUERY);
    });

    test("saved queries and recent runs are listed for the selected model only", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Retail query", RECORDED_QUERY);
        await runQuery(page);
        await expect(page.getByTestId("recent-run")).toHaveCount(1);

        await selectModel(page, "financePnl", "Finance P&L");
        await expect(page.getByTestId("saved-empty")).toBeVisible();
        await expect(page.getByTestId("runs-empty")).toBeVisible();
        await saveNew(page, "Finance query", "EVALUATE Accounts");
        await expect(page.getByTestId("saved-query")).toHaveText([/Finance query/]);

        await selectModel(page, "retailSales", "Retail Sales");
        await expect(page.getByTestId("saved-query")).toHaveText([/Retail query/]);
        await expect(page.getByTestId("recent-run")).toHaveCount(1);
    });
});

test.describe("hover card", () => {
    test("shows the description, type, last saved time and number of earlier versions, for the pointer and for keyboard focus", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Margin by category", RECORDED_QUERY, "Sales and margin % by product category.");

        let card = await hoverCard(page, "Margin by category");
        await expect(card.locator("b")).toHaveText("Margin by category");
        await expect(card.getByTestId("query-card-description")).toHaveText("Sales and margin % by product category.");
        await expect(card.getByTestId("query-card-details")).toHaveText(new RegExp(`^Builder query\\. ${SAVED_TODAY}\\. No earlier versions\\.$`));

        // The count is read when the card opens, so it follows the saves.
        await saveOver(page, HAND_WRITTEN_QUERY);
        card = await hoverCard(page, "Margin by category");
        await expect(card.getByTestId("query-card-details")).toHaveText(new RegExp(`^DAX only\\. ${SAVED_TODAY}\\. 1 earlier version\\.$`));
        await saveOver(page, "EVALUATE Product");
        card = await hoverCard(page, "Margin by category");
        await expect(card.getByTestId("query-card-details")).toContainText("2 earlier versions.");

        // The card goes when the pointer leaves the row.
        await page.getByTestId("status-model").hover();
        await expect(page.getByTestId("query-card")).toHaveCount(0);

        // It opens for keyboard focus too, and describes the row.
        await page.getByRole("button", { name: "Saved queries" }).focus();
        await page.keyboard.press("Tab");
        const open = row(page, "Margin by category").getByTestId("saved-query-open");
        await expect(open).toBeFocused();
        await expect(page.getByTestId("query-card")).toContainText("Sales and margin % by product category.");
        await expect(open).toHaveAccessibleDescription(/Sales and margin % by product category\./);
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("query-card")).toHaveCount(0);
    });
});

test.describe("row menu", () => {
    test("opens from the button, on right-click and from the keyboard", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", HAND_WRITTEN_QUERY);
        const menu = page.getByTestId("query-menu");

        await openMenu(page, "Top sales");
        await expect(menu.getByRole("menuitem")).toHaveText(["Go to its open tab", /^Rename/, "Edit description", "Version history", "Duplicate", "Delete"]);
        // The card would cover the menu, so it stays away while the menu is open.
        await expect(page.getByTestId("query-card")).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(row(page, "Top sales").getByTestId("saved-query-more")).toBeFocused();

        await row(page, "Top sales").click({ button: "right" });
        await expect(menu).toBeVisible();
        await page.getByTestId("status-model").click();
        await expect(menu).toHaveCount(0);

        // Keyboard: Enter on the button opens it with the first item focused; the arrows move through the items.
        await row(page, "Top sales").getByTestId("saved-query-more").focus();
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("query-menu-open")).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(page.getByTestId("query-menu-rename")).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("ArrowUp");
        await expect(page.getByTestId("query-menu-delete")).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("delete-dialog")).toBeVisible();
    });

    test("renaming, from the menu or with F2, changes the list entry and the open tab's name, and adds no version", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Old name", HAND_WRITTEN_QUERY);
        await saveOver(page, "EVALUATE Product");
        const before = await stored(page, "Old name");
        expect(before.versions).toEqual([HAND_WRITTEN_QUERY]);

        await openMenu(page, "Old name");
        await page.getByTestId("query-menu-rename").click();
        await expect(page.getByTestId("rename-name")).toHaveValue("Old name");

        // A blank name is rejected and nothing changes.
        await page.getByTestId("rename-name").fill("  ");
        await page.getByTestId("rename-confirm").click();
        await expect(page.getByTestId("rename-dialog")).toContainText("A name is required.");
        expect((await stored(page, "Old name")).query).not.toBeNull();

        await page.getByTestId("rename-name").fill("New name");
        await page.getByTestId("rename-confirm").click();
        await expect(page.getByTestId("rename-dialog")).toHaveCount(0);

        await expect(page.getByTestId("saved-query")).toHaveText([/New name/]);
        await expectTabs(page, ["New name"]);
        await expect(tabItem(page, "New name")).toHaveAttribute("data-dirty", "false");
        const after = await stored(page, "New name");
        expect(after.versions).toEqual(before.versions);
        expect(after.query!.id).toBe(before.query!.id);
        expect(after.query!.savedAt).toBe(before.query!.savedAt);

        // F2 on a focused query renames it too, and focus returns to it.
        await row(page, "New name").getByTestId("saved-query-open").focus();
        await page.keyboard.press("F2");
        await page.getByTestId("rename-name").fill("Newer name");
        await page.getByTestId("rename-name").press("Enter");
        await expect(row(page, "Newer name")).toBeVisible();
        await expect(row(page, "New name")).toHaveCount(0);
        await expect(row(page, "Newer name").getByTestId("saved-query-open")).toBeFocused();
    });

    test("the description can be edited, and that adds no version", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", HAND_WRITTEN_QUERY, "First words.");
        const before = await stored(page, "Top sales");

        await openMenu(page, "Top sales");
        await page.getByTestId("query-menu-describe").click();
        await expect(page.getByTestId("describe-description")).toHaveValue("First words.");
        await page.getByTestId("describe-description").fill("The ten best sales.");
        await page.getByTestId("describe-confirm").click();
        await expect(page.getByTestId("describe-dialog")).toHaveCount(0);

        const card = await hoverCard(page, "Top sales");
        await expect(card.getByTestId("query-card-description")).toHaveText("The ten best sales.");
        await expect(card.getByTestId("query-card-details")).toContainText("No earlier versions.");
        const after = await stored(page, "Top sales");
        expect(after.query!.description).toBe("The ten best sales.");
        expect(after.query!.savedAt).toBe(before.query!.savedAt);
        expect(after.versions).toEqual([]);

        // Emptying it brings back "No description."
        await openMenu(page, "Top sales");
        await page.getByTestId("query-menu-describe").click();
        await page.getByTestId("describe-description").fill("");
        await page.getByTestId("describe-confirm").click();
        await expect((await hoverCard(page, "Top sales")).getByTestId("query-card-description")).toHaveText("No description.");
    });

    test("duplicating creates a copy with the same query and no versions", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", HAND_WRITTEN_QUERY, "The ten best sales.");
        await saveOver(page, "EVALUATE TOPN ( 20, Sales )");

        await openMenu(page, "Top sales");
        await page.getByTestId("query-menu-duplicate").click();
        await expect(page.getByTestId("saved-query")).toHaveText([/^Top sales/, /^Top sales copy/]);

        const original = await stored(page, "Top sales");
        const copy = await stored(page, "Top sales copy");
        expect(copy.query!.id).not.toBe(original.query!.id);
        expect(copy.query!.content).toEqual(original.query!.content);
        expect(copy.query!.description).toBe("The ten best sales.");
        expect(copy.versions).toEqual([]);
        expect(original.versions).toEqual([HAND_WRITTEN_QUERY]);
        await expect((await hoverCard(page, "Top sales copy")).getByTestId("query-card-details")).toContainText("No earlier versions.");
        // The copy is not opened; the original stays in its tab.
        await expectTabs(page, ["Top sales"]);
    });

    test("deleting asks first, then removes the query and its versions and leaves its tab as an unsaved query", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", HAND_WRITTEN_QUERY);
        await saveOver(page, "EVALUATE TOPN ( 20, Sales )");
        await page.getByRole("button", { name: "New query" }).click();
        await saveNew(page, "Keep me", "EVALUATE Product");

        await openMenu(page, "Top sales");
        await page.getByTestId("query-menu-delete").click();
        await expect(page.getByTestId("delete-dialog")).toContainText('Delete "Top sales"?');
        await expect(page.getByTestId("delete-dialog")).toContainText("The query and its earlier versions are deleted.");
        await page.getByTestId("delete-cancel").click();
        await expect(row(page, "Top sales")).toBeVisible();

        await openMenu(page, "Top sales");
        await page.getByTestId("query-menu-delete").click();
        await page.getByTestId("delete-confirm").click();
        await expect(page.getByTestId("delete-dialog")).toHaveCount(0);
        await expect(page.getByTestId("saved-query")).toHaveText([/Keep me/]);
        expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem("explore+/versions") ?? "[]"))).toEqual([]);

        // The tab is still there with its DAX, now a query that has not been saved.
        await expectTabs(page, ["Top sales", "Keep me"]);
        await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "true");
        await tabItem(page, "Top sales").getByRole("tab").click();
        const tab = await activeTab(page);
        expect(tab.savedQueryId).toBeNull();
        expect(tab.content.dax).toBe("EVALUATE TOPN ( 20, Sales )");
        // Saving it asks for a name again, offering the one it had.
        await page.getByTestId("save-button").click();
        await expect(page.getByTestId("save-name")).toHaveValue("Top sales");
    });
});

test.describe("versions", () => {
    test("saving over a query adds the state it replaced to the version history", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", RECORDED_QUERY);
        await openVersionHistory(page, "Top sales");
        await expect(page.getByTestId("version")).toHaveCount(1);
        await expect(page.getByTestId("version").first()).toHaveAttribute("data-current", "true");
        await expect(page.getByTestId("versions-empty")).toBeVisible();
        await expect(page.getByTestId("version-history")).toContainText("Saving over a query keeps the five before it.");
        await page.keyboard.press("Escape");

        // Saving a saved query does not ask for anything.
        await setDax(page, HAND_WRITTEN_QUERY);
        await page.getByTestId("save-button").click();
        await expect(page.getByTestId("save-dialog")).toHaveCount(0);
        await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "false");

        await openVersionHistory(page, "Top sales");
        const versions = page.getByTestId("version");
        await expect(versions).toHaveCount(2);
        // The current state is DAX only; the one before it was a builder query, with the time it was saved.
        await expect(versions.nth(0)).toHaveText(/^Today \d\d:\d\dDAX onlyCurrent$/);
        await expect(versions.nth(1)).toHaveText(/^Today \d\d:\d\dBuilder queryPreviewRestore$/);
        expect((await stored(page, "Top sales")).versions).toEqual([RECORDED_QUERY]);
    });

    test("previewing a version opens it read-only in its own tab and leaves the saved query unchanged", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", HAND_WRITTEN_QUERY);
        await saveOver(page, "EVALUATE TOPN ( 20, Sales )");
        const before = await stored(page, "Top sales");

        await openVersionHistory(page, "Top sales");
        await page.getByTestId("version-preview").click();
        await expect(page.getByTestId("query-menu")).toHaveCount(0);

        await expectTabs(page, ["Top sales", /^Top sales \(.+\)$/]);
        const preview = page.getByTestId("query-tab").nth(1);
        await expect(preview).toHaveAttribute("data-active", "true");
        await expect(preview).toHaveAttribute("data-readonly", "true");
        await expect(preview).toHaveAttribute("data-dirty", "false");
        await expect(preview.getByRole("tab")).toHaveAccessibleDescription("Read-only preview of an earlier version");
        await expect(tabItem(page, "Top sales")).toHaveAttribute("data-readonly", "false");

        const tab = await activeTab(page);
        expect(tab.readOnly).toBe(true);
        expect(tab.content.dax).toBe(HAND_WRITTEN_QUERY);
        // It cannot be edited or saved.
        await expect(page.getByTestId("row-limit")).toBeDisabled();
        await expect(page.getByTestId("save-button")).toBeDisabled();
        await setDax(page, "EVALUATE Product");
        expect((await activeTab(page)).content.dax).toBe(HAND_WRITTEN_QUERY);
        // The preview is not the saved query being open, so the list does not mark it.
        await expect(row(page, "Top sales")).toHaveAttribute("data-selected", "false");

        expect(await stored(page, "Top sales")).toEqual(before);
        // A preview closes without asking.
        await preview.getByTestId("tab-close").click();
        await expectTabs(page, ["Top sales"]);
        expect((await activeTab(page)).content.dax).toBe("EVALUATE TOPN ( 20, Sales )");
    });

    test("restoring a version asks first, makes it current and keeps the state it replaced", async ({ page }) => {
        await openApp(page);
        await saveNew(page, "Top sales", RECORDED_QUERY);
        await saveOver(page, HAND_WRITTEN_QUERY);
        // An edit that has not been saved, which the restore will replace.
        await setDax(page, "EVALUATE TOPN ( 30, Sales )");

        await openVersionHistory(page, "Top sales");
        await page.getByTestId("version-restore").click();
        // A short confirmation, in place, which warns about the unsaved edit.
        await expect(page.getByTestId("version").nth(1)).toContainText("Make this the current version?");
        await expect(page.getByTestId("version").nth(1)).toContainText("Unsaved changes in its open tab will be replaced.");
        await page.getByTestId("version-restore-cancel").click();
        expect((await stored(page, "Top sales")).query!.content.dax).toBe(HAND_WRITTEN_QUERY);

        await page.getByTestId("version-restore").click();
        await page.getByTestId("version-restore-confirm").click();
        await expect(page.getByTestId("version-outcome")).toContainText("Restored the version saved today");

        // The list refreshes: the restored state is current, and what it replaced is the newest earlier version.
        const versions = page.getByTestId("version");
        await expect(versions).toHaveCount(3);
        await expect(versions.nth(0)).toContainText("Builder query");
        await expect(versions.nth(0)).toContainText("Current");
        await expect(versions.nth(1)).toContainText("DAX only");
        await expect(versions.nth(2)).toContainText("Builder query");

        const saved = await stored(page, "Top sales");
        expect(saved.query!.content.dax).toBe(RECORDED_QUERY);
        expect(saved.versions).toEqual([RECORDED_QUERY, HAND_WRITTEN_QUERY]);
        // The query's open tab shows the restored state, with nothing left to save.
        await page.keyboard.press("Escape");
        expect((await activeTab(page)).content.dax).toBe(RECORDED_QUERY);
        await expect(tabItem(page, "Top sales")).toHaveAttribute("data-dirty", "false");
        await expect(row(page, "Top sales")).toHaveAttribute("data-kind", "builder");
    });
});

test.describe("recent runs", () => {
    test("each run appears at the top with its time and its rows and duration, or its failure", async ({ page }) => {
        await openApp(page);
        await expect(page.getByTestId("runs-empty")).toBeVisible();

        await setDax(page, RECORDED_QUERY);
        await runQuery(page);
        const runs = page.getByTestId("recent-run");
        await expect(runs).toHaveCount(1);
        await expect(runs.first()).toHaveAttribute("data-status", "success");
        await expect(runs.first().getByTestId("recent-run-title")).toHaveText(/^\d\d:\d\d Query 1$/);
        await expect(runs.first().getByTestId("recent-run-summary")).toHaveText(/^10 rows, [\d,]+ ms$/);

        // The newest run is listed first, under the query's name at the time.
        await saveAs(page, "Margin by category");
        await page.getByTestId("row-limit").fill("3");
        await runQuery(page);
        await expect(runs).toHaveCount(2);
        await expect(runs.nth(0).getByTestId("recent-run-title")).toHaveText(/^\d\d:\d\d Margin by category$/);
        await expect(runs.nth(0).getByTestId("recent-run-summary")).toHaveText(/^3 rows, [\d,]+ ms$/);
        await expect(runs.nth(1).getByTestId("recent-run-title")).toHaveText(/^\d\d:\d\d Query 1$/);

        // A failed run is listed too, marked as failed with the message the run reported.
        await page.evaluate(() => { window.__exploreFixture!.failNext = "network"; });
        await runQuery(page);
        await expect(runs).toHaveCount(3);
        await expect(runs.first()).toHaveAttribute("data-status", "failed");
        const lastMessage = () => page.evaluate(() => {
            const state = window.__exploreStore!.getState();
            const tab = state.tabsByModel[state.selectedModelId!].find((t) => t.id === state.activeTabByModel[state.selectedModelId!])!;
            return tab.messages.at(-1)!;
        });
        await expect.poll(async () => (await lastMessage()).kind).toBe("network");
        await expect(runs.first().getByTestId("recent-run-summary")).toHaveText(`Failed: ${(await lastMessage()).text}`);
    });

    test("opening a run opens a new tab containing the DAX exactly as it ran", async ({ page }) => {
        await openApp(page);
        // Spacing and a comment that only the text that ran would carry.
        const ran = `// as it ran\n${RECORDED_QUERY}\n\n`;
        await setDax(page, ran);
        await runQuery(page);
        await setDax(page, HAND_WRITTEN_QUERY);

        await page.getByTestId("recent-run").first().click();
        await expectTabs(page, ["Query 1", "Query 2"]);
        await expect(tabItem(page, "Query 2")).toHaveAttribute("data-active", "true");
        const opened = await activeTab(page);
        expect(opened.content.dax).toBe(ran);
        expect(opened.savedQueryId).toBeNull();

        // The tab the run came from keeps its later edits.
        await tabItem(page, "Query 1").getByRole("tab").click();
        expect((await activeTab(page)).content.dax).toBe(HAND_WRITTEN_QUERY);
    });
});
