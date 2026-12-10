import { columnRef, measureRef } from "@/builder/tokenizer";
import { FORMAT_AVAILABLE, formatDax } from "@/editor/format-dax";
import { canDownloadFiles } from "@/excel/download";
import type { ConnectorQueryResult, ExecuteQuery } from "@/model/rayfin/client";
import { METADATA_QUERIES } from "@/model/rayfin/metadata-mapping";
import type { RegisteredModel } from "@/model/types";

/** One line of the report. `manual` means a person has to look at the outcome (a download, a file opened in Excel). */
export interface CheckResult {
    readonly check: string;
    readonly status: "ok" | "failed" | "manual" | "skipped";
    readonly detail: string;
}

function describe(result: ConnectorQueryResult): { ok: boolean; detail: string } {
    if (result.status === "success") return { ok: true, detail: `${result.table.rows.length} rows, ${result.table.columns.length} columns` };
    return { ok: false, detail: `${result.error.category}: ${result.error.message}` };
}

function recordsOf(result: ConnectorQueryResult): Record<string, unknown>[] {
    if (result.status !== "success") return [];
    const names = result.table.columns.map((column) => column.name.replace(/^\[(.*)\]$/, "$1"));
    return result.table.rows.map((row) => Object.fromEntries(names.map((name, index) => [name, row[index]])));
}

/**
 * Runs the checks from docs/feasibility.md that need the deployed app: what the connector allows
 * this viewer to do, and what the frame the app runs in allows. Each check reports rather than throws.
 */
export async function runPlatformChecks(execute: ExecuteQuery, model: RegisteredModel, models: readonly RegisteredModel[]): Promise<CheckResult[]> {
    const results: CheckResult[] = [];
    const add = (check: string, status: CheckResult["status"], detail: string) => results.push({ check, status, detail });

    // Spike 1: the INFO.VIEW functions through the connector, as this viewer.
    let measures: Record<string, unknown>[] = [];
    for (const [name, query] of Object.entries(METADATA_QUERIES)) {
        const result = await execute(model.id, { query });
        const { ok, detail } = describe(result);
        add(`INFO.VIEW ${name}`, ok ? "ok" : "failed", detail);
        if (name === "measures") measures = recordsOf(result);
    }
    const withExpression = measures.filter((measure) => typeof measure.Expression === "string" && measure.Expression.trim() !== "").length;
    add("Measure definitions readable", measures.length === 0 ? "skipped" : withExpression > 0 ? "ok" : "failed", `${withExpression} of ${measures.length} measures came back with an expression`);

    // Spike 2: more than one semantic model connector in one app.
    if (models.length < 2) add("Second model connector", "skipped", "Only one model is registered.");
    for (const other of models.filter((m) => m.id !== model.id)) {
        const { ok, detail } = describe(await execute(other.id, { query: `EVALUATE ROW ( "ok", 1 )`, resultSetRowCountLimit: 1 }));
        add(`Second model connector: ${other.name}`, ok ? "ok" : "failed", detail);
    }

    // Spike 3: a query-scoped definition overriding a model measure.
    const measure = measures.find((m) => m.IsHidden !== true && typeof m.Name === "string" && typeof m.Table === "string");
    if (!measure) {
        add("DEFINE MEASURE override", "skipped", "The model returned no visible measure to override.");
    } else {
        const reference = measureRef(measure.Name as string);
        const query = `DEFINE\n    MEASURE ${columnRef(measure.Table as string, measure.Name as string)} =\n        42\n\nEVALUATE\nROW ( "v", ${reference} )`;
        const result = await execute(model.id, { query });
        const value = result.status === "success" ? result.table.rows[0]?.[0] : undefined;
        add("DEFINE MEASURE override", value === 42 ? "ok" : "failed", result.status === "success" ? `Overrode ${reference}; the query returned ${JSON.stringify(value)} (expected 42)` : describe(result).detail);
    }

    // The row limit and a deliberate error, to see how the deployed route reports each.
    const limited = await execute(model.id, { query: METADATA_QUERIES.columns, resultSetRowCountLimit: 2 });
    add("Row limit of 2", limited.status === "success" && limited.table.rows.length === 2 ? "ok" : "failed", describe(limited).detail);
    const broken = await execute(model.id, { query: "EVALUATE ThisTableDoesNotExist" });
    add("DAX error reporting", broken.status === "error" && broken.error.category === "query" ? "ok" : "failed", broken.status === "error" ? `category "${broken.error.category}": ${broken.error.message}` : "The query unexpectedly succeeded.");

    // Spike 4: Fabric IQ needs its own connector, which is not registered.
    add("Fabric IQ connector", "skipped", "No fabriciqmcp connector is registered in this app.");

    // Spike 6: an outbound call to DAX Formatter from inside the frame, with a fixed query. A deployment
    // that has Format off makes no call outside Fabric, so the check is skipped there.
    if (FORMAT_AVAILABLE) {
        const formatted = await formatDax(`EVALUATE ROW ( "a", 1 )`);
        add("DAX Formatter call", formatted.status === "ok" ? "ok" : "failed", formatted.status === "ok" ? `Formatted text returned: ${JSON.stringify(formatted.text)}` : formatted.message);
    } else {
        add("DAX Formatter call", "skipped", "Format is turned off for this app.");
    }

    // What the frame allows.
    let frame = "top-level window";
    if (window.self !== window.top) {
        try {
            const sandbox = window.frameElement?.getAttribute("sandbox");
            frame = window.frameElement ? `framed, same origin, sandbox=${JSON.stringify(sandbox)}` : "framed, cross-origin (frame attributes not readable)";
        } catch {
            frame = "framed, cross-origin (frame attributes not readable)";
        }
    }
    add("Frame", "ok", `${frame}; app thinks downloads are ${canDownloadFiles() ? "possible" : "blocked"}`);
    try {
        await navigator.clipboard.writeText("Explore+ clipboard check");
        add("Clipboard write", "ok", "navigator.clipboard.writeText resolved.");
    } catch (error) {
        add("Clipboard write", "failed", error instanceof Error ? error.message : String(error));
    }
    add("File download (spike 5)", "manual", "Use 'Download a test file' below and note whether the file arrived.");
    add("Linked workbook in Excel (spike 7)", "manual", "Use 'Download a linked workbook' below, open it in Excel, and note whether the table loads a row and whether the connection's command text still starts with the explore+ comment.");
    return results;
}
