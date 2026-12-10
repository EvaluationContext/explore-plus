import type { Cardinality, DataType, ModelColumn, ModelMeasure, ModelMetadata, ModelRelationship, ModelTable } from "../types";

/** The four DAX queries that describe a model. They run through the same connector as any other query. */
export const METADATA_QUERIES = {
    tables: "EVALUATE INFO.VIEW.TABLES()",
    columns: "EVALUATE INFO.VIEW.COLUMNS()",
    measures: "EVALUATE INFO.VIEW.MEASURES()",
    relationships: "EVALUATE INFO.VIEW.RELATIONSHIPS()",
} as const;

/** A result table as the semantic model connector returns it. */
export interface RawTable {
    readonly columns: readonly { readonly name: string; readonly dataType: string }[];
    readonly rows: readonly (readonly unknown[])[];
}

/** Data type names as the INFO.VIEW functions report them ("Integer", "Text", "True/False", ...). */
export function mapModelDataType(type: unknown): DataType {
    switch (String(type ?? "").toLowerCase()) {
        case "integer":
        case "whole number":
        case "int64":
            return "int64";
        case "text":
        case "string":
            return "string";
        case "number":
        case "double":
        case "decimal number":
            return "double";
        case "decimal":
        case "currency":
        case "fixed decimal number":
            return "decimal";
        case "date":
        case "datetime":
        case "date/time":
        case "time":
            return "dateTime";
        case "true/false":
        case "boolean":
            return "boolean";
        default:
            return "unknown";
    }
}

/** Data type names as the connector reports them on result columns ("Int64", "String", "DateTime", ...). */
export function mapResultDataType(type: unknown): DataType {
    switch (String(type ?? "").toLowerCase()) {
        case "int64":
        case "int32":
        case "int16":
        case "int8":
        case "uint64":
        case "uint32":
            return "int64";
        case "string":
        case "utf8":
            return "string";
        case "double":
        case "float":
        case "float64":
            return "double";
        case "decimal":
        case "decimal128":
        case "currency":
            return "decimal";
        case "datetime":
        case "date":
        case "timestamp":
            return "dateTime";
        case "boolean":
        case "bool":
            return "boolean";
        default:
            return "unknown";
    }
}

/** Rows as objects keyed by column name, with the brackets INFO functions put round names removed. */
function toRecords(table: RawTable): Record<string, unknown>[] {
    const names = table.columns.map((column) => column.name.replace(/^\[(.*)\]$/, "$1"));
    return table.rows.map((row) => Object.fromEntries(names.map((name, index) => [name, row[index]])));
}

function text(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function cardinality(value: unknown): Cardinality {
    return String(value).toLowerCase() === "one" ? "one" : "many";
}

/**
 * Builds the app's view of a model from the four INFO.VIEW results.
 * Hidden tables, columns and measures are kept and flagged, so the model view can draw them and a query that
 * names one is still understood. The internal row-number columns are left out: they are not part of the model
 * its author made, and DAX cannot refer to them.
 */
export function buildMetadata(raw: { tables: RawTable; columns: RawTable; measures: RawTable; relationships: RawTable }): ModelMetadata {
    const namedTables = toRecords(raw.tables).filter((table) => text(table.Name));
    const tableNames = new Set(namedTables.map((table) => table.Name as string));
    const hiddenTables = new Set(namedTables.filter((table) => table.IsHidden === true).map((table) => table.Name as string));

    const columnsByTable = new Map<string, ModelColumn[]>();
    for (const column of toRecords(raw.columns)) {
        const table = text(column.Table);
        const name = text(column.Name);
        if (!table || !name || !tableNames.has(table) || column.Type === "RowNumber") continue;
        const entry: ModelColumn = {
            table,
            name,
            dataType: mapModelDataType(column.DataType),
            isHidden: column.IsHidden === true,
            ...(text(column.FormatString) ? { formatString: text(column.FormatString) } : {}),
            ...(text(column.Description) ? { description: text(column.Description) } : {}),
        };
        columnsByTable.set(table, [...(columnsByTable.get(table) ?? []), entry]);
    }

    const measuresByTable = new Map<string, ModelMeasure[]>();
    let anyMeasure = false;
    let anyExpression = false;
    for (const measure of toRecords(raw.measures)) {
        const table = text(measure.Table);
        const name = text(measure.Name);
        if (!table || !name || !tableNames.has(table)) continue;
        const isHidden = measure.IsHidden === true;
        const expression = text(measure.Expression)?.trim();
        // Only the measures a viewer is offered decide whether the Define commands have anything to work on.
        if (!isHidden && !hiddenTables.has(table)) {
            anyMeasure = true;
            if (expression) anyExpression = true;
        }
        const entry: ModelMeasure = {
            table,
            name,
            dataType: mapModelDataType(measure.DataType),
            isHidden,
            ...(expression ? { expression } : {}),
            ...(text(measure.FormatString) ? { formatString: text(measure.FormatString) } : {}),
            ...(text(measure.Description) ? { description: text(measure.Description) } : {}),
        };
        measuresByTable.set(table, [...(measuresByTable.get(table) ?? []), entry]);
    }

    const tables: ModelTable[] = namedTables.map((table) => {
        const name = table.Name as string;
        return {
            name,
            isHidden: hiddenTables.has(name),
            columns: columnsByTable.get(name) ?? [],
            measures: measuresByTable.get(name) ?? [],
            ...(text(table.Description) ? { description: text(table.Description) } : {}),
        };
    });

    const relationships: ModelRelationship[] = [];
    for (const rel of toRecords(raw.relationships)) {
        const fromTable = text(rel.FromTable);
        const toTable = text(rel.ToTable);
        const fromColumn = text(rel.FromColumn);
        const toColumn = text(rel.ToColumn);
        // A relationship to a table the model did not list would draw a line to nothing. One to a hidden table is kept with the table.
        if (!fromTable || !toTable || !fromColumn || !toColumn || !tableNames.has(fromTable) || !tableNames.has(toTable)) continue;
        relationships.push({
            fromTable,
            fromColumn,
            fromCardinality: cardinality(rel.FromCardinality),
            toTable,
            toColumn,
            toCardinality: cardinality(rel.ToCardinality),
            isActive: rel.IsActive !== false,
            crossFilter: String(rel.CrossFilteringBehavior).toLowerCase().startsWith("both") ? "both" : "single",
        });
    }

    // The model only returns measure expressions to viewers with write permission. With none at all, the Define commands are off.
    return { tables, relationships, definitionsReadable: !anyMeasure || anyExpression };
}
