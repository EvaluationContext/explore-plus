import { readFile } from "node:fs/promises";
import { expect, test, type Download, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { openApp, RECORDED_QUERY, runQuery, setDax } from "./helpers";

// One at a time: two of these tests write to the clipboard, and a headed run's workers all share the system one.
test.describe.configure({ mode: "default" });

const RETAIL_MODEL_ID = "aaaaaaaa-0001-4000-8000-000000000001";
const FINANCE_MODEL_ID = "aaaaaaaa-0002-4000-8000-000000000002";
/** Supplier Scorecard: registered, but fixture mode gives the viewer no permission on it. */
const NO_PERMISSION_MODEL_ID = "aaaaaaaa-0004-4000-8000-000000000004";
const UNREGISTERED_MODEL_ID = "bbbbbbbb-0009-4000-8000-000000000009";

const DOWNLOADS_UNAVAILABLE = "File downloads are not available here.";
const NO_RESULT = "There is no result yet. Run the query first.";

type ExportKind = "copy" | "static" | "linked" | "pivot";
interface ChosenFile {
    name: string;
    mimeType: string;
    buffer: Buffer;
}

async function openExportMenu(page: Page) {
    await page.getByTestId("export-button").click();
    const menu = page.getByTestId("export-menu");
    await expect(menu).toBeVisible();
    return menu;
}

const entry = (page: Page, kind: ExportKind) => page.getByTestId(`export-${kind}`);

/** Chooses a file export from the menu and returns the download it starts. */
async function exportFile(page: Page, kind: Exclude<ExportKind, "copy">): Promise<Download> {
    await openExportMenu(page);
    const [download] = await Promise.all([page.waitForEvent("download"), entry(page, kind).click()]);
    await expect(page.getByTestId("export-menu")).toHaveCount(0);
    return download;
}

const bytesOf = async (download: Download) => readFile(await download.path());

/** The workbook's list of connections, which is where the model and the query are held. */
const connectionsOf = (workbook: Buffer) => strFromU8(unzipSync(new Uint8Array(workbook))["xl/connections.xml"]);

/** The same workbook with its connection pointed at another model. */
function forModel(workbook: Buffer, from: string, to: string): Buffer {
    const files = unzipSync(new Uint8Array(workbook));
    files["xl/connections.xml"] = strToU8(strFromU8(files["xl/connections.xml"]).replaceAll(from, to));
    return Buffer.from(zipSync(files));
}

/** Copies the result and returns the clipboard's lines, once the app has said how many rows it copied. */
async function copyResult(page: Page, rows: number): Promise<string[]> {
    await openExportMenu(page);
    await entry(page, "copy").click();
    await expect(page.getByTestId("app-notice")).toHaveText(new RegExp(`Copied ${rows} rows\\.`));
    return (await page.evaluate(() => navigator.clipboard.readText())).split("\r\n");
}

const workbookFile = (name: string, buffer: Buffer): ChosenFile => ({ name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });

/** Chooses a file through the Open from Excel button, as the viewer would. */
async function openFromExcel(page: Page, file: ChosenFile) {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("open-excel-button").click()]);
    await chooser.setFiles(file);
}

/** What the store holds that these tests check, as plain data. */
function appState(page: Page) {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const tabs = state.tabsByModel[state.selectedModelId!];
        const tab = tabs.find((t) => t.id === state.activeTabByModel[state.selectedModelId!])!;
        return {
            modelId: state.selectedModelId,
            notice: state.notice,
            tabCount: Object.values(state.tabsByModel).reduce((count, list) => count + list.length, 0),
            tab: { name: tab.name, dax: tab.content.dax, builder: tab.content.builder, attached: tab.content.attached },
        };
    });
}

async function runRecorded(page: Page, search = "") {
    await openApp(page, search);
    await setDax(page, RECORDED_QUERY);
    await runQuery(page);
}

/** A linked export of the recorded query, as the bytes of its workbook. */
async function linkedExport(page: Page): Promise<Buffer> {
    await openApp(page);
    await setDax(page, RECORDED_QUERY);
    return bytesOf(await exportFile(page, "linked"));
}

test("Copy to clipboard copies a header row and the rows on screen, tab-separated, with numbers unformatted", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await runRecorded(page);
    let lines = await copyResult(page, 10);

    expect(lines).toHaveLength(11);
    expect(lines[0]).toBe("Year\tCategory\tTotal Sales\tMargin %");
    // The grid shows 4,812,300 and 31.2%; the clipboard carries what Excel reads as numbers.
    expect(lines[1]).toBe("2026\tElectronics\t4812300\t0.312");
    expect(lines[10]).toBe("2025\tToys\t884720\t0.338");

    // An export follows the in-place sort and leaves out the rows hidden by the in-place filter.
    await page.evaluate(() => {
        window.__exploreStore!.getState().setGridView({ sort: { column: "[Total Sales]", direction: "asc" }, filters: [{ column: "Date[Year]", excluded: ["2025"] }] });
    });
    await expect(page.getByTestId("row-count")).toHaveText("5 of 10 rows");
    lines = await copyResult(page, 5);
    expect(lines).toEqual([
        "Year\tCategory\tTotal Sales\tMargin %",
        "2026\tToys\t962150\t0.351",
        "2026\tGrocery\t1875020\t0.184",
        "2026\tClothing\t2296410\t0.425",
        "2026\tFurniture\t3104870\t0.278",
        "2026\tElectronics\t4812300\t0.312",
    ]);
});

test("an export with nothing to export is unavailable, with the reason", async ({ page }) => {
    await openApp(page);
    await openExportMenu(page);
    await expect(entry(page, "linked")).toHaveAttribute("aria-disabled", "true");
    await expect(entry(page, "linked")).toContainText("The query is empty.");
    // The model is all the PivotTable export needs.
    await expect(entry(page, "pivot")).toHaveAttribute("aria-disabled", "false");
    await page.keyboard.press("Escape");

    // Query measures with nothing in the output are only a DEFINE block, which Excel could not refresh.
    await setDax(page, "DEFINE\n    MEASURE 'Sales'[Units] =\n        SUM ( Sales[Quantity] )");
    await openExportMenu(page);
    await expect(entry(page, "linked")).toHaveAttribute("aria-disabled", "true");
    await expect(entry(page, "linked")).toContainText("The query only defines measures. Add a column or measure to its output first.");
    await page.keyboard.press("Escape");

    // A query that has not been run can be linked, but has no result to copy or download.
    await setDax(page, RECORDED_QUERY);
    const menu = await openExportMenu(page);
    await expect(entry(page, "linked")).toHaveAttribute("aria-disabled", "false");
    for (const kind of ["copy", "static"] as const) {
        await expect(entry(page, kind)).toHaveAttribute("aria-disabled", "true");
        await expect(entry(page, kind)).toContainText(NO_RESULT);
    }

    // Choosing it does nothing: the menu stays open and nothing is reported.
    await entry(page, "copy").click({ force: true });
    await expect(menu).toBeVisible();
    expect((await appState(page)).notice).toBeNull();
});

test("Static downloads a workbook with headers, numbers stored as numbers and the model's formats", async ({ page }) => {
    await runRecorded(page);
    const download = await exportFile(page, "static");
    expect(download.suggestedFilename()).toBe("Query 1.xlsx");

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await download.path());
    const sheet = workbook.worksheets[0];
    const rowValues = (row: number) => (sheet.getRow(row).values as unknown[]).slice(1);
    expect(sheet.rowCount).toBe(11);
    expect(rowValues(1)).toEqual(["Year", "Category", "Total Sales", "Margin %"]);
    expect(rowValues(2)).toEqual([2026, "Electronics", 4812300, 0.312]);

    // Numeric cells are numbers, so Excel can sum the column; text stays text.
    expect(sheet.getCell("C2").type).toBe(ExcelJS.ValueType.Number);
    expect(sheet.getCell("C2").numFmt).toBe("#,##0");
    expect(sheet.getCell("D2").numFmt).toBe("0.0%");
    expect(sheet.getCell("B2").type).toBe(ExcelJS.ValueType.String);
});

test("Linked table downloads a workbook carrying the model and the query with its row limit, which Open from Excel opens again attached to the builder", async ({ page }) => {
    await openApp(page);
    await setDax(page, RECORDED_QUERY);
    await page.getByTestId("row-limit").fill("50");
    const original = (await appState(page)).tab;
    expect(original.attached).toBe(true);

    // A query is enough: nothing has been run.
    const download = await exportFile(page, "linked");
    expect(download.suggestedFilename()).toBe("Query 1.xlsx");
    const workbook = await bytesOf(download);
    expect(connectionsOf(workbook)).toContain(`Initial Catalog=${RETAIL_MODEL_ID};`);
    // Excel is given the query the model is given here: the builder's, stopped at the row limit.
    expect(connectionsOf(workbook)).toMatch(/EVALUATE_x000d__x000a_TOPN \(_x000d__x000a_ +50,/);

    await openFromExcel(page, workbookFile("Margin by category.xlsx", workbook));

    await expect(page.getByRole("tab", { name: "Margin by category" })).toHaveAttribute("aria-selected", "true");
    const state = await appState(page);
    expect(state.tabCount).toBe(2);
    expect(state.modelId).toBe("retailSales");
    expect(state.tab).toEqual({ name: "Margin by category", dax: RECORDED_QUERY, builder: original.builder, attached: true });
    expect(state.notice).toBeNull();
    await expect(page.getByTestId("builder-notice")).toHaveAttribute("data-state", "attached");
    await expect(page.getByTestId("row-limit")).toHaveValue("50");
});

test("Linked table carries a hand-written query as it is written, with no row limit", async ({ page }) => {
    const handWritten = "EVALUATE\nTOPN ( 3, 'Product' )";
    await openApp(page);
    await setDax(page, handWritten);

    const workbook = await bytesOf(await exportFile(page, "linked"));
    expect(connectionsOf(workbook)).toContain("*/_x000d__x000a_EVALUATE_x000d__x000a_TOPN ( 3, 'Product' )\"");

    await openFromExcel(page, workbookFile("Three products.xlsx", workbook));
    await expect(page.getByRole("tab", { name: "Three products" })).toHaveAttribute("aria-selected", "true");
    const state = await appState(page);
    expect(state.tab).toMatchObject({ dax: handWritten, attached: false });
    await expect(page.getByTestId("row-limit")).toHaveValue("1000");
});

test("Linked table describes a query of columns and model measures to Excel's Power BI pane, and no other query", async ({ page }) => {
    const paneParts = (workbook: Buffer) => Object.keys(unzipSync(new Uint8Array(workbook))).filter((path) => path.startsWith("customXml/item"));
    await openApp(page);

    await setDax(page, "EVALUATE\nSUMMARIZECOLUMNS (\n    'Product'[Category],\n    \"Total Sales\", [Total Sales]\n)");
    const simple = await bytesOf(await exportFile(page, "linked"));
    expect(paneParts(simple).sort()).toEqual(["customXml/item1.xml", "customXml/item2.xml", "customXml/itemProps1.xml", "customXml/itemProps2.xml"]);
    const liveTable = strFromU8(unzipSync(new Uint8Array(simple))["customXml/item2.xml"]);
    expect(liveTable).toContain(`modelGuid="${RETAIL_MODEL_ID}"`);
    expect(liveTable).toContain('"selectedFields":[{"EntityName":"Product","PropertyName":"Category","Aggregate":"None"},{"EntityName":"Sales","PropertyName":"Total Sales","Aggregate":"None","HideTotal":false}]');

    // A filter, a sort and query measures: the pane would drop them, so it is told nothing.
    await setDax(page, RECORDED_QUERY);
    expect(paneParts(await bytesOf(await exportFile(page, "linked")))).toEqual([]);
});

test("a file for another model switches to that model and still opens attached to the builder", async ({ page }) => {
    // Written on Retail Sales, where the builder cannot represent it, then pointed at Finance P&L, where it can.
    const financeQuery = "EVALUATE\nSUMMARIZECOLUMNS (\n    'Account'[Account Group]\n)";
    await openApp(page);
    await setDax(page, financeQuery);
    const workbook = forModel(await bytesOf(await exportFile(page, "linked")), RETAIL_MODEL_ID, FINANCE_MODEL_ID);
    expect(await page.evaluate(() => window.__exploreStore!.getState().metadataByModel.financePnl)).toBeUndefined();

    await openFromExcel(page, workbookFile("Account groups.xlsx", workbook));

    await expect(page.getByTestId("status-model")).toHaveText("Finance P&L");
    await expect(page.getByRole("tab", { name: "Account groups" })).toHaveAttribute("aria-selected", "true");
    const state = await appState(page);
    expect(state.modelId).toBe("financePnl");
    expect(state.tab.dax).toBe(financeQuery);
    expect(state.tab.attached).toBe(true);
    expect(state.tab.builder?.items).toEqual([{ kind: "column", table: "Account", name: "Account Group" }]);
});

test("PivotTable downloads a workbook connected to the model with no query, needing only a model", async ({ page }) => {
    await openApp(page);
    const download = await exportFile(page, "pivot");
    expect(download.suggestedFilename()).toBe("Retail Sales.xlsx");

    const connections = connectionsOf(await bytesOf(download));
    expect(connections).toContain(`Initial Catalog=${RETAIL_MODEL_ID};`);
    expect(connections).toContain('command="Model" commandType="1"');
    expect(connections).not.toContain("EVALUATE");
});

test.describe("open from Excel: files that cannot be opened", () => {
    /** Asserts the error is shown, names what it should, and that no tab was opened and the model was not switched. */
    async function expectRefused(page: Page, ...mentions: string[]) {
        await expect(page.getByTestId("app-notice")).toHaveAttribute("data-kind", "error");
        // Waited for on the page: an earlier file's message may still be showing.
        for (const mention of mentions) await expect(page.getByTestId("app-notice")).toContainText(mention);
        const state = await appState(page);
        expect(state.tabCount).toBe(1);
        expect(state.modelId).toBe("retailSales");
    }

    test("a file for a model that is not registered, or that the viewer cannot use, names the model", async ({ page }) => {
        const workbook = await linkedExport(page);
        await openFromExcel(page, workbookFile("Elsewhere.xlsx", forModel(workbook, RETAIL_MODEL_ID, UNREGISTERED_MODEL_ID)));
        await expectRefused(page, UNREGISTERED_MODEL_ID, "is not available in the app");

        await openFromExcel(page, workbookFile("Suppliers.xlsx", forModel(workbook, RETAIL_MODEL_ID, NO_PERMISSION_MODEL_ID)));
        await expectRefused(page, "Supplier Scorecard", "not available to you");
    });

    test("a file without a query says so, can be chosen again, and a later success takes the error down", async ({ page }) => {
        const linked = await linkedExport(page);
        const pivot = workbookFile("Retail Sales.xlsx", await bytesOf(await exportFile(page, "pivot")));

        await openFromExcel(page, pivot);
        await expectRefused(page, 'No query was found in "Retail Sales.xlsx".');

        await page.getByTestId("app-notice-dismiss").click();
        await expect(page.getByTestId("app-notice")).toHaveCount(0);
        await openFromExcel(page, pivot);
        await expectRefused(page, 'No query was found in "Retail Sales.xlsx".');

        await openFromExcel(page, workbookFile("Margin by category.xlsx", linked));
        await expect(page.getByRole("tab", { name: "Margin by category" })).toHaveAttribute("aria-selected", "true");
        await expect(page.getByTestId("app-notice")).toHaveCount(0);
    });
});

test("where file downloads are not possible, the three file exports are unavailable with the reason and Copy to clipboard still works", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await runRecorded(page, "&downloads=off");
    const menu = await openExportMenu(page);

    await expect(page.getByTestId("export-downloads-reason")).toHaveText(DOWNLOADS_UNAVAILABLE);
    for (const kind of ["static", "linked", "pivot"] as const) {
        await expect(entry(page, kind)).toHaveAttribute("aria-disabled", "true");
        await expect(entry(page, kind)).toHaveAccessibleDescription(DOWNLOADS_UNAVAILABLE);
    }
    await expect(entry(page, "copy")).toHaveAttribute("aria-disabled", "false");

    // Choosing a withheld export starts no download and leaves the menu open.
    let downloads = 0;
    page.on("download", () => downloads++);
    for (const kind of ["static", "linked", "pivot"] as const) await entry(page, kind).click({ force: true });
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");

    expect(await copyResult(page, 10)).toHaveLength(11);
    expect(downloads).toBe(0);
});
