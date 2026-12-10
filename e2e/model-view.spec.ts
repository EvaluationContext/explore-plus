import { expect, test, type Locator, type Page } from "@playwright/test";
import { currentDax, openApp, RECORDED_QUERY, selectModel, setDax } from "./helpers";

/** The tables Sales looks up. Currency is hidden in the model, and is drawn all the same. */
const DIMENSIONS = ["Date", "Product", "Customer", "Store", "Currency"];
const SALES_RELATIONSHIP_FIELDS = ["OrderDate", "ProductKey", "CustomerKey", "StoreKey", "CurrencyKey"];

interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** Turns the Model view on. It is off by default, and stays on across a reload once it has been turned on. */
async function showModelView(page: Page) {
    const toggle = page.getByTestId("view-toggle-model");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
    await expect(page.getByTestId("view-model")).toBeVisible();
}

/** Leaves the Model view as the only view, so the diagram has the whole canvas. */
async function onlyModelView(page: Page) {
    await showModelView(page);
    for (const view of ["builder", "dax"]) {
        const toggle = page.getByTestId(`view-toggle-${view}`);
        if ((await toggle.getAttribute("aria-pressed")) === "true") await toggle.click();
    }
    await expect(page.getByTestId("view-builder")).toHaveCount(0);
    await settled(page);
}

/** Waits until the diagram has been refitted to a pane that just changed size, which happens a frame after the resize. */
async function settled(page: Page) {
    const diagram = page.getByTestId("model-diagram");
    if ((await diagram.count()) === 0) return;
    let last = "";
    await expect.poll(async () => {
        const now = (await diagram.locator("> g").getAttribute("transform")) ?? "";
        const same = now !== "" && now === last;
        last = now;
        return same;
    }).toBe(true);
}

/** Lists every table's fields and fits the diagram again. A model's tables start collapsed. */
async function expandAll(page: Page) {
    await cards(page).first().getByTestId("model-card-menu-button").click();
    await page.getByTestId("model-card-menu-expand-all").click();
    await page.getByTestId("model-fit").click();
    await settled(page);
}

const cards = (page: Page) => page.getByTestId("model-card");
const card = (page: Page, table: string) => cards(page).and(page.locator(`[data-table="${table}"]`));
const field = (page: Page, id: string) => page.getByTestId("model-field").and(page.locator(`[data-field="${id}"]`));
const relationships = (page: Page) => page.getByTestId("model-relationship");
const relationship = (page: Page, from: string, to: string) => relationships(page).and(page.locator(`[data-from="${from}"][data-to="${to}"]`));

/** Where an element is on screen. Read in the page: `boundingBox()` is up to a pixel out for SVG groups. */
async function rect(locator: Locator): Promise<Rect> {
    return locator.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
    });
}

const centre = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/** How far a point is from a rectangle; 0 when it is inside. */
function distance(point: { x: number; y: number }, r: Rect): number {
    return Math.hypot(Math.max(r.x - point.x, 0, point.x - (r.x + r.width)), Math.max(r.y - point.y, 0, point.y - (r.y + r.height)));
}

const inside = (inner: Rect, outer: Rect) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5;

/** Every drawn card's rectangle on screen, and whether it is wholly inside the diagram's visible area. */
async function cardVisibility(page: Page): Promise<{ table: string; visible: boolean }[]> {
    const area = await rect(page.getByTestId("model-diagram"));
    const result = [];
    for (const one of await cards(page).all()) result.push({ table: (await one.getAttribute("data-table"))!, visible: inside(await rect(one), area) });
    return result;
}

async function position(locator: Locator): Promise<{ x: number; y: number }> {
    return { x: Number(await locator.getAttribute("data-x")), y: Number(await locator.getAttribute("data-y")) };
}

async function dragBy(page: Page, handle: Locator, dx: number, dy: number) {
    const start = centre(await rect(handle));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + dx / 2, start.y + dy / 2, { steps: 4 });
    await page.mouse.move(start.x + dx, start.y + dy, { steps: 4 });
    await page.mouse.up();
}

test("draws Retail Sales collapsed to its relationship fields, with what the model hides greyed, and lists every field when expanded", async ({ page }) => {
    await openApp(page);
    await onlyModelView(page);

    // Six tables, one of them hidden in the model, and the relationship to it with the other four.
    await expect(cards(page)).toHaveCount(6);
    await expect(relationships(page)).toHaveCount(5);
    await expect(page.getByTestId("model-view")).toHaveAttribute("data-status", "ready");

    // A model starts with every table collapsed, which leaves each card the columns its relationships use.
    await expect(cards(page).and(page.locator('[data-collapsed="true"]'))).toHaveCount(6);
    await expect(card(page, "Sales").getByTestId("model-field")).toHaveText(SALES_RELATIONSHIP_FIELDS);
    await expect(card(page, "Date").getByTestId("model-field")).toHaveText(["Date"]);
    expect((await cardVisibility(page)).filter((one) => !one.visible)).toEqual([]);

    const sales = await rect(card(page, "Sales"));
    for (const dimension of DIMENSIONS) {
        const line = relationship(page, "Sales", dimension);
        await expect(line).toHaveCount(1);
        await expect(line).toHaveAttribute("data-active", "true");

        // "1" where the line meets the dimension, "✱" where it meets Sales.
        const one = line.locator('[data-testid="model-marker"][data-end="to"]');
        const many = line.locator('[data-testid="model-marker"][data-end="from"]');
        await expect(one).toHaveText("1");
        await expect(many).toHaveText("✱");
        expect(distance(centre(await rect(one)), await rect(card(page, dimension)))).toBeLessThan(12);
        expect(distance(centre(await rect(many)), sales)).toBeLessThan(12);

        // The dimension filters Sales.
        await expect(line.getByTestId("model-direction")).toHaveAttribute("data-filtered", "Sales");
    }

    // Expanded, a card lists its relationship fields first, then its other columns, then its measures.
    await expandAll(page);
    const salesFields = card(page, "Sales").getByTestId("model-field");
    await expect(salesFields).toHaveText([...SALES_RELATIONSHIP_FIELDS, "Quantity", "UnitPrice", "Total Sales", "Total Cost", "Margin", "Margin %", "Sales PY", "Sales YoY %", "Order Count"]);
    await expect(salesFields.and(page.locator('[data-relationship="true"]'))).toHaveText(SALES_RELATIONSHIP_FIELDS);
    await expect(card(page, "Sales").locator('[data-kind="measure"]')).toHaveCount(7);
    await expect(card(page, "Date").getByTestId("model-field")).toHaveText(["Date", "Year", "Quarter", "Month", "Month Number"]);

    // The hidden table, its fields and the two hidden columns of Sales are drawn, and marked as hidden.
    await expect(cards(page).and(page.locator('[data-hidden="true"]'))).toHaveCount(1);
    await expect(card(page, "Currency")).toHaveAttribute("data-hidden", "true");
    const hiddenFields = (table: string) => card(page, table).getByTestId("model-field").and(page.locator('[data-hidden="true"]'));
    await expect(hiddenFields("Currency")).toHaveText(["CurrencyKey", "Currency", "Rate to GBP"]);
    await expect(hiddenFields("Sales")).toHaveText(["CurrencyKey", "UnitPrice"]);
    await expect(hiddenFields("Product")).toHaveCount(0);
    // Greyed, and with a mark of its own beside the name, so that grey is not the only sign.
    const colour = (id: string) => field(page, id).evaluate((element) => getComputedStyle(element).color);
    expect(await colour("Sales[UnitPrice]")).not.toBe(await colour("Sales[Quantity]"));
    await expect(field(page, "Sales[UnitPrice]").locator("svg")).toHaveCount(1);
    await expect(field(page, "Sales[Quantity]").locator("svg")).toHaveCount(0);
});

test("switching to Finance P&L draws its model, with the inactive relationship dashed", async ({ page }) => {
    await openApp(page);
    await onlyModelView(page);
    await expect(cards(page)).toHaveCount(6);

    await selectModel(page, "financePnl", "Finance P&L");
    await expect(cards(page)).toHaveCount(4);
    await expect(cards(page).and(page.locator('[data-table="Ledger"], [data-table="Account"], [data-table="Cost Centre"], [data-table="Calendar"]'))).toHaveCount(4);
    await expect(relationships(page)).toHaveCount(4);

    const inactive = relationships(page).and(page.locator('[data-active="false"]'));
    await expect(inactive).toHaveCount(1);
    await expect(inactive).toHaveAttribute("data-from-column", "DocumentDate");
    await expect(inactive).toHaveAttribute("data-to", "Calendar");
    await expect(inactive.locator("path.rel")).not.toHaveCSS("stroke-dasharray", "none");
    await expect(relationships(page).and(page.locator('[data-active="true"]')).first().locator("path.rel")).toHaveCSS("stroke-dasharray", "none");

    // The two relationships between Ledger and Calendar are drawn apart, not on top of each other.
    const paths = await relationship(page, "Ledger", "Calendar").locator("path.rel").evaluateAll((elements) => elements.map((element) => element.getAttribute("d")));
    expect(paths).toHaveLength(2);
    expect(paths[0]).not.toBe(paths[1]);

    // A model with fewer tables is a different diagram, not the last one with cards missing.
    await selectModel(page, "inventory", "Inventory");
    await expect(cards(page)).toHaveCount(2);
    await expect(relationships(page)).toHaveCount(1);
    await expect(relationship(page, "Stock", "Warehouse")).toHaveCount(1);
});

test("highlights what the query uses and follows the query as it changes", async ({ page }) => {
    await openApp(page);
    await showModelView(page);
    await expect(cards(page)).toHaveCount(6);
    await expandAll(page);
    await expect(page.locator('[data-testid^="model-"][data-used="true"]')).toHaveCount(0);

    await setDax(page, RECORDED_QUERY);
    for (const table of ["Date", "Product", "Sales"]) await expect(card(page, table)).toHaveAttribute("data-used", "true");
    for (const table of ["Customer", "Store"]) await expect(card(page, table)).toHaveAttribute("data-used", "false");

    for (const id of ["Date[Year]", "Product[Category]", "[Total Sales]", "[Margin %]"]) {
        await expect(field(page, id)).toHaveAttribute("data-used", "true");
    }
    for (const id of ["Date[Month]", "Product[Brand]", "Sales[Quantity]", "[Order Count]", "Customer[Segment]"]) {
        await expect(field(page, id)).toHaveAttribute("data-used", "false");
    }
    // A used field stands out from one that is not used.
    expect(await field(page, "Date[Year]").evaluate((element) => getComputedStyle(element).fontWeight)).not.toBe(await field(page, "Date[Month]").evaluate((element) => getComputedStyle(element).fontWeight));

    for (const dimension of ["Date", "Product"]) await expect(relationship(page, "Sales", dimension)).toHaveAttribute("data-used", "true");
    for (const dimension of ["Customer", "Store"]) await expect(relationship(page, "Sales", dimension)).toHaveAttribute("data-used", "false");
    const stroke = (dimension: string) => relationship(page, "Sales", dimension).locator("path.rel").evaluate((element) => getComputedStyle(element).stroke);
    expect(await stroke("Date")).not.toBe(await stroke("Store"));

    // Untick the only field Product contributes: the field, its table and the table's relationship lose their highlight.
    await page.getByTestId("table-Product").click();
    await page.getByTestId("region-data").getByTestId("field-Product[Category]").getByRole("checkbox").click();
    await expect(field(page, "Product[Category]")).toHaveAttribute("data-used", "false");
    await expect(card(page, "Product")).toHaveAttribute("data-used", "false");
    await expect(relationship(page, "Sales", "Product")).toHaveAttribute("data-used", "false");
    await expect(card(page, "Date")).toHaveAttribute("data-used", "true");
    await expect(relationship(page, "Sales", "Date")).toHaveAttribute("data-used", "true");

    // Hand-written DAX is followed too, and so is a field the model hides: DAX can name it like any other.
    await setDax(page, "EVALUATE SUMMARIZECOLUMNS ( 'Store'[Region], \"Orders\", [Order Count], \"Price\", MAX ( Sales[UnitPrice] ) )");
    await expect(card(page, "Store")).toHaveAttribute("data-used", "true");
    await expect(field(page, "Store[Region]")).toHaveAttribute("data-used", "true");
    await expect(field(page, "[Order Count]")).toHaveAttribute("data-used", "true");
    await expect(field(page, "Sales[UnitPrice]")).toHaveAttribute("data-used", "true");
    await expect(relationship(page, "Sales", "Store")).toHaveAttribute("data-used", "true");
    await expect(card(page, "Date")).toHaveAttribute("data-used", "false");
    await expect(field(page, "Date[Year]")).toHaveAttribute("data-used", "false");
    await expect(relationship(page, "Sales", "Date")).toHaveAttribute("data-used", "false");
});

test("Tables in query leaves only the tables the query uses and the relationships between them", async ({ page }) => {
    await openApp(page);
    await showModelView(page);
    await setDax(page, RECORDED_QUERY);
    const toggle = page.getByTestId("model-tables-in-query");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(3);
    for (const table of ["Date", "Product", "Sales"]) await expect(card(page, table)).toHaveCount(1);
    await expect(relationships(page)).toHaveCount(2);
    await expect(relationship(page, "Sales", "Date")).toHaveCount(1);
    await expect(relationship(page, "Sales", "Product")).toHaveCount(1);
    expect((await cardVisibility(page)).filter((one) => !one.visible)).toEqual([]);

    // The filter follows the query.
    await setDax(page, "EVALUATE VALUES ( 'Store'[Region] )");
    await expect(cards(page)).toHaveCount(1);
    await expect(card(page, "Store")).toHaveCount(1);
    await expect(relationships(page)).toHaveCount(0);

    await setDax(page, "");
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByTestId("model-empty")).toHaveText("The query does not use any tables yet.");

    await toggle.click();
    await expect(cards(page)).toHaveCount(6);
    await expect(relationships(page)).toHaveCount(5);
    await expect(page.getByTestId("model-empty")).toHaveCount(0);
});

test("Fit brings every card into view, in a narrow pane and a wide one", async ({ page }) => {
    await openApp(page);
    // Three views side by side: the Model view gets about a third of the canvas, less than the diagram's drawn size.
    await showModelView(page);
    await expect(cards(page)).toHaveCount(6);
    await settled(page);
    const diagram = page.getByTestId("model-diagram");
    await expect(diagram).toHaveAttribute("data-fitted", "true");
    expect((await rect(diagram)).width).toBeLessThan(500);
    expect((await cardVisibility(page)).filter((one) => !one.visible)).toEqual([]);

    // Drag the background: the whole diagram moves with the pointer and is no longer kept fitted.
    const area = await rect(diagram);
    const zoom = page.getByTestId("model-zoom-level");
    const fittedZoom = (await zoom.textContent())!;
    const before = await rect(card(page, "Sales"));
    await page.mouse.move(area.x + 5, area.y + 5);
    await page.mouse.down();
    await page.mouse.move(area.x + 95, area.y + 65, { steps: 5 });
    await page.mouse.up();
    await expect(diagram).toHaveAttribute("data-fitted", "false");
    const after = await rect(card(page, "Sales"));
    expect(after.x - before.x).toBeCloseTo(90, 0);
    expect(after.y - before.y).toBeCloseTo(60, 0);
    await expect(zoom).toHaveText(fittedZoom);

    // Zoom in with Ctrl+wheel, about the pointer, and with the button: cards leave the visible area.
    await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -400);
    await page.keyboard.up("Control");
    await expect(zoom).not.toHaveText(fittedZoom);
    const wheelZoom = (await zoom.textContent())!;
    expect(Number.parseInt(wheelZoom)).toBeGreaterThan(Number.parseInt(fittedZoom));
    await page.getByTestId("model-zoom-in").click();
    await expect(zoom).not.toHaveText(wheelZoom);
    await page.getByTestId("model-zoom-in").click();
    expect((await cardVisibility(page)).filter((one) => !one.visible).length).toBeGreaterThan(0);

    await page.getByTestId("model-fit").click();
    await expect(diagram).toHaveAttribute("data-fitted", "true");
    await expect(zoom).toHaveText(fittedZoom);
    expect((await cardVisibility(page)).filter((one) => !one.visible)).toEqual([]);

    // A fitted diagram stays fitted when the pane changes size.
    await onlyModelView(page);
    await expect.poll(async () => (await rect(diagram)).width).toBeGreaterThan(700);
    await expect(diagram).toHaveAttribute("data-fitted", "true");
    await expect(zoom).not.toHaveText(fittedZoom);
    expect(Number.parseInt((await zoom.textContent())!)).toBeGreaterThan(Number.parseInt(fittedZoom));
    expect((await cardVisibility(page)).filter((one) => !one.visible)).toEqual([]);
});

test("a card can be moved by its header, its lines follow, and the arrangement is remembered per model", async ({ page }) => {
    await openApp(page);
    await onlyModelView(page);
    await expect(cards(page)).toHaveCount(6);
    const customer = card(page, "Customer");
    const reset = page.getByTestId("model-reset-layout");
    await expect(reset).toBeDisabled();

    const automatic = await position(customer);
    const storeBefore = await position(card(page, "Store"));
    const lineBefore = await relationship(page, "Sales", "Customer").locator("path.rel").getAttribute("d");
    const onScreen = await rect(customer);
    // The diagram may be drawn smaller than its own size to fit the pane; the card moves as far as the pointer did on screen.
    const scale = onScreen.width / Number(await customer.locator("rect.card").getAttribute("width"));

    await dragBy(page, customer.getByTestId("model-card-header"), 310, 190);
    const moved = await position(customer);
    expect(Math.abs(moved.x - (automatic.x + 310 / scale))).toBeLessThanOrEqual(1);
    expect(Math.abs(moved.y - (automatic.y + 190 / scale))).toBeLessThanOrEqual(1);
    const movedOnScreen = await rect(customer);
    expect(Math.abs(movedOnScreen.x - onScreen.x - 310)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(movedOnScreen.y - onScreen.y - 190)).toBeLessThanOrEqual(1.5);
    // The other cards stay put, and the moved card's line is redrawn to reach it.
    expect(await position(card(page, "Store"))).toEqual(storeBefore);
    expect(await relationship(page, "Sales", "Customer").locator("path.rel").getAttribute("d")).not.toBe(lineBefore);
    const marker = centre(await rect(relationship(page, "Sales", "Customer").locator('[data-testid="model-marker"][data-end="to"]')));
    expect(distance(marker, movedOnScreen)).toBeLessThan(12);
    await expect(reset).toBeEnabled();

    // Another model has its own arrangement.
    await selectModel(page, "inventory", "Inventory");
    await expect(cards(page)).toHaveCount(2);
    await expect(reset).toBeDisabled();
    await selectModel(page, "retailSales", "Retail Sales");
    await expect(cards(page)).toHaveCount(6);
    expect(await position(customer)).toEqual(moved);

    await page.reload();
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales");
    await showModelView(page);
    await expect(cards(page)).toHaveCount(6);
    expect(await position(customer)).toEqual(moved);
    expect(await position(card(page, "Store"))).toEqual(storeBefore);
    // The arrangement is stored as the viewer left it: one card moved, and every table still collapsed.
    expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem("explore+/settings") ?? "{}")["diagram:retailSales"])).toEqual({ positions: { Customer: moved }, collapsed: ["Sales", "Product", "Date", "Customer", "Store", "Currency"] });

    // Reset layout forgets the arrangement, now and after a reload.
    await page.getByTestId("model-reset-layout").click();
    await expect.poll(() => position(customer)).toEqual(automatic);
    await page.reload();
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales");
    await showModelView(page);
    await expect(cards(page)).toHaveCount(6);
    expect(await position(customer)).toEqual(automatic);
});

test("a table expands and collapses again, from its chevron, its menu and the toolbar, the viewer's choice outlasts a reload, and Reset layout collapses every table", async ({ page }) => {
    await openApp(page);
    await onlyModelView(page);
    const sales = card(page, "Sales");
    const collapsedCards = cards(page).and(page.locator('[data-collapsed="true"]'));
    await expect(collapsedCards).toHaveCount(6);
    const reset = page.getByTestId("model-reset-layout");
    await expect(reset).toBeDisabled();

    // The chevron expands one table, and collapses it again to the columns its relationships use.
    await sales.getByTestId("model-card-collapse").click();
    await expect(sales.getByTestId("model-field")).toHaveCount(14);
    await expect(collapsedCards).toHaveCount(5);
    // Expanding a card does not move the view, so the taller card is brought back into it.
    await page.getByTestId("model-fit").click();
    await settled(page);
    const expanded = await rect(sales);
    await sales.getByTestId("model-card-collapse").click();
    await expect(sales.getByTestId("model-field")).toHaveText(SALES_RELATIONSHIP_FIELDS);
    const collapsed = await rect(sales);
    expect(collapsed.height).toBeLessThan(expanded.height / 2);
    // Its relationships are still drawn, and still end on the card.
    await expect(relationships(page)).toHaveCount(5);
    for (const dimension of DIMENSIONS) {
        const many = relationship(page, "Sales", dimension).locator('[data-testid="model-marker"][data-end="from"]');
        expect(distance(centre(await rect(many)), collapsed)).toBeLessThan(12);
    }

    // The "···" menu of any card expands every table, and that is what the viewer comes back to.
    await card(page, "Date").getByTestId("model-card-menu-button").click();
    await page.getByTestId("model-card-menu-expand-all").click();
    await expect(page.getByTestId("model-card-menu")).toHaveCount(0);
    await expect(collapsedCards).toHaveCount(0);
    await expect(sales.getByTestId("model-field")).toHaveCount(14);

    await page.reload();
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales");
    await showModelView(page);
    await expect(cards(page)).toHaveCount(6);
    await expect(collapsedCards).toHaveCount(0);

    // One table is collapsed from its menu, and the rest from any menu.
    await card(page, "Date").getByTestId("model-card-menu-button").click();
    await page.getByTestId("model-card-menu-collapse").click();
    await expect(card(page, "Date").getByTestId("model-field")).toHaveText(["Date"]);
    await expect(collapsedCards).toHaveCount(1);
    await card(page, "Date").getByTestId("model-card-menu-button").click();
    await page.getByTestId("model-card-menu-collapse-all").click();
    await expect(collapsedCards).toHaveCount(6);

    // The toolbar's button does the same in one press, and is named for what the next press does.
    const all = page.getByTestId("model-collapse-all");
    await expect(all).toHaveText("Expand all");
    // A fitted diagram stays fitted when every table changes size at once, so no card is left off the pane.
    await page.getByTestId("model-fit").click();
    await all.click();
    await expect(collapsedCards).toHaveCount(0);
    await expect(all).toHaveText("Collapse all");
    await expect(page.getByTestId("model-diagram")).toHaveAttribute("data-fitted", "true");
    // With only some tables collapsed it still offers to collapse them all.
    await sales.getByTestId("model-card-collapse").click();
    await expect(collapsedCards).toHaveCount(1);
    await expect(all).toHaveText("Collapse all");
    await all.click();
    await expect(collapsedCards).toHaveCount(6);
    await expect(all).toHaveText("Expand all");

    // Reset layout goes back to how a model is first shown: every table collapsed.
    await card(page, "Date").getByTestId("model-card-collapse").click();
    await expect(collapsedCards).toHaveCount(5);
    await reset.click();
    await expect(collapsedCards).toHaveCount(6);
    await expect(reset).toBeDisabled();
});

test("resting on a field shows what the model says about it, as plain text, in the diagram and in the Data pane", async ({ page }) => {
    await openApp(page);
    // A model's own text is untrusted: markup in a description is shown, not obeyed.
    await page.evaluate(async () => {
        const sales = window.__exploreFixtures!.retailSales.tables[0];
        const columns = sales.columns as unknown as { name: string; description?: string }[];
        columns[columns.findIndex((column) => column.name === "Quantity")].description = "Units sold, <b>not</b> their value.";
        await window.__exploreStore!.getState().loadMetadata(true);
    });
    await showModelView(page);
    await expandAll(page);
    const info = page.getByTestId("info-card");
    await expect(info).toHaveCount(0);

    await field(page, "Sales[Quantity]").hover();
    await expect(info).toContainText("Units sold, <b>not</b> their value.");
    await expect(info.locator("b")).toHaveCount(0);

    // A measure's card also carries its format and, when the model returns it, its expression.
    await field(page, "[Total Sales]").hover();
    await expect(info).toContainText("Sales value at list price.");
    await expect(info).toContainText("#,0");
    await expect(info).toContainText("SUMX ( Sales, Sales[Quantity] * Sales[UnitPrice] )");

    await page.getByTestId("table-Sales").click();
    await page.getByTestId("region-data").getByTestId("field-[Margin %]").hover();
    await expect(info).toContainText("Margin as a share of sales.");
    await page.getByTestId("region-data").getByTestId("field-Sales[Quantity]").hover();
    await expect(info).toContainText("Units sold, <b>not</b> their value.");
});

test("a field or a table clicked in the diagram is marked in the Data pane, which opens the field's table, and moving a card is not a click", async ({ page }) => {
    await openApp(page);
    await showModelView(page);
    await expect(cards(page)).toHaveCount(6);
    const data = page.getByTestId("region-data");
    const marked = data.locator("[aria-current]");
    await expect(data.getByTestId("table-Product")).toHaveAttribute("aria-expanded", "false");
    await expect(marked).toHaveCount(0);

    // A field of a table that is closed in the Data pane: the table is opened there, and the field is marked, not ticked.
    await field(page, "Product[ProductKey]").click();
    await expect(data.getByTestId("table-Product")).toHaveAttribute("aria-expanded", "true");
    const key = data.getByTestId("field-Product[ProductKey]");
    await expect(key).toBeInViewport();
    await expect(key.getByRole("checkbox")).toHaveAttribute("aria-current", "true");
    await expect(key.getByRole("checkbox")).toHaveAttribute("aria-checked", "false");

    // A table's header marks the table instead, in the diagram and in the Data pane.
    await card(page, "Customer").getByTestId("model-card-header").click();
    await expect(card(page, "Customer")).toHaveAttribute("data-selected", "true");
    await expect(data.getByTestId("table-Customer")).toHaveAttribute("aria-current", "true");
    await expect(marked).toHaveCount(1);

    // Moving a card by its header is not a click on it.
    await dragBy(page, card(page, "Store").getByTestId("model-card-header"), 30, 20);
    await expect(card(page, "Store")).toHaveAttribute("data-selected", "false");
    await expect(data.getByTestId("table-Customer")).toHaveAttribute("aria-current", "true");

    // What the model hides is not listed in the Data pane, so clicking it marks nothing there and opens no table.
    await field(page, "Sales[CurrencyKey]").click();
    await expect(field(page, "Sales[CurrencyKey]")).toHaveAttribute("aria-selected", "true");
    await expect(marked).toHaveCount(0);
    await expect(data.getByTestId("table-Sales")).toHaveAttribute("aria-expanded", "false");

    // A click on the diagram's background lets go of what was picked.
    await field(page, "Date[Date]").click();
    await expect(marked).toHaveCount(1);
    await page.getByTestId("model-diagram").click({ position: { x: 24, y: 6 } });
    await expect(marked).toHaveCount(0);
});

test("a field dragged out of the diagram is dropped into the DAX editor as its reference, and the diagram stays where it was", async ({ page }) => {
    await openApp(page);
    await showModelView(page);
    await expect(page.getByTestId("dax-editor")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await setDax(page, "EVALUATE\n");
    await expandAll(page);
    const sales = card(page, "Sales");
    const [before, onScreen] = [await position(sales), await rect(sales)];
    const margin = field(page, "[Margin %]");
    await expect(margin).toHaveAttribute("aria-selected", "false");

    // Dropped past the end of the second line, which is empty.
    await margin.dragTo(page.locator(".monaco-editor .view-lines"), { targetPosition: { x: 300, y: 28 } });
    await expect.poll(() => currentDax(page)).toBe("EVALUATE\n[Margin %]");

    // The field that was picked up is the selected one, and the drag neither moved its card nor panned the diagram.
    await expect(margin).toHaveAttribute("aria-selected", "true");
    expect(await position(sales)).toEqual(before);
    expect(await rect(sales)).toEqual(onScreen);
    await expect(page.getByTestId("model-diagram")).toHaveAttribute("data-fitted", "true");
});

