import type { ModelMetadata } from "@/model/types";
import type { QueryContent } from "@/queries/types";
import { extractMeasureRefs, NOT_A_TABLE } from "./references";
import { isSignificant, tokenize, unquote, type Token } from "./tokenizer";
import { EMPTY_BUILDER, type BuilderState } from "./types";

export interface UsedFields {
    readonly tables: ReadonlySet<string>;
    /** Keyed `Table[Column]`, see `columnKey`. */
    readonly columns: ReadonlySet<string>;
    readonly measures: ReadonlySet<string>;
}

export function columnKey(table: string, column: string): string {
    return `${table}[${column}]`;
}

function tableNameOf(token: Token | undefined): string | null {
    if (token?.kind === "quotedName") return unquote(token);
    if (token?.kind === "identifier" && !NOT_A_TABLE.has(token.text.toUpperCase())) return token.text;
    return null;
}

function fromBuilder(builder: BuilderState, metadata: ModelMetadata | null): UsedFields {
    const tables = new Set<string>();
    const columns = new Set<string>();
    const measures = new Set<string>();
    const addColumn = (table: string, column: string) => {
        columns.add(columnKey(table, column));
        tables.add(table);
    };

    for (const item of builder.items) {
        if (item.kind === "column") addColumn(item.table, item.name);
        else measures.add(item.name);
    }
    for (const filter of builder.filters) addColumn(filter.table, filter.column);

    const modelMeasures = metadata?.tables.flatMap((table) => table.measures) ?? [];
    const names = new Set([...modelMeasures.map((m) => m.name), ...builder.measures.map((m) => m.name)]);
    for (const defined of builder.measures) for (const name of extractMeasureRefs(defined.expression, names)) measures.add(name);

    for (const name of measures) {
        // The query's own definition says where the measure lives, ahead of the model's.
        const table = builder.measures.find((m) => m.name === name)?.table ?? modelMeasures.find((m) => m.name === name)?.table;
        if (table !== undefined) tables.add(table);
    }
    return { tables, columns, measures };
}

/** Hand-written DAX: only names the model has can be recognised. DAX names are not case-sensitive. */
function fromDax(dax: string, metadata: ModelMetadata | null): UsedFields {
    const tables = new Set<string>();
    const columns = new Set<string>();
    const measures = new Set<string>();
    if (!metadata) return { tables, columns, measures };

    const modelColumns = new Map(metadata.tables.flatMap((table) => table.columns).map((c) => [columnKey(c.table, c.name).toLowerCase(), c]));
    const modelMeasures = new Map(metadata.tables.flatMap((table) => table.measures).map((m) => [m.name.toLowerCase(), m]));

    let previous: Token | undefined;
    for (const token of tokenize(dax)) {
        if (!isSignificant(token)) continue;
        const name = token.kind === "bracketed" ? unquote(token) : null;
        if (name !== null) {
            const table = tableNameOf(previous);
            const column = table === null ? undefined : modelColumns.get(columnKey(table, name).toLowerCase());
            const measure = table === null ? modelMeasures.get(name.toLowerCase()) : undefined;
            if (column) {
                columns.add(columnKey(column.table, column.name));
                tables.add(column.table);
            } else if (measure) {
                measures.add(measure.name);
                tables.add(measure.table);
            }
        }
        previous = token;
    }
    return { tables, columns, measures };
}

/**
 * Which model objects the current query refers to. An attached query is read from its builder state;
 * a detached one from its DAX text, where a table name followed by a bracketed name is a column and
 * an unqualified bracketed name is a measure. `tables` is every table owning a used column or measure.
 */
export function usedFields(content: QueryContent, metadata: ModelMetadata | null): UsedFields {
    if (content.attached) return fromBuilder(content.builder ?? EMPTY_BUILDER, metadata);
    return fromDax(content.dax, metadata);
}
