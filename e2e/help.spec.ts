import { expect, test } from "@playwright/test";
import { openApp } from "./helpers";

test("the Help tab lists the keyboard shortcuts", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("ribbon-tab-help").click();
    await expect(page.getByTestId("region-ribbon")).toBeHidden();

    await page.getByTestId("help-shortcuts").click();
    const table = page.getByTestId("shortcuts-table");
    await expect(table).toBeVisible();
    await expect(table).toContainText("Ctrl+Enter");
    await expect(table.locator("tr").first()).toBeVisible();
    expect(await table.locator("tr").count()).toBeGreaterThan(10);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByTestId("ribbon-tab-home").click();
    await expect(page.getByTestId("region-ribbon")).toBeVisible();
});
