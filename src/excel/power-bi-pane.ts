/**
 * A builder query as Excel's Power BI pane describes a connected table of its own: a list of the
 * model's fields. The Linked table workbook carries it so that the pane can take the table for one
 * it made.
 *
 * The pane's format is not documented. It was read from one workbook the pane wrote, which held a
 * column and two measures (2026-12-15), so only that much is written here. The owner has confirmed
 * in Excel that the pane lists a table exported this way and can change it. The pane writes its own
 * DAX from the fields when a table is changed in it, and would drop whatever it cannot describe:
 * a query with a filter, a sort or a query measure is therefore given no fields at all.
 */
import type { BuilderState } from "@/builder/types";
import type { ModelMetadata } from "@/model/types";

/** One field, with the keys and their order as the pane writes them. A measure also says that its total is shown. */
export interface PaneField {
    readonly EntityName: string;
    readonly PropertyName: string;
    readonly Aggregate: "None";
    readonly HideTotal?: false;
}

/**
 * The query's fields for the pane, columns first as the query returns them, or null when the query
 * is not one the pane can describe: no builder state, no metadata to find a measure's table in, or
 * anything beyond columns and the model's own measures.
 */
export function paneFields(builder: BuilderState | null, metadata: ModelMetadata | null): readonly PaneField[] | null {
    if (!builder || !metadata || builder.items.length === 0) return null;
    if (builder.filters.length > 0 || builder.measures.length > 0 || builder.sort.length > 0) return null;

    const columns: PaneField[] = [];
    const measures: PaneField[] = [];
    for (const item of builder.items) {
        if (item.kind === "column") {
            columns.push({ EntityName: item.table, PropertyName: item.name, Aggregate: "None" });
            continue;
        }
        // The pane names a measure by the table it is kept in, which the builder does not record.
        const table = metadata.tables.find((candidate) => candidate.measures.some((measure) => measure.name === item.name));
        if (!table) return null;
        measures.push({ EntityName: table.name, PropertyName: item.name, Aggregate: "None", HideTotal: false });
    }
    return [...columns, ...measures];
}
