import { expect, test, type Page } from "@playwright/test";
import { currentDax as dax, openApp, RECORDED_QUERY, runQuery, setDax } from "./helpers";

// The editor is driven the way a person drives it: click into it and press keys. What it then holds is read from the app store.

const FORMATTER = "https://api.daxformatter.com/**";

/** Waits for Monaco, which is loaded on demand, to be on screen. */
async function editorReady(page: Page) {
    await expect(page.getByTestId("dax-editor")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await expect(page.locator(".monaco-editor .view-lines")).toBeVisible();
}

async function openEditor(page: Page, dax = "") {
    await openApp(page);
    await editorReady(page);
    if (dax) await setDax(page, dax);
    await focusEditor(page);
}

/** Clicks into the editor and puts the cursor at the start of the query. */
async function focusEditor(page: Page) {
    await page.locator(".monaco-editor .view-lines").click();
    await page.keyboard.press("Control+Home");
}

/** Types at a person's pace: Monaco colours text and closes brackets a moment after each key, not within the same instant. */
async function type(page: Page, text: string) {
    await page.keyboard.type(text, { delay: 40 });
}

/** How many rows the active query's last run returned, or null when it has not succeeded. */
function resultRows(page: Page) {
    return page.evaluate(() => {
        const state = window.__exploreStore!.getState();
        const modelId = state.selectedModelId!;
        const tab = state.tabsByModel[modelId].find((candidate) => candidate.id === state.activeTabByModel[modelId])!;
        return tab.result.outcome?.status === "success" ? tab.result.outcome.result.rows.length : null;
    });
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

const suggestions = (page: Page) => page.locator(".suggest-widget.visible .monaco-list-row");

/** The names in the open suggestion list, without the table shown beside them. */
async function suggestionNames(page: Page): Promise<string[]> {
    await expect(suggestions(page).first()).toBeVisible();
    return suggestions(page).locator(".label-name").allTextContents();
}

const lineNumbers = (page: Page) => page.locator(".monaco-editor .margin-view-overlays .line-numbers");

/** The fold or unfold marker in the gutter beside a line. */
function foldMarker(page: Page, line: number, state: "expanded" | "collapsed") {
    return page
        .locator(".monaco-editor .margin-view-overlays > div")
        .filter({ has: page.locator(".line-numbers", { hasText: new RegExp(`^${line}$`) }) })
        .locator(`.codicon-folding-${state}`);
}

/**
 * Drops a field from the Data pane past the end of a line of the query. The row's own drag start fills the payload, and the
 * editor is sent the events a drop is made of. They are dispatched, not made with the mouse: a mouse drag into the editor,
 * as Playwright makes one, is lost now and then.
 */
async function dropField(page: Page, table: string, id: string, line: number) {
    if ((await page.getByTestId(`table-${table}`).getAttribute("aria-expanded")) !== "true") await page.getByTestId(`table-${table}`).click();
    const box = (await page.locator(".monaco-editor .view-lines").boundingBox())!;
    const point = { x: box.x + 400, y: box.y + (line - 0.5) * 19 };
    await page.getByTestId("region-data").getByTestId(`field-${id}`).evaluate((row, at) => {
        const transfer = new DataTransfer();
        row.dispatchEvent(new DragEvent("dragstart", { dataTransfer: transfer, bubbles: true }));
        const target = document.elementFromPoint(at.x, at.y)!;
        for (const eventType of ["dragenter", "dragover", "drop"]) {
            target.dispatchEvent(new DragEvent(eventType, { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y, dataTransfer: transfer }));
        }
    }, point);
}

test("the app starts in fixture mode, and the editor and its worker load from the app itself with no outside requests", async ({ page }) => {
    const origins = new Set<string>();
    const workers: string[] = [];
    const logs: string[] = [];
    page.on("request", (request) => { if (request.url().startsWith("http")) origins.add(new URL(request.url()).origin); });
    page.on("worker", (worker) => workers.push(worker.url()));
    page.on("console", (message) => logs.push(message.text()));

    await openEditor(page, "// alphabet alpine");
    await expect(page.locator("html")).toHaveAttribute("data-explore-mode", "fixture");
    expect(logs.some((line) => line.includes("[Explore+] starting in fixture mode"))).toBe(true);

    // Completing a word inside a comment is done by Monaco's worker, from the words already in the query.
    await page.keyboard.press("End");
    await type(page, " alp");
    await page.keyboard.press("Control+Space");
    expect(await suggestionNames(page)).toEqual(["alphabet", "alpine"]);

    const appOrigin = new URL(page.url()).origin;
    expect([...origins]).toEqual([appOrigin]);
    expect(workers).toHaveLength(1);
    expect(new URL(workers[0]).origin).toBe(appOrigin);
    expect(workers[0]).toContain("editor.worker");
});

test("keywords, functions, strings, numbers and comments each have their own colour", async ({ page }) => {
    await openEditor(page, 'EVALUATE // rows\nROW ( "n", 42 )');
    const colourOf = (text: string) => page.locator(".monaco-editor .view-line span > span").getByText(text, { exact: true }).evaluate((element) => getComputedStyle(element).color);

    const colours = [await colourOf("EVALUATE"), await colourOf("ROW"), await colourOf('"n"'), await colourOf("42"), await colourOf("// rows")];
    expect(new Set(colours).size).toBe(5);
});

test("the right-click menu is drawn in the theme's colours, with a shadow to set it apart from the editor", async ({ page }) => {
    await openEditor(page, RECORDED_QUERY);
    await page.locator(".monaco-editor .view-lines").click({ button: "right" });
    const menu = page.locator(".monaco-menu-container");
    await expect(menu.getByText("Copy", { exact: true })).toBeVisible();

    // Monaco attaches the menu beside the editor, so it has the theme's colours only if its host passes them down
    expect(await menu.evaluate((element) => getComputedStyle(element).getPropertyValue("--vscode-menu-background").trim())).toBe("#ffffff");
    expect(await menu.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe("none");
    await page.keyboard.press("Escape");
    await expect(menu.getByText("Copy", { exact: true })).toBeHidden();
});

test("a block folds and unfolds from the gutter, and a folded query still runs in full", async ({ page }) => {
    await openEditor(page, RECORDED_QUERY);
    await expect(lineNumbers(page)).toHaveCount(15);

    // Line 8 is SUMMARIZECOLUMNS; lines 9 to 13 are its arguments.
    await foldMarker(page, 8, "expanded").click();
    await expect(lineNumbers(page)).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8", "14", "15"]);
    expect(await dax(page)).toBe(RECORDED_QUERY);

    await runQuery(page);
    expect(await resultRows(page)).toBe(10);

    await foldMarker(page, 8, "collapsed").click();
    await expect(lineNumbers(page)).toHaveCount(15);
});

test("completion lists the model's measures after a bracket and a table's columns after its name, and inserts the reference", async ({ page }) => {
    await openEditor(page);
    await type(page, "[Tot");

    const names = await suggestionNames(page);
    expect(names).toEqual(expect.arrayContaining(["Total Sales", "Total Cost"]));
    expect(names).not.toContain("Margin");
    expect(names).not.toContain("Category");
    await suggestions(page).filter({ hasText: "Total Sales" }).click();
    expect(await dax(page)).toBe("[Total Sales]");

    await type(page, " 'Product'[");
    expect((await suggestionNames(page)).sort()).toEqual(["Brand", "Category", "Product", "ProductKey", "Subcategory", "Unit Cost"]);
    await type(page, "Un");
    await page.keyboard.press("Enter");
    expect(await dax(page)).toBe("[Total Sales] 'Product'[Unit Cost]");
});

test.describe("find and replace", () => {
    test("a regular expression with a capture group replaces every match, and the match count is shown", async ({ page }) => {
        await openEditor(page, RECORDED_QUERY);
        await page.getByTestId("editor-replace").click();

        const widget = page.locator(".monaco-editor .find-widget.visible");
        await expect(widget).toBeVisible();
        await type(page, "\\[Total (\\w+)\\]");
        await expect(widget.locator(".matchesCount")).toHaveText("No results");

        // Alt+R turns the regular expression option on; Enter goes to a match, which is then the current one.
        await page.keyboard.press("Alt+r");
        await expect(widget.locator(".matchesCount")).toHaveText(/ of 5$/);
        await page.keyboard.press("Enter");
        await expect(widget.locator(".matchesCount")).toHaveText(/^[1-5] of 5$/);

        await page.keyboard.press("Tab");
        await type(page, "[Net $1]");
        await page.keyboard.press("Control+Alt+Enter");

        const expected = RECORDED_QUERY.replace(/\[Total (\w+)\]/g, "[Net $1]");
        expect(expected).toContain("[Net Sales] - [Net Cost]");
        expect(await dax(page)).toBe(expected);
    });

    test("a find button's tooltip shows in full and does not stop the button being clicked", async ({ page }) => {
        await openEditor(page, RECORDED_QUERY);
        // With the model view on, the editor is narrow and away from the window's right edge, where a tooltip has least room.
        await page.getByTestId("view-toggle-model").click();
        await focusEditor(page);
        await page.keyboard.press("Control+f");
        const widget = page.locator(".monaco-editor .find-widget.visible");

        await widget.locator(".codicon-widget-close").hover();
        // Above the top row of the find control is the view's header: the tooltip lies over it, not cut off under it.
        await expect(page.locator(".monaco-hover.workbench-hover", { hasText: "Close (Escape)" })).toBeInViewport({ ratio: 0.99 });

        // A press where the pointer already is, as a person makes it: it lands on whatever is on top there.
        await page.mouse.down();
        await page.mouse.up();
        await expect(widget).toBeHidden();
    });
});

test("the ribbon's Comment, Uncomment, Find and Command palette act on the editor, and are off while the DAX view is hidden", async ({ page }) => {
    await openEditor(page, "EVALUATE\nSales\nORDER BY 1");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+End");

    await page.getByTestId("editor-comment").click();
    expect(await dax(page)).toBe("// EVALUATE\n// Sales\nORDER BY 1");
    await page.getByTestId("editor-uncomment").click();
    expect(await dax(page)).toBe("EVALUATE\nSales\nORDER BY 1");

    await page.getByTestId("editor-find").click();
    await expect(page.locator(".monaco-editor .find-widget.visible")).toBeVisible();
    await page.keyboard.press("Escape");

    // The palette lists the app's own commands beside the editor's.
    await page.getByTestId("editor-palette").click();
    await type(page, "Run Query");
    await expect(page.locator(".quick-input-widget .monaco-list-row").first()).toContainText("Run Query");
    await page.keyboard.press("Escape");

    await page.getByTestId("view-toggle-dax").click();
    await expect(page.getByTestId("dax-editor")).toHaveCount(0);
    for (const command of ["format", "comment", "uncomment", "find", "replace", "palette"]) {
        await expect(page.getByTestId(`editor-${command}`)).toBeDisabled();
    }

    // Showing the view again brings the query back.
    await page.getByTestId("view-toggle-dax").click();
    await editorReady(page);
    await expect(page.locator(".monaco-editor .view-lines")).toContainText("ORDER BY 1");
    await expect(page.getByTestId("editor-find")).toBeEnabled();
});

test.describe("keys", () => {
    test("Ctrl+Down moves the line down and Ctrl+Up moves it back", async ({ page }) => {
        await openEditor(page, "one\ntwo\nthree");
        await page.keyboard.press("Control+ArrowDown");
        expect(await dax(page)).toBe("two\none\nthree");
        await page.keyboard.press("Control+ArrowDown");
        expect(await dax(page)).toBe("two\nthree\none");

        await page.keyboard.press("Control+ArrowUp");
        expect(await dax(page)).toBe("two\none\nthree");
    });

    test("Ctrl+Shift+Down and Ctrl+Shift+Up add a cursor on the next line, so typing inserts on each", async ({ page }) => {
        await openEditor(page, "a\nb\nc\nd");
        await page.keyboard.press("Control+Shift+ArrowDown");
        await page.keyboard.press("Control+Shift+ArrowDown");
        await type(page, "x");
        expect(await dax(page)).toBe("xa\nxb\nxc\nd");

        // The same key upwards, from the end of the last line: the new cursor is at the same column on the line above.
        await page.keyboard.press("Escape");
        await page.keyboard.press("Control+End");
        await page.keyboard.press("Control+Shift+ArrowUp");
        await type(page, "!");
        expect(await dax(page)).toBe("xa\nxb\nx!c\nd!");
    });

    test("Ctrl+Enter runs the query without changing it", async ({ page }) => {
        await openEditor(page, RECORDED_QUERY);
        await page.keyboard.press("Control+Enter");

        await expect.poll(() => resultRows(page)).toBe(10);
        expect(await dax(page)).toBe(RECORDED_QUERY);
    });

    test("Ctrl+Plus, Ctrl+Minus, Ctrl+0 and Ctrl with the wheel size the editor text only, the size is remembered, and outside the editor the key is the browser's", async ({ page }) => {
        const fontSize = (selector: string) => page.locator(selector).first().evaluate((element) => getComputedStyle(element).fontSize);
        // The size the editor's text is drawn at: 12px at 100%, and 1.2px more for each step of 10%.
        const editorText = page.locator(".monaco-editor .view-lines");
        await openEditor(page, RECORDED_QUERY);
        await expect(editorText).toHaveCSS("font-size", "12px");
        const ribbonBefore = await fontSize("[data-testid=region-ribbon] .tb");

        await page.keyboard.press("Control+=");
        await expect(editorText).toHaveCSS("font-size", "13.2px");
        expect(await fontSize("[data-testid=region-ribbon] .tb")).toBe(ribbonBefore);
        expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);

        // Ctrl+Plus as typed on a keyboard where plus needs Shift, and on the number pad.
        await page.keyboard.press("Control+Shift+=");
        await expect(editorText).toHaveCSS("font-size", "14.4px");
        await page.keyboard.press("Control+NumpadAdd");
        await expect(editorText).toHaveCSS("font-size", "15.6px");
        await page.keyboard.press("Control+-");
        await expect(editorText).toHaveCSS("font-size", "14.4px");
        await page.keyboard.press("Control+NumpadSubtract");
        await expect(editorText).toHaveCSS("font-size", "13.2px");

        await page.keyboard.press("Control+0");
        await expect(editorText).toHaveCSS("font-size", "12px");

        const box = (await editorText.boundingBox())!;
        await page.mouse.move(box.x + 100, box.y + 100);
        await page.keyboard.down("Control");
        await page.mouse.wheel(0, -100);
        await page.keyboard.up("Control");
        await expect(editorText).toHaveCSS("font-size", "13.2px");

        // With focus outside the editor the key is not taken, so the browser's own zoom still works.
        await page.evaluate(() => {
            const seen = window as unknown as { zoomKeys: boolean[] };
            seen.zoomKeys = [];
            // Looked at once the key has been through every handler: was it taken, or left for the browser?
            window.addEventListener("keydown", (event) => { if (event.key === "=") setTimeout(() => seen.zoomKeys.push(event.defaultPrevented)); }, true);
        });
        await page.getByTestId("row-limit").focus();
        await page.keyboard.press("Control+=");
        await expect.poll(() => page.evaluate(() => (window as unknown as { zoomKeys: boolean[] }).zoomKeys)).toEqual([false]);
        await expect(editorText).toHaveCSS("font-size", "13.2px");

        // The size is remembered with the layout.
        await page.reload();
        await editorReady(page);
        await expect(editorText).toHaveCSS("font-size", "13.2px");
    });
});

test.describe("Format Query", () => {
    const cors = { "access-control-allow-origin": "*" };

    test("the first use asks before sending the query, formats on agreement, and can be undone", async ({ page }) => {
        const sent: unknown[] = [];
        await page.route(FORMATTER, async (route) => {
            sent.push(route.request().postDataJSON());
            await route.fulfill({ json: { formatted: "EVALUATE\r\n    Sales\r\n", errors: [] }, headers: cors });
        });
        await openEditor(page, "evaluate sales");

        // Declining sends nothing and changes nothing.
        await page.getByTestId("editor-format").click();
        const consent = page.getByTestId("format-consent");
        await expect(consent).toContainText("daxformatter.com");
        await page.getByTestId("format-consent-cancel").click();
        await expect(consent).toBeHidden();
        expect(sent).toEqual([]);
        expect(await dax(page)).toBe("evaluate sales");

        // Having declined, the viewer is asked again; agreeing formats.
        await page.getByTestId("editor-format").click();
        await page.getByTestId("format-consent-agree").click();
        await expect.poll(() => dax(page)).toBe("EVALUATE\n    Sales");
        expect(sent).toEqual([{ Dax: "evaluate sales", ListSeparator: ",", DecimalSeparator: ".", MaxLineLength: 0, SkipSpaceAfterFunctionName: 0 }]);
        await expect(page.locator(".monaco-editor .view-lines")).toContainText("EVALUATE");

        await focusEditor(page);
        await page.keyboard.press("Control+z");
        expect(await dax(page)).toBe("evaluate sales");

        // Agreement is remembered: Shift+Alt+F formats straight away.
        await page.keyboard.press("Shift+Alt+f");
        await expect.poll(() => dax(page)).toBe("EVALUATE\n    Sales");
        await expect(consent).toBeHidden();
        expect(sent).toHaveLength(2);
    });

    test("a failure leaves the query unchanged and says why", async ({ page }) => {
        await page.route(FORMATTER, (route) => route.fulfill({ status: 503, body: "unavailable", headers: cors }));
        await openEditor(page, "evaluate (");

        await page.getByTestId("editor-format").click();
        await page.getByTestId("format-consent-agree").click();
        await expect(page.getByTestId("app-notice")).toHaveAttribute("data-kind", "error");
        await expect(page.getByTestId("app-notice")).toContainText("Formatting failed.");
        expect(await dax(page)).toBe("evaluate (");
    });
});

test("fields dragged from the Data pane are inserted as quoted references where they are dropped", async ({ page }) => {
    await openEditor(page, "EVALUATE\n\n");

    await dropField(page, "Product", "Product[Unit Cost]", 2);
    await expect.poll(() => dax(page)).toBe("EVALUATE\n'Product'[Unit Cost]\n");

    // Typing carries on after the reference that was dropped.
    await dropField(page, "Sales", "[Margin %]", 3);
    await expect.poll(() => dax(page)).toBe("EVALUATE\n'Product'[Unit Cost]\n[Margin %]");
    await type(page, " + 1");
    expect(await dax(page)).toBe("EVALUATE\n'Product'[Unit Cost]\n[Margin %] + 1");
});

test.describe("the editor and the app store", () => {
    test("each query tab keeps its own text, cursor and undo history", async ({ page }) => {
        await openEditor(page);
        await type(page, "EVALUATE Sales");
        await page.keyboard.press("Home");

        const firstTab = await page.evaluate(() => {
            const state = window.__exploreStore!.getState();
            const first = state.activeTabByModel[state.selectedModelId!];
            state.newTab();
            return first;
        });
        await expect(page.locator(".monaco-editor .view-lines")).not.toContainText("EVALUATE");
        await page.locator(".monaco-editor").click();
        await type(page, "EVALUATE Product");
        expect(await dax(page)).toBe("EVALUATE Product");

        await page.evaluate((id) => window.__exploreStore!.getState().setActiveTab(id), firstTab);
        await expect(page.locator(".monaco-editor .view-lines")).toContainText("EVALUATE Sales");
        // The cursor is back at the start of the line, where it was left.
        await page.locator(".monaco-editor textarea, .monaco-editor .native-edit-context").first().focus();
        await type(page, "X");
        expect(await dax(page)).toBe("XEVALUATE Sales");
        // Undo reaches back through what was typed before the other tab was opened, and no further.
        for (let i = 0; i < 6 && (await dax(page)) !== ""; i++) await page.keyboard.press("Control+z");
        expect(await dax(page)).toBe("");
        await page.keyboard.press("Control+z");
        expect(await dax(page)).toBe("");
    });

    test("a change made outside the editor shows in it, keeps the cursor and can be undone", async ({ page }) => {
        await openEditor(page);
        await type(page, "EVALUATE Sales");

        // As the builder would: the text changes ahead of the cursor.
        await setDax(page, "// by the builder\nEVALUATE Sales");
        await expect(lineNumbers(page)).toHaveCount(2);
        await type(page, "X");
        expect(await dax(page)).toBe("// by the builder\nEVALUATE SalesX");

        await page.keyboard.press("Control+z");
        await page.keyboard.press("Control+z");
        expect(await dax(page)).toBe("EVALUATE Sales");
    });

    test("a read-only preview cannot be edited or dropped into, but still runs", async ({ page }) => {
        await openEditor(page, RECORDED_QUERY);
        await previewAsVersion(page);
        await dropField(page, "Sales", "[Order Count]", 1);
        await focusEditor(page);
        await type(page, "x");
        expect(await dax(page)).toBe(RECORDED_QUERY);

        await page.keyboard.press("Control+Enter");
        await expect.poll(() => resultRows(page)).toBe(10);
    });
});
