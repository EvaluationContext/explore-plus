import { expect, test, type Page } from "@playwright/test";
import { currentDax, lastResult, openApp, RECORDED_QUERY, runQuery, setDax } from "./helpers";

const NEEDS_WRITE = "You need write permission on the model to read measure definitions.";

function field(page: Page, id: string) {
    return page.getByTestId("region-data").getByTestId(`field-${id}`);
}

async function expand(page: Page, table: string) {
    await page.getByTestId(`table-${table}`).click();
    await expect(page.getByTestId(`table-${table}`)).toHaveAttribute("aria-expanded", "true");
}

test("expanding a table lists its measures and then its visible columns", async ({ page }) => {
    await openApp(page);
    const data = page.getByTestId("region-data");
    await expect(data.locator(".xp-table")).toHaveText(["Sales", "Product", "Date", "Customer", "Store"]);
    await expect(data.locator(".xp-field")).toHaveCount(0);

    await expand(page, "Sales");
    // The model's hidden table, Currency, is not listed above, and its hidden columns CurrencyKey and UnitPrice are not among these.
    const fields = data.getByRole("group", { name: "Sales", exact: true }).locator(".xp-field");
    await expect(fields).toHaveText([/Total Sales/, /Total Cost/, /^Margin/, /Margin %/, /Sales PY/, /Sales YoY %/, /Order Count/, "OrderDate", "ProductKey", "CustomerKey", "StoreKey", "Quantity"]);
    const kinds = await fields.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-kind")));
    expect(kinds).toEqual([...Array<string>(7).fill("measure"), ...Array<string>(5).fill("column")]);

    await page.getByTestId("table-Sales").click();
    await expect(data.locator(".xp-field")).toHaveCount(0);
});

test("search narrows to matching tables and fields and shows them expanded", async ({ page }) => {
    await openApp(page);
    const data = page.getByTestId("region-data");

    await page.getByTestId("data-search").fill("BRAND");
    await expect(data.locator(".xp-table")).toHaveText(["Product"]);
    await expect(page.getByTestId("table-Product")).toHaveAttribute("aria-expanded", "true");
    await expect(data.locator(".xp-field")).toHaveText(["Brand"]);

    // A table whose own name matches keeps all its fields; another table keeps only the fields that match.
    await page.getByTestId("data-search").fill("store");
    await expect(data.locator(".xp-table")).toHaveText(["Sales", "Store"]);
    await expect(data.getByRole("group", { name: "Sales", exact: true }).locator(".xp-field")).toHaveText(["StoreKey"]);
    await expect(data.getByRole("group", { name: "Store", exact: true }).locator(".xp-field")).toHaveText(["StoreKey", "Store", "Region", "Format"]);

    await page.getByTestId("data-search").fill("no such field");
    await expect(page.getByTestId("data-no-match")).toBeVisible();

    await page.getByTestId("data-search").fill("");
    await expect(data.locator(".xp-table")).toHaveCount(5);
    await expect(data.locator(".xp-field")).toHaveCount(0);
});

test("ticking a field adds it to the builder and regenerates the DAX; unticking removes it", async ({ page }) => {
    await openApp(page);
    await expand(page, "Product");
    await expand(page, "Sales");
    const category = field(page, "Product[Category]").getByRole("checkbox");
    const sales = field(page, "[Total Sales]").getByRole("checkbox");
    await expect(category).toHaveAttribute("aria-checked", "false");

    await category.click();
    await expect(category).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("item-Product[Category]")).toBeVisible();
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category]\n)");

    await sales.click();
    await expect(page.getByTestId("item-[Total Sales]")).toBeVisible();
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)");

    await category.click();
    await expect(category).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("item-Product[Category]")).toHaveCount(0);
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    \"Total Sales\", [Total Sales]\n)");

    await sales.click();
    await expect.poll(() => currentDax(page)).toBe("");
    await expect(page.getByTestId("run-button")).toBeDisabled();
});

test("ticks show the output of a builder query, and everything a hand-written query uses, where they cannot be changed", async ({ page }) => {
    await openApp(page);
    // The mockup's query is in the builder's form, so it is attached. It defines Margin % and Margin, which refer to Total Cost.
    await setDax(page, RECORDED_QUERY);
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");

    // A closed table is marked when a field inside it is ticked.
    for (const table of ["Sales", "Product", "Date"]) await expect(page.getByTestId(`table-${table}`).getByTestId("table-used")).toHaveCount(1);
    for (const table of ["Customer", "Store"]) await expect(page.getByTestId(`table-${table}`).getByTestId("table-used")).toHaveCount(0);

    await expand(page, "Sales");
    await expand(page, "Product");
    const tick = (id: string) => field(page, id).getByRole("checkbox");
    for (const id of ["[Total Sales]", "[Margin %]"]) await expect(tick(id)).toHaveAttribute("aria-checked", "true");
    // Used by the query's definitions, but not columns of the result.
    for (const id of ["[Total Cost]", "[Margin]"]) await expect(tick(id)).toHaveAttribute("aria-checked", "false");

    // So ticking and unticking are symmetric, even for a measure the query already defines.
    await tick("[Margin]").click();
    await expect(page.getByTestId("item-[Margin]")).toBeVisible();
    await tick("[Margin]").click();
    await expect(page.getByTestId("item-[Margin]")).toHaveCount(0);
    await expect.poll(() => currentDax(page)).toBe(RECORDED_QUERY);

    // Hand-written DAX: the ticks show the fields it refers to, and are off with the reason.
    const dax = "EVALUATE FILTER ( VALUES ( 'Product'[Brand] ), [Total Sales] > 0 )";
    await setDax(page, dax);
    await expect(tick("Product[Brand]")).toHaveAttribute("aria-checked", "true");
    await expect(tick("[Total Sales]")).toHaveAttribute("aria-checked", "true");
    await expect(tick("Product[Category]")).toHaveAttribute("aria-checked", "false");
    await expect(tick("Product[Brand]")).toBeDisabled();
    await tick("Product[Brand]").hover();
    await expect(page.getByRole("tooltip")).toContainText("The DAX was edited by hand");
    await tick("Product[Brand]").click({ force: true });
    expect(await currentDax(page)).toBe(dax);
});

test("without permission to read definitions, Define is off with the reason and a new query measure is still offered", async ({ page }) => {
    await openApp(page, "&fixture.definitions=hidden");
    await expand(page, "Sales");
    await field(page, "[Total Sales]").getByRole("checkbox").click();

    // Define on the measure's row in the Data pane.
    const row = field(page, "[Margin]");
    await row.hover();
    const define = row.getByTestId("field-define");
    await expect(define).toBeDisabled();
    await define.hover();
    await expect(page.getByRole("tooltip")).toHaveText(NEEDS_WRITE);
    await define.click({ force: true });
    expect(await currentDax(page)).not.toContain("DEFINE");

    // The Define commands in the ribbon.
    await page.getByTestId("define-button").click();
    for (const mode of ["define", "dependents", "expand"]) await expect(page.getByTestId(`define-command-${mode}`)).toBeDisabled();
    await expect(page.getByTestId("define-disabled-reason")).toHaveText(NEEDS_WRITE);
    await page.getByTestId("define-command-define").click({ force: true });
    await expect(page.getByTestId("define-measures")).toHaveCount(0);

    // A measure that exists only in the query needs no definition from the model.
    await expect(page.getByTestId("define-new-measure")).toBeEnabled();
});

test("when metadata cannot be loaded the Data pane, builder and model view say so, and a typed query still runs", async ({ page }) => {
    await openApp(page, "&fixture.metadata=unavailable", { waitForMetadata: false });
    await page.getByTestId("view-toggle-model").click();

    for (const id of ["data-unavailable", "builder-unavailable", "model-unavailable"]) {
        await expect(page.getByTestId(id)).toContainText("Model metadata is unavailable");
    }
    await expect(page.getByTestId("well-items")).toHaveCount(0);
    await expect(page.getByTestId("model-card")).toHaveCount(0);

    await setDax(page, RECORDED_QUERY);
    await runQuery(page);
    expect((await lastResult(page)).rows).toHaveLength(10);

    // Retry loads the metadata once the model answers again.
    await page.evaluate(() => { window.__exploreFixture!.metadataUnavailable = false; });
    await page.getByTestId("data-unavailable-retry").click();
    await expect(page.getByTestId("table-Sales")).toBeVisible();
    await expect(page.getByTestId("well-items")).toBeVisible();
    await expect(page.getByTestId("model-card")).toHaveCount(6);
});

test("while the model is being read the Data pane, the builder and the model view show that it is loading, until it arrives", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("view-toggle-model").click();
    await expect(page.getByTestId("model-card")).toHaveCount(6);

    // Slow the model down, then read it again.
    await page.evaluate(() => { window.__exploreFixture!.latencyMs = 2000; });
    await page.getByTestId("data-refresh").click();
    for (const id of ["data-loading", "builder-loading", "model-loading"]) await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId("table-Sales")).toHaveCount(0);
    await expect(page.getByTestId("well-items")).toHaveCount(0);
    await expect(page.getByTestId("model-card")).toHaveCount(0);

    await expect(page.getByTestId("table-Sales")).toBeVisible();
    await expect(page.getByTestId("well-items")).toBeVisible();
    await expect(page.getByTestId("model-card")).toHaveCount(6);
    for (const id of ["data-loading", "builder-loading", "model-loading"]) await expect(page.getByTestId(id)).toHaveCount(0);
});

test("Refresh loads the model again and shows a field added since", async ({ page }) => {
    await openApp(page);
    await expand(page, "Product");
    await expect(field(page, "Product[Colour]")).toHaveCount(0);

    await page.evaluate(() => {
        const columns = window.__exploreFixtures!.retailSales.tables[1].columns as unknown as object[];
        columns.push({ table: "Product", name: "Colour", dataType: "string", isHidden: false });
    });
    await page.getByTestId("data-refresh").click();

    // The table stays expanded across the refresh.
    await expect(field(page, "Product[Colour]")).toBeVisible();
    await expect(field(page, "Product[Brand]")).toBeVisible();
});
