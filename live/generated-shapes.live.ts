// Runs every DAX shape the builder can generate against a real semantic model.
//
//   npm run test:live            (uses the first semantic model in rayfin/models.yml)
//   LIVE_CONNECTOR=sales npm run test:live
//
// Queries go through the Rayfin CLI as the signed-in developer, so this needs `npx rayfin login`
// and read access to the model. It is not part of `npm test`.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { defineAndExpandMeasure, defineDependentMeasures, defineMeasure } from "@/builder/define";
import { formatFilter, formatMeasure, generateDax, operatorsFor } from "@/builder/generate";
import { isBuilderDax, limitBuilderDax } from "@/builder/parse";
import { extractMeasureRefs } from "@/builder/references";
import { columnRef, measureRef } from "@/builder/tokenizer";
import { EMPTY_BUILDER, type BuilderFilter, type BuilderState, type FilterOperator, type FilterValue, type OutputItem } from "@/builder/types";
import { buildMetadata, METADATA_QUERIES, type RawTable } from "@/model/rayfin/metadata-mapping";
import type { DataType, ModelColumn, ModelMeasure, ModelMetadata } from "@/model/types";
import type { VisualSettings } from "@/results/types";
import { visualQuery, type RanQuery } from "@/results/visual-query";

/** The connector to query: LIVE_CONNECTOR, or the id of the first entry in rayfin/models.yml. */
function connector(): string {
    if (process.env.LIVE_CONNECTOR) return process.env.LIVE_CONNECTOR;
    const file = join("rayfin", "models.yml");
    const first = existsSync(file) ? (parse(readFileSync(file, "utf8")) as { models?: { id?: unknown }[] } | null)?.models?.[0]?.id : undefined;
    if (typeof first !== "string") throw new Error("rayfin/models.yml lists no semantic model. List one, or name a connector with LIVE_CONNECTOR.");
    return first;
}

const CONNECTOR = connector();
if (!/^[A-Za-z0-9_-]+$/.test(CONNECTOR)) throw new Error(`LIVE_CONNECTOR "${CONNECTOR}" is not a connector name.`);
// The project's own CLI, started with this Node and no shell, so nothing is fetched from the registry.
const CLI_FOLDER = join("node_modules", "@microsoft", "rayfin-cli");
const CLI = join(CLI_FOLDER, (JSON.parse(readFileSync(join(CLI_FOLDER, "package.json"), "utf8")) as { bin: { rayfin: string } }).bin.rayfin);
const DIR = join("rayfin", ".temp", "live");

type Outcome = { ok: true; table: RawTable } | { ok: false; message: string };

function run(query: string, rowLimit = 50): Outcome {
    mkdirSync(DIR, { recursive: true });
    const input = join(DIR, "input.json");
    writeFileSync(input, JSON.stringify({ query, resultSetRowCountLimit: rowLimit }));
    let stdout: string;
    try {
        stdout = execFileSync(process.execPath, [CLI, "connector", "invoke", CONNECTOR, "executeQuery", "--file", input, "--max-inline-bytes", "0", "--json"], {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
            maxBuffer: 256 * 1024 * 1024,
        });
    } catch (error) {
        stdout = (error as { stdout?: string }).stdout ?? "";
    }
    try {
        const envelope = JSON.parse(stdout) as { output?: { status: string; table?: RawTable; error?: unknown }; error?: unknown };
        const output = envelope.output;
        if (output?.status === "success" && output.table) return { ok: true, table: output.table };
        return { ok: false, message: JSON.stringify(output?.error ?? envelope.error ?? envelope).slice(0, 600) };
    } catch {
        return { ok: false, message: `The CLI did not return JSON: ${stdout.slice(0, 300)}` };
    }
}

function mustRun(query: string): RawTable {
    const outcome = run(query, 100000);
    if (!outcome.ok) throw new Error(outcome.message);
    return outcome.table;
}

let metadata: ModelMetadata;
/** One column of each data type found in the model, with a value that occurs in it. */
const samples = new Map<DataType, { column: ModelColumn; value: FilterValue }>();
let measure: ModelMeasure;
let dependentMeasure: ModelMeasure | undefined;

function col(column: ModelColumn): OutputItem {
    return { kind: "column", table: column.table, name: column.name };
}

function expectRuns(state: BuilderState) {
    const dax = generateDax(state, metadata);
    expect(isBuilderDax(dax, metadata), `not recognised as builder DAX:\n${dax}`).toBe(true);
    const outcome = run(dax);
    expect(outcome.ok, outcome.ok ? "" : `${outcome.message}\n\n${dax}`).toBe(true);
}

beforeAll(() => {
    metadata = buildMetadata({
        tables: mustRun(METADATA_QUERIES.tables),
        columns: mustRun(METADATA_QUERIES.columns),
        measures: mustRun(METADATA_QUERIES.measures),
        relationships: mustRun(METADATA_QUERIES.relationships),
    });
    const measures = metadata.tables.flatMap((table) => table.measures);
    const names = new Set(measures.map((m) => m.name));
    // Prefer a numeric measure for sorting and overriding; any measure will do otherwise.
    measure = measures.find((m) => m.dataType === "double" || m.dataType === "int64" || m.dataType === "decimal") ?? measures[0];
    dependentMeasure = measures.find((m) => m.expression && extractMeasureRefs(m.expression, names).some((name) => name !== m.name));

    for (const table of metadata.tables) {
        for (const column of table.columns) {
            if (samples.has(column.dataType) || column.dataType === "unknown") continue;
            const ref = columnRef(column.table, column.name);
            const outcome = run(`EVALUATE TOPN ( 1, FILTER ( VALUES ( ${ref} ), NOT ISBLANK ( ${ref} ) ) )`, 1);
            const raw = outcome.ok ? outcome.table.rows[0]?.[0] : undefined;
            if (raw === undefined || raw === null) continue;
            const value: FilterValue = column.dataType === "dateTime" ? String(raw).slice(0, 10) : (raw as FilterValue);
            samples.set(column.dataType, { column, value });
        }
    }
}, 600_000);

describe(`builder DAX against the "${CONNECTOR}" model`, () => {
    it("finds a measure and at least a text and a numeric column to work with", () => {
        expect(measure, "the model has no measures").toBeDefined();
        expect(samples.has("string")).toBe(true);
        expect([...samples.keys()].some((type) => type === "int64" || type === "double" || type === "decimal")).toBe(true);
    });

    it("columns only", () => expectRuns({ ...EMPTY_BUILDER, items: [col(samples.get("string")!.column)] }));

    it("measures only", () => expectRuns({ ...EMPTY_BUILDER, items: [{ kind: "measure", name: measure.name }] }));

    it("columns, a measure and a sort on each", () => {
        const column = col(samples.get("string")!.column);
        const measureItem: OutputItem = { kind: "measure", name: measure.name };
        expectRuns({ ...EMPTY_BUILDER, items: [column, measureItem], sort: [{ item: column, direction: "asc" }, { item: measureItem, direction: "desc" }] });
    });

    it("a column from every data type in the model", () => {
        expectRuns({ ...EMPTY_BUILDER, items: [...samples.values()].map((sample) => col(sample.column)) });
    });

    const types: DataType[] = ["string", "int64", "double", "decimal", "dateTime", "boolean"];
    for (const type of types) {
        for (const operator of operatorsFor(type)) {
            it(`filter: ${type} ${operator}`, (context) => {
                const sample = samples.get(type);
                if (!sample) return context.skip();
                expectRuns({ ...EMPTY_BUILDER, items: [{ kind: "measure", name: measure.name }], filters: [filterFor(sample.column, operator, sample.value)] });
            });
        }
    }

    it("a filter on a column that is not in the output, beside one that is", () => {
        const text = samples.get("string")!;
        const other = [...samples.values()].find((sample) => sample.column !== text.column)!;
        expectRuns({ ...EMPTY_BUILDER, items: [col(text.column), { kind: "measure", name: measure.name }], filters: [filterFor(other.column, "is", other.value)] });
    });

    it("a row limit applied by the model returns the rows the whole result starts with", (context) => {
        const measureItem: OutputItem = { kind: "measure", name: measure.name };
        // Sorted on the measure first, so the limited form has to order by a column that shares a measure's name.
        // The column after it settles ties, so the first row is the same on every run.
        const stateFor = (column: ModelColumn): BuilderState => ({
            ...EMPTY_BUILDER,
            items: [col(column), measureItem],
            sort: [{ item: measureItem, direction: "desc" }, { item: col(column), direction: "asc" }],
        });
        // Not every column splits the measure over more than one row, and a limit shows nothing on a single row.
        let state: BuilderState | undefined;
        let whole: RawTable | undefined;
        for (const sample of samples.values()) {
            const candidate = stateFor(sample.column);
            const outcome = run(generateDax(candidate, metadata), 100000);
            if (!outcome.ok || outcome.table.rows.length < 2) continue;
            state = candidate;
            whole = outcome.table;
            break;
        }
        if (!state || !whole) return context.skip();

        const limited = run(generateDax(state, metadata, 1), 100000);
        expect(limited.ok, limited.ok ? "" : limited.message).toBe(true);
        if (limited.ok) expect(limited.table.rows).toEqual(whole.rows.slice(0, 1));
    });

    it("a visual's own query, with a filter and an overriding query measure, returns the measure as the model gives it at the visual's grain", (context) => {
        const axis = samples.get("string")!.column;
        const others = [...samples.values()].filter((sample) => sample.column !== axis);
        const overridden = metadata.tables.flatMap((table) => table.measures).find((m) => m.name !== measure.name);
        if (others.length < 2 || !overridden) return context.skip();
        const [detail, filtered] = others;
        const filter = filterFor(filtered.column, "is", filtered.value);

        // The query is by two columns; the visual keeps one of them, so it has to ask for its own rows.
        const builder: BuilderState = {
            items: [col(axis), col(detail.column), { kind: "measure", name: measure.name }, { kind: "measure", name: overridden.name }],
            filters: [filter],
            measures: [{ table: overridden.table, name: overridden.name, expression: "42", kind: "override" }],
            sort: [],
        };
        const ran: RanQuery = { dax: generateDax(builder, metadata), builder, attached: true, rowLimit: 100000 };
        const settings: VisualSettings = { showTable: true, showVisual: true, type: "column", axis: `${axis.table}[${axis.name}]`, legend: null, values: [`[${measure.name}]`, `[${overridden.name}]`] };
        const query = visualQuery(settings, ran, metadata)!;
        expect(query.fields.columns).toEqual([`${axis.table}[${axis.name}]`]);

        const visual = run(query.dax, 100000);
        expect(visual.ok, visual.ok ? "" : `${visual.message}\n\n${query.dax}`).toBe(true);
        // The same measure at the same grain, written another way: one CALCULATE for each value of the axis column.
        const axisRef = columnRef(axis.table, axis.name);
        const define = `DEFINE\n${builder.measures.map(formatMeasure).join("\n")}\n\n`;
        const direct = run(`${define}EVALUATE ADDCOLUMNS ( VALUES ( ${axisRef} ), "Explore Plus Direct", CALCULATE ( ${measureRef(measure.name)}, ${formatFilter(filter, metadata)} ) )`, 100000);
        expect(direct.ok, direct.ok ? "" : direct.message).toBe(true);
        if (!visual.ok || !direct.ok) return;

        expect(visual.table.rows.length).toBeGreaterThan(0);
        const expected = new Map(direct.table.rows.map((row) => [JSON.stringify(row[0]), row[1] ?? null]));
        for (const [value, own, constant] of visual.table.rows) {
            const key = JSON.stringify(value);
            expect(expected.has(key), `the axis value ${key} is not in the model`).toBe(true);
            if (typeof own === "number") expect(own).toBeCloseTo(expected.get(key) as number, 6);
            else expect(own ?? null, key).toBe(expected.get(key));
            expect(constant).toBe(42);
        }

        // The deployed app sends the visual's query with the row limit applied by the model, so that form has to run too.
        const limited = limitBuilderDax(query.dax, 5, metadata);
        expect(limited).not.toBeNull();
        const cut = run(limited!, 100000);
        expect(cut.ok, cut.ok ? "" : `${cut.message}\n\n${limited}`).toBe(true);
    });

    it("a query measure that overrides a model measure", () => {
        const state: BuilderState = { ...EMPTY_BUILDER, items: [{ kind: "measure", name: measure.name }], measures: [{ table: measure.table, name: measure.name, expression: "42", kind: "override" }] };
        const outcome = run(generateDax(state, metadata));
        expect(outcome.ok, outcome.ok ? "" : outcome.message).toBe(true);
        if (outcome.ok) expect(outcome.table.rows[0]?.[0]).toBe(42);
    });

    it("a new query measure", () => {
        expectRuns({ ...EMPTY_BUILDER, items: [{ kind: "measure", name: "Explore Plus Check" }], measures: [{ table: measure.table, name: "Explore Plus Check", expression: "1 + 1", kind: "new" }] });
    });

    it("Define measure leaves the result unchanged", (context) => {
        if (!measure.expression) return context.skip();
        const base: BuilderState = { ...EMPTY_BUILDER, items: [col(samples.get("string")!.column), { kind: "measure", name: measure.name }] };
        const before = run(generateDax(base, metadata));
        const after = run(generateDax(defineMeasure(base, metadata, measure.name), metadata));
        expect(after.ok, after.ok ? "" : after.message).toBe(true);
        if (before.ok && after.ok) expect(after.table.rows).toEqual(before.table.rows);
    });

    it("Define dependent measures and Define and expand leave the result unchanged", (context) => {
        if (!dependentMeasure) return context.skip();
        const base: BuilderState = { ...EMPTY_BUILDER, items: [col(samples.get("string")!.column), { kind: "measure", name: dependentMeasure.name }] };
        const before = run(generateDax(base, metadata));
        expect(before.ok, before.ok ? "" : before.message).toBe(true);
        for (const define of [defineDependentMeasures, defineAndExpandMeasure]) {
            const dax = generateDax(define(base, metadata, dependentMeasure.name), metadata);
            const after = run(dax);
            expect(after.ok, after.ok ? "" : `${after.message}\n\n${dax}`).toBe(true);
            if (before.ok && after.ok) expect(after.table.rows, dax).toEqual(before.table.rows);
        }
    });
});

function filterFor(column: ModelColumn, operator: FilterOperator, value: FilterValue): BuilderFilter {
    const base = { table: column.table, column: column.name, operator };
    switch (operator) {
        case "isBlank":
        case "isNotBlank":
            return { ...base, values: [] };
        case "between":
            return { ...base, values: [value, value] };
        case "contains":
        case "startsWith":
            return { ...base, values: [String(value).slice(0, 2)] };
        default:
            return { ...base, values: [value] };
    }
}
