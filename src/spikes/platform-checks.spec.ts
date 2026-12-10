import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectorQueryResult, ExecuteQuery } from "@/model/rayfin/client";
import { METADATA_QUERIES } from "@/model/rayfin/metadata-mapping";
import type { RegisteredModel } from "@/model/types";
import { runPlatformChecks } from "./platform-checks";

const model: RegisteredModel = { id: "model1", name: "Sales", workspaceName: "W", workspaceId: "w", modelId: "m" };

function ok(columns: string[], rows: unknown[][]): ConnectorQueryResult {
    return { status: "success", table: { columns: columns.map((name) => ({ name, dataType: "String" })), rows } };
}

/** A connector that behaves like a healthy model for a viewer with write permission. */
const healthy: ExecuteQuery = async (_name, { query, resultSetRowCountLimit }) => {
    if (query === METADATA_QUERIES.measures) return ok(["[Name]", "[Table]", "[Expression]", "[IsHidden]"], [["Total Cost", "_Measures", "SUM ( Orders[Cost] )", false]]);
    if (query === METADATA_QUERIES.columns) return ok(["[Name]"], resultSetRowCountLimit === 2 ? [["a"], ["b"]] : [["a"], ["b"], ["c"]]);
    if (query.startsWith("EVALUATE INFO.VIEW")) return ok(["[Name]"], [["x"]]);
    if (query.includes("ThisTableDoesNotExist")) return { status: "error", error: { category: "query", message: "Failed to resolve name" } };
    if (query.startsWith("DEFINE")) return ok(["[v]"], [[42]]);
    return ok(["[ok]"], [[1]]);
};

afterEach(() => vi.unstubAllGlobals());

function byCheck(results: Awaited<ReturnType<typeof runPlatformChecks>>) {
    return Object.fromEntries(results.map((result) => [result.check, result]));
}

describe("platform checks", () => {
    it("reports each check for a healthy model and never throws", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ formatted: "EVALUATE\nROW ( \"a\", 1 )", errors: [] }), { status: 200 })));
        const results = byCheck(await runPlatformChecks(healthy, model, [model]));

        for (const name of ["tables", "columns", "measures", "relationships"]) expect(results[`INFO.VIEW ${name}`].status).toBe("ok");
        expect(results["Measure definitions readable"]).toMatchObject({ status: "ok", detail: "1 of 1 measures came back with an expression" });
        expect(results["Second model connector"].status).toBe("skipped");
        expect(results["DEFINE MEASURE override"].status).toBe("ok");
        expect(results["DEFINE MEASURE override"].detail).toContain("[Total Cost]");
        expect(results["Row limit of 2"].status).toBe("ok");
        expect(results["DAX error reporting"].status).toBe("ok");
        expect(results["DAX Formatter call"].status).toBe("ok");
        expect(results["File download (spike 5)"].status).toBe("manual");
        expect(results["Linked workbook in Excel (spike 7)"].status).toBe("manual");
    });

    it("reports what a Build-only viewer would see when INFO.VIEW is refused and the formatter is unreachable", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
        const refused: ExecuteQuery = async (name, input) =>
            input.query.startsWith("EVALUATE INFO.VIEW") ? { status: "error", error: { category: "query", message: "requires admin permissions" } } : healthy(name, input);
        const results = byCheck(await runPlatformChecks(refused, model, [model]));

        expect(results["INFO.VIEW tables"]).toMatchObject({ status: "failed", detail: "query: requires admin permissions" });
        expect(results["Measure definitions readable"].status).toBe("skipped");
        expect(results["DEFINE MEASURE override"].status).toBe("skipped");
        expect(results["DAX Formatter call"].status).toBe("failed");
    });

    it("probes every other registered model", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
        const second: RegisteredModel = { ...model, id: "other", name: "Other" };
        const results = byCheck(await runPlatformChecks(healthy, model, [model, second]));
        expect(results["Second model connector: Other"].status).toBe("ok");
    });
});
