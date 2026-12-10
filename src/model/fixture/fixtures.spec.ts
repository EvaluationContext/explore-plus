import { describe, expect, it } from "vitest";
import { fixtureModels } from "../registry";
import { validateMetadata } from "../validate-metadata";
import { fixtures } from "./index";

describe("model fixtures", () => {
    it("has a fixture for every registered fixture model", () => {
        expect(Object.keys(fixtures).sort()).toEqual(fixtureModels.map((m) => m.id).sort());
    });

    it.each(Object.entries(fixtures))("%s is internally consistent", (_id, fixture) => {
        expect(validateMetadata(fixture.tables, fixture.relationships)).toEqual([]);
    });

    it.each(Object.entries(fixtures))("%s has rows only for its own tables and columns", (_id, fixture) => {
        for (const [tableName, rows] of Object.entries(fixture.rows)) {
            const table = fixture.tables.find((t) => t.name === tableName);
            expect(table, `table ${tableName}`).toBeDefined();
            const columns = new Set(table!.columns.map((c) => c.name));
            for (const row of rows) for (const key of Object.keys(row)) expect(columns.has(key), `${tableName}[${key}]`).toBe(true);
        }
    });

    it("validateMetadata reports a relationship to a missing column", () => {
        const { tables } = fixtures.inventory;
        const problems = validateMetadata(tables, [{ fromTable: "Stock", fromColumn: "Nope", fromCardinality: "many", toTable: "Warehouse", toColumn: "WarehouseKey", toCardinality: "one", isActive: true, crossFilter: "single" }]);
        expect(problems).toEqual(["Relationship refers to 'Stock'[Nope], which does not exist."]);
    });
});
