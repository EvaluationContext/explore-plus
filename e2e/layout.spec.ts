import { expect, test } from "@playwright/test";
import { openApp } from "./helpers";

test("the regions are in their positions and nothing is docked on the right", async ({ page }) => {
    await openApp(page);
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    const [ribbon, queries, data, canvas, results, tabs, status] = await Promise.all(
        ["region-ribbon", "region-queries", "region-data", "region-canvas", "region-results", "region-tabs", "region-status"].map(box),
    );
    const viewport = page.viewportSize()!;

    expect(ribbon.y).toBeLessThan(queries.y);
    expect(queries.x).toBeLessThan(data.x);
    expect(data.x + data.width).toBeLessThanOrEqual(canvas.x + 1);
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(results.y + 1);
    expect(results.y + results.height).toBeLessThanOrEqual(tabs.y + 1);
    expect(tabs.y + tabs.height).toBeLessThanOrEqual(status.y + 1);
    // The canvas, results and tabs run to the right edge: no pane sits to their right.
    for (const region of [canvas, results, tabs]) expect(Math.round(region.x + region.width)).toBe(viewport.width);
});

test("the view switcher shows views side by side in the order builder, DAX, model, and keeps the last one on", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("view-toggle-model").click();
    await page.getByTestId("view-toggle-builder").click();

    await expect(page.getByTestId("view-builder")).toHaveCount(0);
    const dax = (await page.getByTestId("view-dax").boundingBox())!;
    const model = (await page.getByTestId("view-model").boundingBox())!;
    expect(dax.x).toBeLessThan(model.x);
    expect(Math.abs(dax.y - model.y)).toBeLessThan(2);

    await page.getByTestId("view-toggle-model").click();
    await expect(page.getByTestId("view-model")).toHaveCount(0);
    await page.getByTestId("view-toggle-dax").click();
    await expect(page.getByTestId("view-toggle-dax")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("view-dax")).toBeVisible();
});

test("each side pane and the results collapse on their own, and the canvas takes the space", async ({ page }) => {
    await openApp(page);
    const canvas = async () => (await page.getByTestId("region-canvas").boundingBox())!;
    const start = await canvas();

    await page.getByRole("button", { name: "Collapse Data pane" }).click();
    await expect(page.getByTestId("region-data")).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByTestId("region-queries")).toHaveAttribute("data-collapsed", "false");
    const withoutData = await canvas();
    expect(withoutData.width).toBeGreaterThan(start.width);

    await page.getByRole("button", { name: "Collapse Queries pane" }).click();
    await expect(page.getByTestId("region-queries")).toHaveAttribute("data-collapsed", "true");
    expect((await canvas()).width).toBeGreaterThan(withoutData.width);

    await page.getByRole("button", { name: "Collapse results" }).click();
    await expect(page.getByTestId("region-results")).toHaveAttribute("data-collapsed", "true");
    expect((await canvas()).height).toBeGreaterThan(start.height);

    await page.getByRole("button", { name: "Expand Data pane" }).click();
    await expect(page.getByTestId("region-data")).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByTestId("region-queries")).toHaveAttribute("data-collapsed", "true");
});

test("layout choices survive a reload", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Collapse Queries pane" }).click();
    await page.getByTestId("view-toggle-model").click();

    await page.reload();
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales");
    await expect(page.getByTestId("region-queries")).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByTestId("view-model")).toBeVisible();
});

test("dragging the divider between two views resizes them, and the sizes survive a reload", async ({ page }) => {
    await openApp(page);
    const width = async (view: string) => (await page.getByTestId(`view-${view}`).boundingBox())!.width;
    const before = { builder: await width("builder"), dax: await width("dax") };

    const divider = (await page.getByRole("separator", { name: "Resize Builder and DAX query" }).boundingBox())!;
    const at = { x: divider.x + divider.width / 2, y: divider.y + divider.height / 2 };
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x - 120, at.y, { steps: 4 });
    await page.mouse.up();

    // The builder gives up what the editor gains. Within a pixel: the sizes are kept as shares of the canvas.
    const resized = async () => {
        expect(Math.abs((await width("builder")) - (before.builder - 120))).toBeLessThan(1);
        expect(Math.abs((await width("dax")) - (before.dax + 120))).toBeLessThan(1);
    };
    await resized();

    await page.reload();
    await expect(page.getByTestId("status-model")).toHaveText("Retail Sales");
    await resized();
});
