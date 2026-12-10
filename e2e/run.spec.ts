import { expect, test, type Page } from "@playwright/test";
import { HAND_WRITTEN_QUERY, openApp, RECORDED_QUERY, runQuery, setDax } from "./helpers";

/** The newest entry of the Messages view. The view is opened first, because a successful run leaves Results in front. */
async function lastMessage(page: Page) {
    await page.getByRole("tab", { name: "Messages" }).click();
    return page.getByTestId("message").last();
}

test("Run is unavailable until there is a query, then returns its rows and re-opens collapsed results", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId("run-button")).toBeDisabled();

    await setDax(page, RECORDED_QUERY);
    await expect(page.getByTestId("run-button")).toBeEnabled();
    await page.getByRole("button", { name: "Collapse results" }).click();
    await expect(page.getByTestId("region-results")).toHaveAttribute("data-collapsed", "true");
    await runQuery(page);

    await expect(page.getByTestId("region-results")).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByTestId("results-table").locator("tbody tr")).toHaveCount(10);
    const message = await lastMessage(page);
    await expect(message).toHaveAttribute("data-kind", "success");
    await expect(message).toContainText("10 rows");
});

test("Run executes the DAX shown, including hand-edited text", async ({ page }) => {
    await openApp(page);
    await setDax(page, HAND_WRITTEN_QUERY);
    await runQuery(page);

    // Fixture mode cannot evaluate hand-written DAX, so this error shows the edited text is what ran.
    const message = await lastMessage(page);
    await expect(message).toHaveAttribute("data-kind", "dax");
    await expect(message).toContainText("Fixture mode cannot evaluate hand-written DAX");
});

test("cancelling stops waiting and says the query may still be running", async ({ page }) => {
    await openApp(page, "&fixture.hang=1");
    await setDax(page, RECORDED_QUERY);
    await page.getByTestId("run-button").click();
    await expect(page.getByTestId("run-status")).toBeVisible();

    await page.getByTestId("cancel-button").click();
    const message = await lastMessage(page);
    await expect(message).toHaveAttribute("data-kind", "cancelled");
    await expect(message).toContainText("may still be running");
    await expect(page.getByTestId("run-button")).toBeEnabled();
});

test("the row limit bounds the result and says when it was reached", async ({ page }) => {
    await openApp(page);
    await setDax(page, RECORDED_QUERY);
    await page.getByTestId("row-limit").fill("3");
    await runQuery(page);

    await expect(page.getByTestId("results-table").locator("tbody tr")).toHaveCount(3);
    await expect(page.getByTestId("row-limit-notice")).toContainText("row limit was reached");
    await expect(await lastMessage(page)).toContainText("row limit was reached");
});
