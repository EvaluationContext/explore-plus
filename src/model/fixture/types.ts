import type { DataType, ModelColumn, ModelMeasure, ModelRelationship, ModelTable, QueryResult } from "../types";

/** A recorded query and the rows it returns. Matched against the query text ignoring whitespace and comments. */
export interface Recording {
    readonly dax: string;
    readonly result: QueryResult;
}

/**
 * Everything fixture mode knows about one made-up model.
 * `tables` includes hidden objects, as a real model reports them. The client passes them on flagged: the model
 * view draws them greyed, and nothing else offers them.
 * `rows` holds a few rows per table, used to synthesise results for builder queries.
 */
export interface ModelFixture {
    readonly access: "available" | "noPermission";
    readonly tables: readonly ModelTable[];
    readonly relationships: readonly ModelRelationship[];
    readonly rows: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
    readonly recordings: readonly Recording[];
}

export function column(table: string, name: string, dataType: DataType, formatString?: string, isHidden = false): ModelColumn {
    return { table, name, dataType, isHidden, ...(formatString ? { formatString } : {}) };
}

export function measure(table: string, name: string, dataType: DataType, expression: string, formatString: string, description?: string): ModelMeasure {
    return { table, name, dataType, expression, formatString, isHidden: false, ...(description ? { description } : {}) };
}

export function table(name: string, columns: ModelColumn[], measures: ModelMeasure[] = [], isHidden = false): ModelTable {
    return { name, isHidden, columns, measures };
}

export function manyToOne(fromTable: string, fromColumn: string, toTable: string, toColumn: string, isActive = true): ModelRelationship {
    return { fromTable, fromColumn, fromCardinality: "many", toTable, toColumn, toCardinality: "one", isActive, crossFilter: "single" };
}
