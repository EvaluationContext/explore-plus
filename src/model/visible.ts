import type { ModelMetadata, ModelTable } from "./types";

// One answer per metadata object, so the result can be a hook dependency or a prop without causing a redraw.
const visible = new WeakMap<ModelMetadata, readonly ModelTable[]>();

/**
 * The tables and fields a viewer is offered to pick from: the Data pane, the builder's pickers, the Define menu
 * and the editor's completion. Hidden tables are left out whole, and hidden columns and measures are left out of
 * the tables that remain. What a query already refers to is read against the whole of `metadata.tables`, because
 * DAX can name a hidden object as well as any other.
 */
export function visibleTables(metadata: ModelMetadata): readonly ModelTable[] {
    let tables = visible.get(metadata);
    if (!tables) {
        tables = metadata.tables
            .filter((table) => !table.isHidden)
            .map((table) =>
                table.columns.some((column) => column.isHidden) || table.measures.some((measure) => measure.isHidden)
                    ? { ...table, columns: table.columns.filter((column) => !column.isHidden), measures: table.measures.filter((measure) => !measure.isHidden) }
                    : table,
            );
        visible.set(metadata, tables);
    }
    return tables;
}
