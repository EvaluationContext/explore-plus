import { expect, test, type Page } from "@playwright/test";
import { currentDax, HAND_WRITTEN_QUERY, lastResult, openApp, runQuery, setDax } from "./helpers";

/** Adds fields through the builder's own Add control. Ids are `Table[Column]` or `[Measure]`. */
async function addItems(page: Page, ...ids: string[]) {
    await page.getByTestId("items-add").click();
    for (const id of ids) await page.getByTestId("items-picker").getByTestId(`pick-${id}`).click();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("items-picker")).toHaveCount(0);
}

async function addFilter(page: Page, id: string) {
    await page.getByTestId("filters-add").click();
    await page.getByTestId("filters-picker").getByTestId(`pick-${id}`).click();
    await expect(page.getByTestId("filters-picker")).toHaveCount(0);
    return page.getByTestId("filter-row").and(page.locator(`[data-column="${id}"]`));
}

async function addSort(page: Page, id: string, direction: "asc" | "desc") {
    await page.getByTestId("sort-add").click();
    await page.getByTestId(`sort-option-${id}`).click();
    await page.getByTestId("sort-row").and(page.locator(`[data-item="${id}"]`)).getByTestId("sort-direction").selectOption(direction);
}

function itemIds(page: Page): Promise<(string | null)[]> {
    return page.getByTestId("well-items").locator("li").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-testid")));
}

test("an empty builder leaves Run unavailable, and its Add picker is searchable and ticks what the query has", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId("builder-empty")).toBeVisible();
    await expect(page.getByTestId("run-button")).toBeDisabled();

    await page.getByTestId("items-add").click();
    const picker = page.getByTestId("items-picker");
    await picker.getByRole("searchbox").fill("cat");
    await expect(picker.getByRole("menuitemcheckbox")).toHaveText(["Category", "Subcategory"]);

    await picker.getByTestId("pick-Product[Category]").click();
    await expect(picker.getByTestId("pick-Product[Category]")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("item-Product[Category]")).toBeVisible();
    await expect(page.getByTestId("builder-empty")).toHaveCount(0);
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
    await expect(page.getByTestId("run-button")).toBeEnabled();

    // Picking a ticked field takes it out again, and the query is empty once more.
    await picker.getByTestId("pick-Product[Category]").click();
    await expect(page.getByTestId("item-Product[Category]")).toHaveCount(0);
    await expect(page.getByTestId("builder-empty")).toBeVisible();
    await expect(page.getByTestId("run-button")).toBeDisabled();
    expect(await currentDax(page)).toBe("");
});

test("columns and a measure can be added and reordered by dragging and from the keyboard", async ({ page }) => {
    await openApp(page);
    // The measure is picked first: the builder still lists columns ahead of measures.
    await addItems(page, "[Total Sales]", "Date[Year]", "Product[Category]");
    expect(await itemIds(page)).toEqual(["item-Date[Year]", "item-Product[Category]", "item-[Total Sales]"]);

    // Drag the second column above the first.
    await page.getByTestId("item-Product[Category]").dragTo(page.getByTestId("item-Date[Year]"));
    await expect.poll(() => itemIds(page)).toEqual(["item-Product[Category]", "item-Date[Year]", "item-[Total Sales]"]);
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    'Date'[Year],\n    \"Total Sales\", [Total Sales]\n)");

    await runQuery(page);
    expect((await lastResult(page)).columns).toEqual(["Product[Category]", "Date[Year]", "[Total Sales]"]);

    // The same move from the keyboard, back again.
    const up = page.getByTestId("item-Date[Year]").getByTestId("item-up");
    await up.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => itemIds(page)).toEqual(["item-Date[Year]", "item-Product[Category]", "item-[Total Sales]"]);

    // A column cannot move past a measure, and the only measure has nowhere to go.
    await expect(page.getByTestId("item-Product[Category]").getByTestId("item-down")).toBeDisabled();
    await expect(page.getByTestId("item-[Total Sales]").getByTestId("item-up")).toBeDisabled();
});

test("a text column can be filtered with In and a list of values, without being in the output", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Product[Category]", "[Total Sales]");
    const filter = await addFilter(page, "Product[Brand]");

    await expect(filter.getByTestId("filter-operator")).toHaveValue("in");
    await filter.getByTestId("filter-values").fill("Contoso\nLitware\nNorthwind");
    await expect.poll(() => currentDax(page)).toContain("TREATAS ( { \"Contoso\", \"Litware\", \"Northwind\" }, 'Product'[Brand] )");

    // Brand filters the query but is not a column of it. Furniture is only made by Fabrikam, so it drops out.
    await expect(page.getByTestId("item-Product[Brand]")).toHaveCount(0);
    await runQuery(page);
    const result = await lastResult(page);
    expect(result.columns).toEqual(["Product[Category]", "[Total Sales]"]);
    expect(result.rows.map((row) => row[0]).sort()).toEqual(["Clothing", "Electronics", "Grocery", "Toys"]);

    await filter.getByTestId("filter-remove").click();
    await expect(page.getByTestId("filter-row")).toHaveCount(0);
    await expect.poll(() => currentDax(page)).not.toContain("TREATAS");
});

test("the values of an In filter can be ticked from the column's own values", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Product[Category]", "[Total Sales]");
    const filter = await addFilter(page, "Product[Brand]");
    await filter.getByTestId("filter-values").fill("Contoso");

    await filter.getByTestId("filter-pick-values").click();
    const picker = filter.getByTestId("values-picker");
    const values = picker.getByRole("menuitemcheckbox");
    // The model's values in order, with the one already typed ticked.
    await expect(values).toHaveText(["Contoso", "Fabrikam", "Litware", "Northwind"]);
    await expect(values.filter({ hasText: "Contoso" })).toHaveAttribute("aria-checked", "true");

    // A tick is a value of the filter straight away, in the text box and in the query.
    await picker.getByRole("searchbox").fill("ware");
    await expect(values).toHaveText(["Litware"]);
    await values.filter({ hasText: "Litware" }).click();
    await expect(filter.getByTestId("filter-values")).toHaveValue("Contoso\nLitware");
    await expect.poll(() => currentDax(page)).toContain("TREATAS ( { \"Contoso\", \"Litware\" }, 'Product'[Brand] )");

    await picker.getByRole("searchbox").fill("");
    await values.filter({ hasText: "Contoso" }).click();
    await expect(filter.getByTestId("filter-values")).toHaveValue("Litware");

    // When the model cannot give the values, its message is shown in place of the list.
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await page.evaluate(() => {
        window.__exploreFixture!.failNext = "service";
    });
    await filter.getByTestId("filter-pick-values").click();
    await expect(picker.getByTestId("values-error")).toContainText("The service could not run the query.");
});

test("a filter's operators and value boxes follow the column's type", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Product[Category]", "[Total Sales]");

    // Text has no Between.
    const brand = await addFilter(page, "Product[Brand]");
    expect(await brand.getByTestId("filter-operator").locator("option").allTextContents()).not.toContain("Between");
    await brand.getByTestId("filter-remove").click();

    // A number column: Between takes two numbers.
    const year = await addFilter(page, "Date[Year]");
    await year.getByTestId("filter-operator").selectOption("between");
    await year.getByTestId("filter-value-0").fill("2025");
    await year.getByTestId("filter-value-1").fill("2026");
    await expect.poll(() => currentDax(page)).toContain("'Date'[Year] >= 2025 && 'Date'[Year] <= 2026");

    // A list on a number column keeps the numbers and says what is not one.
    await year.getByTestId("filter-operator").selectOption("in");
    await expect(year.getByTestId("filter-values")).toHaveValue("2025\n2026");
    await year.getByTestId("filter-values").fill("2024\nlast year\n2026");
    await expect(year.getByTestId("filter-error")).toHaveText("Not a number: last year");
    await expect.poll(() => currentDax(page)).toContain("TREATAS ( { 2024, 2026 }, 'Date'[Year] )");

    // Is blank takes no value at all.
    await year.getByTestId("filter-operator").selectOption("isBlank");
    await expect(year.locator("input, textarea")).toHaveCount(0);

    // A date is entered with a date box and written as DATE ( ... ).
    const date = await addFilter(page, "Date[Date]");
    await date.getByTestId("filter-operator").selectOption("gte");
    await date.getByTestId("filter-value-0").fill("2026-01-01");
    await expect.poll(() => currentDax(page)).toContain("'Date'[Date] >= DATE ( 2026, 1, 1 )");
    // The query is still the builder's own.
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
});

test("a field dragged from the Data pane is added to the well it is dropped on", async ({ page }) => {
    await openApp(page);
    for (const table of ["Product", "Sales"]) await page.getByTestId(`table-${table}`).click();
    const field = (id: string) => page.getByTestId("region-data").getByTestId(`field-${id}`);
    const items = page.getByTestId("well-items");
    const filters = page.getByTestId("well-filters");

    await field("[Total Sales]").dragTo(items);
    await field("Product[Category]").dragTo(items);
    await expect.poll(() => itemIds(page)).toEqual(["item-Product[Category]", "item-[Total Sales]"]);
    // A drop only ever adds: a field the query already has stays, where a second tick would take it out.
    await field("Product[Category]").dragTo(items);
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)");

    // A column dropped on Filters adds a filter on it. A measure cannot be filtered on, so Filters refuses it.
    await field("Product[Brand]").dragTo(filters);
    await expect(page.getByTestId("filter-row")).toHaveAttribute("data-column", "Product[Brand]");
    await field("[Total Sales]").dragTo(filters);
    await expect(page.getByTestId("filter-row")).toHaveCount(1);

    // A query the builder cannot change takes no drop.
    await setDax(page, HAND_WRITTEN_QUERY);
    await field("Product[Subcategory]").dragTo(items);
    expect(await itemIds(page)).toEqual(["item-Product[Category]", "item-[Total Sales]"]);
});

test("the result can be sorted by a column and then a measure, and the precedence changed", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Date[Year]", "Product[Category]", "[Total Sales]");
    await addSort(page, "Date[Year]", "desc");
    await addSort(page, "[Total Sales]", "desc");
    await expect.poll(() => currentDax(page)).toMatch(/\nORDER BY 'Date'\[Year\] DESC, \[Total Sales\] DESC$/);

    // Only output items that are not sorted yet are offered.
    await page.getByTestId("sort-add").click();
    await expect(page.getByTestId("sort-picker").getByRole("menuitem")).toHaveText(["Product[Category]"]);
    await page.keyboard.press("Escape");

    await page.getByTestId("sort-row").and(page.locator('[data-item="[Total Sales]"]')).getByTestId("sort-up").click();
    await expect.poll(() => currentDax(page)).toMatch(/\nORDER BY \[Total Sales\] DESC, 'Date'\[Year\] DESC$/);

    await page.getByTestId("sort-row").and(page.locator('[data-item="Date[Year]"]')).getByTestId("sort-direction").selectOption("asc");
    await page.getByTestId("sort-row").and(page.locator('[data-item="[Total Sales]"]')).getByTestId("sort-remove").click();
    await expect.poll(() => currentDax(page)).toMatch(/\nORDER BY 'Date'\[Year\] ASC$/);

    // Removing an output item removes its sort.
    await page.getByTestId("item-Date[Year]").getByTestId("item-remove").click();
    await expect(page.getByTestId("sort-row")).toHaveCount(0);
    await expect.poll(() => currentDax(page)).not.toContain("ORDER BY");
});

test("hand-written DAX detaches the query: the builder is out of date and no longer writes over the DAX", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Product[Category]", "[Total Sales]");
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");

    await setDax(page, HAND_WRITTEN_QUERY);
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "outOfDate");
    await expect(page.getByTestId("notice-regenerate")).toBeVisible();
    await expect(page.getByTestId("builder-lock")).toBeVisible();

    // The builder still shows its last state, with every control off.
    expect(await itemIds(page)).toEqual(["item-Product[Category]", "item-[Total Sales]"]);
    for (const id of ["items-add", "filters-add", "measures-new", "sort-add"]) await expect(page.getByTestId(id)).toBeDisabled();
    await expect(page.getByTestId("item-Product[Category]").getByTestId("item-remove")).toBeDisabled();

    // Neither a click on a disabled control nor a builder change made behind the UI reaches the DAX.
    await page.getByTestId("item-Product[Category]").getByTestId("item-remove").click({ force: true });
    await page.evaluate(() => window.__exploreStore!.getState().toggleField({ kind: "column", table: "Product", name: "Brand" }));
    expect(await currentDax(page)).toBe(HAND_WRITTEN_QUERY);
    expect(await itemIds(page)).toEqual(["item-Product[Category]", "item-[Total Sales]"]);
});

test("Regenerate from builder asks first, then replaces the hand edits and re-attaches the query", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Product[Category]", "[Total Sales]");
    const generated = await currentDax(page);
    await setDax(page, HAND_WRITTEN_QUERY);

    await page.getByTestId("notice-regenerate").click();
    await expect(page.getByTestId("regenerate-dialog")).toBeVisible();
    await page.getByTestId("regenerate-cancel").click();
    await expect(page.getByTestId("regenerate-dialog")).toHaveCount(0);
    expect(await currentDax(page)).toBe(HAND_WRITTEN_QUERY);

    // The builder offers the same action, with the same question.
    await page.getByTestId("builder-regenerate").click();
    await page.getByTestId("regenerate-confirm").click();
    await expect(page.getByTestId("regenerate-dialog")).toHaveCount(0);
    await expect.poll(() => currentDax(page)).toBe(generated);
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
    await expect(page.getByTestId("builder-lock")).toHaveCount(0);
    await expect(page.getByTestId("items-add")).toBeEnabled();
});

test("a hand edit in the builder's own form updates the builder and stays in sync", async ({ page }) => {
    await openApp(page);
    await addItems(page, "Product[Category]", "[Total Sales]");
    const generated = await currentDax(page);

    await setDax(page, generated.replace("'Product'[Category],", "'Product'[Category],\n    'Product'[Brand],"));
    await expect(page.getByTestId("item-Product[Brand]")).toBeVisible();
    expect(await itemIds(page)).toEqual(["item-Product[Category]", "item-Product[Brand]", "item-[Total Sales]"]);
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
    await expect(page.getByTestId("builder-lock")).toHaveCount(0);

    // Still attached: the next builder change regenerates the DAX with the hand-added column in it.
    await page.getByTestId("item-Product[Category]").getByTestId("item-remove").click();
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Brand],\n    \"Total Sales\", [Total Sales]\n)");
});
