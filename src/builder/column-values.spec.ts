import { describe, expect, it } from "vitest";
import { createAppStore } from "@/app/store";
import { FixtureModelClient } from "@/model/fixture/client";
import { defaultControls } from "@/model/fixture/controls";
import { LocalQueryStore } from "@/queries/local-store";
import { MemoryStorage } from "@/queries/memory-storage";
import { columnValuesQuery, readColumnValues, VALUE_LIST_LIMIT } from "./column-values";
import { parseBuilderDax } from "./parse";
import { normalizeDax } from "./tokenizer";

describe("a filter's value list", () => {
    it("asks for one value more than it shows, in order, with names and the search text written safely", () => {
        expect(columnValuesQuery("Product", "Brand")).toBe(
            "EVALUATE TOPN ( 201, FILTER ( VALUES ( 'Product'[Brand] ), NOT ISBLANK ( 'Product'[Brand] ) ), 'Product'[Brand], ASC ) ORDER BY 'Product'[Brand]",
        );
        // A quote in a table name, a bracket in a column name, and a search holding a quote and CONTAINSSTRING's wildcards.
        expect(columnValuesQuery("Bob's", "Size [cm]", 'a"b*?')).toBe(
            "EVALUATE TOPN ( 201, FILTER ( VALUES ( 'Bob''s'[Size [cm]]] ), CONTAINSSTRING ( 'Bob''s'[Size [cm]]], \"a\"\"b~*~?\" ) ), 'Bob''s'[Size [cm]]], ASC ) ORDER BY 'Bob''s'[Size [cm]]]",
        );
    });

    it("reads the result as values of the column's type, without blanks, and says when there are more", () => {
        const result = (...cells: unknown[]) => ({ columns: [{ name: "T[C]", dataType: "unknown" as const }], rows: cells.map((cell) => [cell]) });

        expect(readColumnValues(result(null, "", "Contoso", " Litware"), "string")).toEqual({ values: ["Contoso", " Litware"], truncated: false });
        expect(readColumnValues(result(null, 2024, 2025.5), "double").values).toEqual([2024, 2025.5]);
        expect(readColumnValues(result(false, true), "boolean").values).toEqual([false, true]);
        // A result gives date-times. The builder holds dates, so two times on one day are one value.
        expect(readColumnValues(result("2026-01-01T00:00:00", "2026-01-01T13:30:00", "2026-04-01T00:00:00"), "dateTime").values).toEqual(["2026-01-01", "2026-04-01"]);

        const long = readColumnValues(result(...Array.from({ length: VALUE_LIST_LIMIT + 1 }, (_, index) => index)), "int64");
        expect(long.values).toHaveLength(VALUE_LIST_LIMIT);
        expect(long.truncated).toBe(true);
        expect(readColumnValues(result(...Array.from({ length: VALUE_LIST_LIMIT }, (_, index) => index)), "int64").truncated).toBe(false);
    });

    it("is loaded through the app store from a fixture model, without counting as a run", async () => {
        const models = new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 }, parseBuilder: parseBuilderDax, normalize: normalizeDax });
        const store = createAppStore({ models, store: new LocalQueryStore(new MemoryStorage()) });
        await store.getState().init();
        await store.getState().loadMetadata();
        const before = store.getState();
        const { loadColumnValues } = before;

        expect(await loadColumnValues("Product", "Brand")).toEqual({ values: ["Contoso", "Fabrikam", "Litware", "Northwind"], truncated: false });
        // Text is searched by the model. A number column is not, so its search text is left out of the query.
        expect((await loadColumnValues("Product", "Brand", "WARE")).values).toEqual(["Litware"]);
        expect((await loadColumnValues("Date", "Year", "26")).values).toEqual([2024, 2025, 2026]);
        expect((await loadColumnValues("Date", "Date")).values.slice(0, 2)).toEqual(["2024-01-01", "2024-04-01"]);

        expect(store.getState().tabsByModel).toBe(before.tabsByModel);
        expect(store.getState().recentRuns).toBe(before.recentRuns);
        expect(store.getState().notice).toBeNull();
    });
});
