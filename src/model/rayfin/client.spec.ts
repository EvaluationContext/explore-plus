import { describe, expect, it, vi } from "vitest";
import { validateMetadata } from "../validate-metadata";
import { ModelError, type RegisteredModel } from "../types";
import { RayfinModelClient, type ConnectorQueryResult, type ExecuteQuery } from "./client";
import { visibleTables } from "../visible";
import { buildMetadata, mapModelDataType, mapResultDataType, METADATA_QUERIES, type RawTable } from "./metadata-mapping";

const model: RegisteredModel = { id: "model1", name: "Sales", workspaceName: "W", workspaceId: "w", modelId: "m" };

function table(columns: [string, string][], rows: unknown[][]): RawTable {
    return { columns: columns.map(([name, dataType]) => ({ name, dataType })), rows };
}

// Shapes and values as a real model returned them through the connector.
const raw = {
    tables: table(
        [["[ID]", "Int64"], ["[Name]", "String"], ["[Description]", "String"], ["[IsHidden]", "Boolean"]],
        [[10, "_Measures", null, false], [20, "Orders", "One row per order line", false], [30, "Customers", null, false], [40, "Internal", null, true]],
    ),
    columns: table(
        [["[Name]", "String"], ["[Table]", "String"], ["[DataType]", "String"], ["[Description]", "String"], ["[IsHidden]", "Boolean"], ["[Type]", "String"], ["[FormatString]", "String"]],
        [
            ["RowNumber-2662979B-1795-4F74-8F37-6A1BA8059B61", "Orders", "Integer", null, true, "RowNumber", null],
            ["CustomerKey", "Orders", "Integer", null, true, "Data", null],
            ["OrderDate", "Orders", "Date", null, false, "Data", "General Date"],
            ["Quantity", "Orders", "Integer", null, false, "Data", "0"],
            ["UnitPrice", "Orders", "Number", null, false, "Data", null],
            ["CustomerKey", "Customers", "Integer", null, false, "Data", null],
            ["Country", "Customers", "Text", "Where the customer is based", false, "Data", null],
            ["IsActive", "Customers", "True/False", null, false, "Data", null],
            ["Secret", "Internal", "Text", null, false, "Data", null],
        ],
    ),
    measures: table(
        [["[Name]", "String"], ["[Table]", "String"], ["[DataType]", "String"], ["[Expression]", "String"], ["[FormatString]", "String"], ["[IsHidden]", "Boolean"], ["[Description]", "String"]],
        [
            ["Total Cost", "_Measures", "Number", "\nSUMX ( Orders, Orders[Quantity] * Orders[UnitPrice] )", null, false, null],
            ["Hidden One", "_Measures", "Number", "1", null, true, null],
        ],
    ),
    relationships: table(
        [["[IsActive]", "Boolean"], ["[CrossFilteringBehavior]", "String"], ["[FromTable]", "String"], ["[FromColumn]", "String"], ["[FromCardinality]", "String"], ["[ToTable]", "String"], ["[ToColumn]", "String"], ["[ToCardinality]", "String"]],
        [
            [true, "OneDirection", "Orders", "CustomerKey", "Many", "Customers", "CustomerKey", "One"],
            [false, "BothDirections", "Orders", "OrderDate", "Many", "Customers", "CustomerKey", "One"],
            [true, "OneDirection", "Orders", "CustomerKey", "Many", "Internal", "Secret", "One"],
        ],
    ),
};

function success(result: RawTable): ConnectorQueryResult {
    return { status: "success", table: result, requestId: "r" };
}

function failure(category: string, message: string, httpStatus?: number): ConnectorQueryResult {
    return { status: "error", error: { category, message, ...(httpStatus ? { httpStatus } : {}) } };
}

const metadataExecutor: ExecuteQuery = async (_name, { query }) => {
    const key = (Object.keys(METADATA_QUERIES) as (keyof typeof METADATA_QUERIES)[]).find((k) => METADATA_QUERIES[k] === query);
    return key ? success(raw[key]) : failure("query", "unexpected query");
};

describe("mapping INFO.VIEW results to model metadata", () => {
    const metadata = buildMetadata(raw);

    const flags = (objects: readonly { name: string; isHidden: boolean }[]) => objects.map((o) => [o.name, o.isHidden]);
    const names = (objects: readonly { name: string }[]) => objects.map((o) => o.name);

    it("keeps hidden tables and fields, flagged as hidden, and leaves out the row-number column", () => {
        expect(flags(metadata.tables)).toEqual([["_Measures", false], ["Orders", false], ["Customers", false], ["Internal", true]]);
        expect(flags(metadata.tables.find((t) => t.name === "Orders")!.columns)).toEqual([["CustomerKey", true], ["OrderDate", false], ["Quantity", false], ["UnitPrice", false]]);
        expect(flags(metadata.tables.find((t) => t.name === "_Measures")!.measures)).toEqual([["Total Cost", false], ["Hidden One", true]]);
    });

    it("offers a viewer only what is not hidden", () => {
        const offered = visibleTables(metadata);
        expect(names(offered)).toEqual(["_Measures", "Orders", "Customers"]);
        expect(names(offered.find((t) => t.name === "Orders")!.columns)).toEqual(["OrderDate", "Quantity", "UnitPrice"]);
        expect(names(offered.find((t) => t.name === "_Measures")!.measures)).toEqual(["Total Cost"]);
        // The same answer each time it is asked, so nothing that depends on it is redrawn.
        expect(visibleTables(metadata)).toBe(offered);
    });

    it("maps data types, format strings, descriptions and trimmed expressions", () => {
        const orders = metadata.tables.find((t) => t.name === "Orders")!;
        expect(orders.description).toBe("One row per order line");
        expect(orders.columns.map((c) => c.dataType)).toEqual(["int64", "dateTime", "int64", "double"]);
        expect(orders.columns.find((c) => c.name === "Quantity")!.formatString).toBe("0");
        const customers = metadata.tables.find((t) => t.name === "Customers")!;
        expect(customers.columns.map((c) => c.dataType)).toEqual(["int64", "string", "boolean"]);
        expect(customers.columns[1].description).toBe("Where the customer is based");
        const measure = metadata.tables[0].measures[0];
        expect(measure).toMatchObject({ dataType: "double", expression: "SUMX ( Orders, Orders[Quantity] * Orders[UnitPrice] )" });
    });

    it("maps relationships, with the one to a hidden table", () => {
        expect(metadata.relationships).toEqual([
            { fromTable: "Orders", fromColumn: "CustomerKey", fromCardinality: "many", toTable: "Customers", toColumn: "CustomerKey", toCardinality: "one", isActive: true, crossFilter: "single" },
            { fromTable: "Orders", fromColumn: "OrderDate", fromCardinality: "many", toTable: "Customers", toColumn: "CustomerKey", toCardinality: "one", isActive: false, crossFilter: "both" },
            { fromTable: "Orders", fromColumn: "CustomerKey", fromCardinality: "many", toTable: "Internal", toColumn: "Secret", toCardinality: "one", isActive: true, crossFilter: "single" },
        ]);
    });

    it("produces tables and relationships that are consistent with each other", () => {
        // Hidden keys are kept, so every relationship has both of its columns.
        expect(validateMetadata(metadata.tables, metadata.relationships)).toEqual([]);
    });

    it("says definitions are unreadable when every measure comes back without an expression", () => {
        const blank = { ...raw, measures: { ...raw.measures, rows: raw.measures.rows.map((row) => row.map((value, i) => (i === 3 ? null : value))) } };
        expect(buildMetadata(blank).definitionsReadable).toBe(false);
        expect(metadata.definitionsReadable).toBe(true);
        expect(buildMetadata({ ...raw, measures: { ...raw.measures, rows: [] } }).definitionsReadable).toBe(true);
    });

    it("knows the type names both sources use", () => {
        expect(["Integer", "Text", "Number", "Date", "True/False", "Currency", "Variant"].map(mapModelDataType)).toEqual(["int64", "string", "double", "dateTime", "boolean", "decimal", "unknown"]);
        expect(["Int64", "String", "Double", "DateTime", "Boolean", "Decimal", "Binary"].map(mapResultDataType)).toEqual(["int64", "string", "double", "dateTime", "boolean", "decimal", "unknown"]);
    });
});

describe("RayfinModelClient", () => {
    it("reports a model as available when a one-row query succeeds", async () => {
        const execute = vi.fn<ExecuteQuery>(async () => success(table([["[ok]", "Int64"]], [[1]])));
        expect(await new RayfinModelClient([model], execute).probe(model)).toEqual({ status: "available" });
        expect(execute).toHaveBeenCalledWith("model1", { query: `EVALUATE ROW ( "ok", 1 )`, resultSetRowCountLimit: 1 });
    });

    it("tells a permission failure from any other failed access check", async () => {
        const denied = new RayfinModelClient([model], async () => failure("api", "Forbidden", 403));
        expect(await denied.probe(model)).toEqual({ status: "unavailable", reason: "permission", message: "You need Build permission on this model.", detail: "Forbidden" });
        const down = new RayfinModelClient([model], async () => failure("network", "fetch failed"));
        expect(await down.probe(model)).toEqual({ status: "unavailable", reason: "error", message: "fetch failed" });
        const thrown = new RayfinModelClient([model], async () => { throw new Error("no client"); });
        expect(await thrown.probe(model)).toEqual({ status: "unavailable", reason: "error", message: "no client" });
    });

    it("loads metadata with the four INFO.VIEW queries", async () => {
        const execute = vi.fn(metadataExecutor);
        const metadata = await new RayfinModelClient([model], execute).loadMetadata(model);
        expect(metadata.tables.map((t) => t.name)).toEqual(["_Measures", "Orders", "Customers", "Internal"]);
        expect(execute.mock.calls.map(([, input]) => input.query).sort()).toEqual(Object.values(METADATA_QUERIES).sort());
        // Metadata queries are not row-limited.
        expect(execute.mock.calls.every(([, input]) => input.resultSetRowCountLimit === undefined)).toBe(true);
    });

    it("fails metadata loading with the model's message when a query is refused", async () => {
        const client = new RayfinModelClient([model], async () => failure("query", "INFO functions need admin permission"));
        await expect(client.loadMetadata(model)).rejects.toMatchObject({ kind: "dax", message: "INFO functions need admin permission" });
    });

    it("runs a query with the row limit and maps the result's types", async () => {
        const execute = vi.fn<ExecuteQuery>(async () => success(table([["Customers[Country]", "String"], ["[Total Cost]", "Double"], ["Dates[Date]", "DateTime"]], [["Italy", 12.5, "2025-10-01T00:00:00.000"]])));
        const result = await new RayfinModelClient([model], execute).runQuery(model, "EVALUATE X", 1000);
        expect(execute).toHaveBeenCalledWith("model1", { query: "EVALUATE X", resultSetRowCountLimit: 1000 });
        expect(result.columns).toEqual([{ name: "Customers[Country]", dataType: "string" }, { name: "[Total Cost]", dataType: "double" }, { name: "Dates[Date]", dataType: "dateTime" }]);
        expect(result.rows).toEqual([["Italy", 12.5, "2025-10-01T00:00:00.000"]]);
    });

    it("never returns more rows than the limit, and says how many a query it sent as written returned", async () => {
        const client = new RayfinModelClient([model], async () => success(table([["[n]", "Int64"]], [[1], [2], [3]])));
        expect(await client.runQuery(model, "EVALUATE X", 2)).toMatchObject({ rows: [[1], [2]], totalRows: 3 });
        expect((await client.runQuery(model, "EVALUATE X", 3)).totalRows).toBeUndefined();
    });

    it("sends a query the builder wrote in the form that has the model apply the limit", async () => {
        const execute = vi.fn<ExecuteQuery>(async (name, input) => (input.query.includes("INFO.VIEW") ? metadataExecutor(name, input) : success(table([["[n]", "Int64"]], [[1], [2], [3]]))));
        const limit = vi.fn((dax: string, rowLimit: number) => (dax === "BUILDER QUERY" ? `LIMITED TO ${rowLimit}` : null));
        const client = new RayfinModelClient([model], execute, limit);

        // Before the model's metadata is known there is nothing to rewrite a query with.
        await client.runQuery(model, "BUILDER QUERY", 2);
        expect(execute).toHaveBeenLastCalledWith("model1", { query: "BUILDER QUERY", resultSetRowCountLimit: 2 });

        const metadata = await client.loadMetadata(model);
        const result = await client.runQuery(model, "BUILDER QUERY", 2);
        expect(limit).toHaveBeenLastCalledWith("BUILDER QUERY", 2, metadata);
        expect(execute).toHaveBeenLastCalledWith("model1", { query: "LIMITED TO 2", resultSetRowCountLimit: 2 });
        // Rows that tie with the last one come back too. They are cut, and are not counted as the whole result.
        expect(result.rows).toEqual([[1], [2]]);
        expect(result.totalRows).toBeUndefined();

        await client.runQuery(model, "EVALUATE HandWritten", 2);
        expect(execute).toHaveBeenLastCalledWith("model1", { query: "EVALUATE HandWritten", resultSetRowCountLimit: 2 });
    });

    it.each([
        ["query", "dax"],
        ["overflow", "tooLarge"],
        ["something new", "service"],
    ])("maps the connector's %s failures to %s", async (category, kind) => {
        const client = new RayfinModelClient([model], async () => failure(category, "it failed"));
        const run = client.runQuery(model, "EVALUATE X", 10);
        await expect(run).rejects.toBeInstanceOf(ModelError);
        await expect(run).rejects.toMatchObject({ kind, message: "it failed" });
    });

    it("maps a thrown error to a service failure", async () => {
        const client = new RayfinModelClient([model], async () => { throw new Error("client not ready"); });
        await expect(client.runQuery(model, "EVALUATE X", 10)).rejects.toMatchObject({ kind: "service", message: "client not ready" });
    });

    it("stops waiting when aborted, even though the query cannot be stopped", async () => {
        const controller = new AbortController();
        const client = new RayfinModelClient([model], () => new Promise(() => {}));
        const run = client.runQuery(model, "EVALUATE X", 10, controller.signal);
        controller.abort();
        await expect(run).rejects.toMatchObject({ kind: "cancelled" });
        await expect(client.runQuery(model, "EVALUATE X", 10, controller.signal)).rejects.toMatchObject({ kind: "cancelled" });
    });
});
