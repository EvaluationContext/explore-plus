import type { ModelRelationship, ModelTable } from "./types";

/**
 * Checks that a set of tables and relationships is internally consistent.
 * Used by tests only: on the fixtures, and on the metadata mapped from what a real model returns.
 * Returns a list of problems; an empty list means the metadata is usable.
 */
export function validateMetadata(tables: readonly ModelTable[], relationships: readonly ModelRelationship[]): string[] {
    const problems: string[] = [];
    const columnsByTable = new Map<string, Set<string>>();
    const measureNames = new Set<string>();

    for (const table of tables) {
        if (columnsByTable.has(table.name)) problems.push(`Duplicate table '${table.name}'.`);
        const columns = new Set<string>();
        for (const column of table.columns) {
            if (column.table !== table.name) problems.push(`Column '${column.name}' is listed under '${table.name}' but says its table is '${column.table}'.`);
            if (columns.has(column.name)) problems.push(`Duplicate column '${table.name}'[${column.name}].`);
            columns.add(column.name);
        }
        columnsByTable.set(table.name, columns);
        for (const measure of table.measures) {
            if (measure.table !== table.name) problems.push(`Measure [${measure.name}] is listed under '${table.name}' but says its table is '${measure.table}'.`);
            // Measure names are unique across the whole model, and cannot clash with a column of their own table.
            if (measureNames.has(measure.name)) problems.push(`Duplicate measure [${measure.name}].`);
            if (columns.has(measure.name)) problems.push(`Measure [${measure.name}] has the same name as a column of '${table.name}'.`);
            measureNames.add(measure.name);
        }
    }

    for (const rel of relationships) {
        for (const [table, column] of [[rel.fromTable, rel.fromColumn], [rel.toTable, rel.toColumn]] as const) {
            if (!columnsByTable.get(table)?.has(column)) problems.push(`Relationship refers to '${table}'[${column}], which does not exist.`);
        }
    }
    return problems;
}
