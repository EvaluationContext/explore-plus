import { expect, test, type Page } from "@playwright/test";
import { currentDax, HAND_WRITTEN_QUERY, lastResult, openApp, runQuery, setDax } from "./helpers";

/** Ticks fields in the Data pane. Ids are `Table[Column]` or `[Measure]`; `table` is the table they are listed under. */
async function tick(page: Page, table: string, ...ids: string[]) {
    if ((await page.getByTestId(`table-${table}`).getAttribute("aria-expanded")) !== "true") await page.getByTestId(`table-${table}`).click();
    for (const id of ids) await page.getByTestId("region-data").getByTestId(`field-${id}`).getByRole("checkbox").click();
}

/** Runs a Define command from the ribbon on a model measure. */
async function define(page: Page, mode: "define" | "dependents" | "expand", measure: string) {
    await page.getByTestId("define-button").click();
    await page.getByTestId(`define-command-${mode}`).click();
    await page.getByTestId(`define-measure-${measure}`).click();
    await expect(page.getByTestId("define-measures")).toHaveCount(0);
}

function definitions(dax: string): string[] {
    return [...dax.matchAll(/MEASURE '[^']+'\[([^\]]+)\]/g)].map((match) => match[1]);
}

function queryMeasure(page: Page, name: string) {
    return page.getByTestId("query-measure").and(page.locator(`[data-name="${name}"]`));
}

/** The text in the measure dialog's expression editor, which draws it rather than holding it as a field's value. */
function expressionText(page: Page) {
    return page.getByTestId("measure-expression").locator(".view-lines");
}

/** Replaces the expression in the measure dialog. The text goes in whole, as a paste does, so the editor does not close brackets or offer names on the way. */
async function fillExpression(page: Page, text: string) {
    await expressionText(page).click();
    await page.keyboard.press("Control+A");
    // Cleared first: a bracket typed over a selection wraps it rather than replacing it
    await page.keyboard.press("Delete");
    await page.keyboard.insertText(text);
}

test("a new query measure is defined in the query, returned as a column, and goes when it is removed", async ({ page }) => {
    await openApp(page);
    await tick(page, "Product", "Product[Category]");

    await page.getByTestId("measures-new").click();
    const dialog = page.getByTestId("measure-dialog");
    // The measure is hosted by the first table that has measures, unless the viewer chooses another.
    await expect(dialog.getByTestId("measure-table")).toHaveValue("Sales");
    await expect(dialog.getByTestId("measure-add-to-output")).toBeChecked();

    // Nothing is created without a name and an expression.
    await dialog.getByTestId("measure-save").click();
    await expect(dialog).toContainText("Give the measure a name.");
    await expect(dialog).toContainText("Write the measure's expression.");

    await dialog.getByTestId("measure-name").fill("Units");
    await fillExpression(page, "SUM ( Sales[Quantity] )");
    await dialog.getByTestId("measure-save").click();
    await expect(dialog).toHaveCount(0);

    await expect.poll(() => currentDax(page)).toBe(
        "DEFINE\n    MEASURE 'Sales'[Units] =\n        SUM ( Sales[Quantity] )\n\nEVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    \"Units\", [Units]\n)",
    );
    await expect(queryMeasure(page, "Units")).toBeVisible();
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");

    await runQuery(page);
    const result = await lastResult(page);
    expect(result.columns).toEqual(["Product[Category]", "[Units]"]);
    expect(result.rows.length).toBeGreaterThan(0);

    // A second measure cannot take its name.
    await page.getByTestId("measures-new").click();
    await dialog.getByTestId("measure-name").fill("Units");
    await fillExpression(page, "1");
    await dialog.getByTestId("measure-save").click();
    await expect(dialog).toContainText("This query already defines a measure with this name.");
    await dialog.getByTestId("measure-cancel").click();

    // Removing a measure the model does not have takes it out of the output too.
    await queryMeasure(page, "Units").getByTestId("query-measure-remove").click();
    await expect(page.getByTestId("item-[Units]")).toHaveCount(0);
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category]\n)");
});

test("the expression of a query measure completes the model's measures and tables, with the DAX view closed", async ({ page }) => {
    await openApp(page);
    await tick(page, "Product", "Product[Category]");
    // Completion is told about the model by the DAX editor. The dialog has to know it without that editor on screen.
    await page.getByTestId("view-toggle-dax").click();
    await expect(page.getByTestId("dax-editor")).toHaveCount(0);

    await page.getByTestId("measures-new").click();
    const dialog = page.getByTestId("measure-dialog");
    await dialog.getByTestId("measure-name").fill("Sales per product");
    const suggestions = page.locator(".suggest-widget.visible .monaco-list-row");

    await expressionText(page).click();
    // Typed at a person's pace: the editor closes brackets and quotes a moment after each key.
    await page.keyboard.type("[Total S", { delay: 40 });
    await expect(suggestions.filter({ hasText: "Total Sales" })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type(" / COUNTROWS ( 'Pro", { delay: 40 });
    await expect(suggestions.filter({ hasText: "Product" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(expressionText(page)).toHaveText("[Total Sales] / COUNTROWS ( 'Product')");

    await dialog.getByTestId("measure-save").click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => currentDax(page)).toContain("MEASURE 'Sales'[Sales per product] =\n        [Total Sales] / COUNTROWS ( 'Product')");
});

test("the expression keeps what is typed, in order, when keys arrive faster than the dialog redraws", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("measures-new").click();
    await expressionText(page).click();
    // A machine several times slower than this one: each key arrives before the dialog has redrawn for the one before.
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await page.keyboard.type("[Total S", { delay: 40 });
    await expect(expressionText(page)).toHaveText("[Total S]");
});

test("overriding a model measure marks it as a query override and leaves the model unchanged", async ({ page }) => {
    await openApp(page);
    await tick(page, "Product", "Product[Category]");
    await tick(page, "Sales", "[Margin %]");
    await expect(page.getByTestId("override-badge")).toHaveCount(0);
    // A model measure the query does not define has nothing to edit yet, so it has no pencil.
    await expect(page.getByTestId("item-[Margin %]").getByTestId("item-edit")).toHaveCount(0);

    await define(page, "define", "Margin %");
    await page.getByTestId("item-[Margin %]").getByTestId("item-edit").click();
    const dialog = page.getByTestId("measure-dialog");
    // The editor starts from the model's own expression, on the model's own table.
    await expect(expressionText(page)).toHaveText("DIVIDE ( [Margin], [Total Sales] )");
    await expect(dialog.getByTestId("measure-name")).toHaveValue("Margin %");
    await expect(dialog.getByTestId("measure-table")).toBeDisabled();
    await fillExpression(page, "DIVIDE ( [Margin], [Total Sales], 0 )");
    await dialog.getByTestId("measure-save").click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByTestId("item-[Margin %]").getByTestId("override-badge")).toHaveText("Query override");
    await expect.poll(() => currentDax(page)).toContain("DEFINE\n    MEASURE 'Sales'[Margin %] =\n        DIVIDE ( [Margin], [Total Sales], 0 )\n\nEVALUATE");

    // The model still has its own measure: the Data pane lists it, and its expression is what it was.
    const row = page.getByTestId("region-data").getByTestId("field-[Margin %]");
    await expect(row).toBeVisible();
    await expect(row.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("region-data").getByRole("group", { name: "Sales", exact: true }).locator('[data-kind="measure"]')).toHaveCount(7);
    const modelExpression = await page.evaluate(() => {
        const state = window.__exploreStore!.getState().metadataByModel.retailSales;
        return state.status === "ready" ? state.metadata.tables.flatMap((table) => table.measures).find((measure) => measure.name === "Margin %")?.expression : undefined;
    });
    expect(modelExpression).toBe("DIVIDE ( [Margin], [Total Sales] )");

    // Editing it again starts from the query's definition; removing the definition goes back to the model's measure.
    await queryMeasure(page, "Margin %").getByTestId("query-measure-edit").click();
    await expect(expressionText(page)).toHaveText("DIVIDE ( [Margin], [Total Sales], 0 )");
    await dialog.getByTestId("measure-cancel").click();
    await queryMeasure(page, "Margin %").getByTestId("query-measure-remove").click();
    await expect(page.getByTestId("override-badge")).toHaveCount(0);
    await expect(page.getByTestId("item-[Margin %]")).toBeVisible();
    await expect.poll(() => currentDax(page)).not.toContain("DEFINE");
});

test("Define on a measure in the Data pane adds its definition to the query", async ({ page }) => {
    await openApp(page);
    await tick(page, "Sales", "[Margin]");
    expect(await currentDax(page)).not.toContain("DEFINE");

    const row = page.getByTestId("region-data").getByTestId("field-[Margin]");
    await row.hover();
    await row.getByTestId("field-define").click();

    await expect.poll(() => currentDax(page)).toBe("DEFINE\n    MEASURE 'Sales'[Margin] =\n        [Total Sales] - [Total Cost]\n\nEVALUATE\nSUMMARIZECOLUMNS (\n    \"Margin\", [Margin]\n)");
    // An unchanged copy of the model's definition is not an override.
    await expect(queryMeasure(page, "Margin")).toBeVisible();
    await expect(page.getByTestId("override-badge")).toHaveCount(0);

    // Defining it again changes nothing.
    await row.hover();
    await row.getByTestId("field-define").click();
    expect(definitions(await currentDax(page))).toEqual(["Margin"]);
});

test("with nothing in the output, Define writes the DEFINE block, edits to the measure show in it, and Run waits for a field", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("table-Sales").click();
    const row = page.getByTestId("region-data").getByTestId("field-[Margin]");
    await row.hover();
    await row.getByTestId("field-define").click();

    await expect.poll(() => currentDax(page)).toBe("DEFINE\n    MEASURE 'Sales'[Margin] =\n        [Total Sales] - [Total Cost]");
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
    await expect(page.getByTestId("run-button")).toBeDisabled();

    await queryMeasure(page, "Margin").getByTestId("query-measure-edit").click();
    await fillExpression(page, "[Total Sales] - [Total Cost] * 2");
    await page.getByTestId("measure-save").click();
    await expect.poll(() => currentDax(page)).toBe("DEFINE\n    MEASURE 'Sales'[Margin] =\n        [Total Sales] - [Total Cost] * 2");
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");

    await tick(page, "Product", "Product[Category]");
    await expect.poll(() => currentDax(page)).toContain("\n\nEVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category]\n)");
    await expect(page.getByTestId("run-button")).toBeEnabled();
});

test("Define dependent measures defines the measure and each measure it depends on, once", async ({ page }) => {
    await openApp(page);
    await tick(page, "Sales", "[Sales YoY %]");
    await define(page, "dependents", "Sales YoY %");

    // Sales YoY % refers to Total Sales and Sales PY, and Sales PY refers to Total Sales again.
    await expect.poll(async () => definitions(await currentDax(page))).toEqual(["Sales YoY %", "Total Sales", "Sales PY"]);
    await expect(page.getByTestId("query-measure")).toHaveCount(3);

    // Running it again adds nothing.
    await define(page, "dependents", "Sales YoY %");
    expect(definitions(await currentDax(page))).toEqual(["Sales YoY %", "Total Sales", "Sales PY"]);
});

test("Define and expand writes the referenced measures into a single definition", async ({ page }) => {
    await openApp(page);
    await tick(page, "Sales", "[Margin %]");
    await define(page, "expand", "Margin %");

    await expect.poll(async () => definitions(await currentDax(page))).toEqual(["Margin %"]);
    const dax = await currentDax(page);
    expect(dax).toContain("CALCULATE");
    // The definition no longer refers to another measure.
    expect(dax).not.toContain("[Margin]");
    expect(dax).not.toContain("[Total Sales]");
    expect(dax).not.toContain("[Total Cost]");
    await expect(page.getByTestId("item-[Margin %]").getByTestId("override-badge")).toBeVisible();
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
});

test("the Define menu lists the model's measures, searchable, with a way back", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("define-button").click();
    const menu = page.getByTestId("define-menu");
    await expect(menu.getByRole("menuitem")).toHaveCount(4);

    await page.getByTestId("define-command-define").click();
    const measures = page.getByTestId("define-measures");
    await expect(measures.getByRole("menuitem")).toHaveCount(7);
    await measures.getByRole("searchbox").fill("margin");
    await expect(measures.getByRole("menuitem")).toHaveText([/^Margin\s*Sales$/, /^Margin %\s*Sales$/]);

    await page.getByTestId("define-back").click();
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
});

test("on a hand-written query, Define and New query measure write into the DAX text", async ({ page }) => {
    await openApp(page);
    await setDax(page, HAND_WRITTEN_QUERY);
    await define(page, "define", "Margin");
    await expect.poll(() => currentDax(page)).toBe(`DEFINE\n    MEASURE 'Sales'[Margin] =\n        [Total Sales] - [Total Cost]\n\n${HAND_WRITTEN_QUERY}`);

    await page.getByTestId("define-button").click();
    await page.getByTestId("define-new-measure").click();
    const dialog = page.getByTestId("measure-dialog");
    // There is no builder output to add it to.
    await expect(dialog.getByTestId("measure-add-to-output")).toHaveCount(0);
    await dialog.getByTestId("measure-name").fill("Units");
    await fillExpression(page, "SUM ( Sales[Quantity] )");
    await dialog.getByTestId("measure-save").click();
    await expect(dialog).toHaveCount(0);

    await expect.poll(async () => definitions(await currentDax(page))).toEqual(["Units", "Margin"]);
    expect(await currentDax(page)).toContain(HAND_WRITTEN_QUERY);
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "daxOnly");
});
