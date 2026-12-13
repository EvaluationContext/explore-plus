import { expect, test } from "@playwright/test";
import { HAND_WRITTEN_QUERY, openApp, selectModel, setDax } from "./helpers";

test("lists registered models under their workspace with the selected one marked and its saved queries counted, and search narrows the list", async ({ page }) => {
    await openApp(page);
    await setDax(page, HAND_WRITTEN_QUERY);
    await page.evaluate(() => window.__exploreStore!.getState().saveActive({ name: "Top ten", description: "" }));
    await page.getByTestId("model-picker").click();
    const menu = page.getByTestId("model-picker-menu");

    await expect(menu.getByRole("group", { name: "Sales Analytics" }).getByRole("option")).toHaveText([/Retail Sales/, /Finance P&L/]);
    await expect(menu.getByRole("group", { name: "Supply Chain" }).getByRole("option")).toHaveText([/Inventory/, /Supplier Scorecard/]);
    await expect(page.getByTestId("model-option-retailSales")).toHaveAttribute("aria-selected", "true");
    // The query just saved is counted on its model. A model with none shows no count.
    await expect(page.getByTestId("model-saved-retailSales")).toHaveAttribute("data-count", "1");
    await expect(page.getByTestId("model-saved-financePnl")).toHaveCount(0);

    await page.getByRole("searchbox", { name: "Search models" }).fill("inv");
    await expect(menu.getByRole("option")).toHaveText([/Inventory/]);
});

test("with no model registered, the picker says so rather than that no models match", async ({ page }) => {
    await page.goto("/?fixture.latency=0&fixture.models=none");
    await expect(page.getByTestId("status-model")).toHaveText("No model selected");
    await page.getByTestId("model-picker").click();

    await expect(page.getByTestId("model-picker-none")).toHaveText(/^No models are registered with this app\. The app owner registers them/);
    await expect(page.getByRole("searchbox", { name: "Search models" })).toHaveCount(0);
});

test("a model the viewer cannot query is shown as unavailable and cannot be selected", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("model-picker").click();
    const option = page.getByTestId("model-option-supplierScorecard");

    await expect(option).toHaveAttribute("aria-disabled", "true");
    await expect(option).toContainText("You need Build permission on this model.");
    // The service's own words stay beside the hint, and the check can be run again once access is granted.
    await expect(page.getByTestId("model-detail-supplierScorecard")).toHaveText("The service refused the viewer. (Simulated by fixture mode.)");
    await expect(page.getByTestId("model-retry-supplierScorecard")).toBeVisible();
    // A person can still click a disabled option; force past Playwright's own enabled check to prove nothing happens.
    await option.click({ force: true });
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales");
    await expect(page.getByTestId("model-picker-menu")).toBeVisible();
});

test("an access check that fails for another reason offers a retry", async ({ page }) => {
    await page.goto("/?fixture.latency=0&fixture.probe=error");
    await expect(page.getByTestId("status-model")).toHaveText("No model selected");
    await page.getByTestId("model-picker").click();
    const option = page.getByTestId("model-option-retailSales");
    await expect(option).toHaveAttribute("aria-disabled", "true");

    await page.evaluate(() => { window.__exploreFixture!.probeError = false; });
    await page.getByTestId("model-retry-retailSales").click();
    await expect(option).toHaveAttribute("aria-disabled", "false");
});

test("switching model switches the workspace and keeps the previous model's tabs", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "New query" }).click();
    await expect(page.getByTestId("tab-position")).toHaveText("Query 2 of 2");

    await selectModel(page, "financePnl", "Finance P&L");
    await expect(page.getByTestId("tab-position")).toHaveText("Query 1 of 1");

    await selectModel(page, "retailSales", "Retail Sales");
    await expect(page.getByTestId("tab-position")).toHaveText("Query 2 of 2");
});
