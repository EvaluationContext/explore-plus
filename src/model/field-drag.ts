import { columnRef, measureRef, quoteTable } from "@/builder/tokenizer";

/**
 * A field being dragged out of the Data pane or the model diagram. The editor, and the builder's
 * wells, read it when it is dropped on them.
 */
export type DraggedField =
    | { readonly kind: "column"; readonly table: string; readonly name: string }
    /** `table` is the measure's home table. */
    | { readonly kind: "measure"; readonly table: string; readonly name: string }
    | { readonly kind: "table"; readonly name: string };

/** The drag format that carries a `DraggedField` as JSON. */
export const FIELD_DRAG_TYPE = "application/x-explore-field";

/** The field as DAX refers to it, quoted the app's way. */
export function fieldReference(field: DraggedField): string {
    if (field.kind === "column") return columnRef(field.table, field.name);
    return field.kind === "measure" ? measureRef(field.name) : quoteTable(field.name);
}

/** Puts a field on a drag. The reference also goes on as plain text, for dropping outside the app. */
export function writeFieldDrag(data: DataTransfer, field: DraggedField): void {
    data.setData(FIELD_DRAG_TYPE, JSON.stringify(field));
    data.setData("text/plain", fieldReference(field));
    data.effectAllowed = "copy";
}

/** Whether a drag passing over a drop target carries a field. The field itself can only be read on drop. */
export function carriesField(data: DataTransfer | null): boolean {
    return !!data?.types.includes(FIELD_DRAG_TYPE);
}

/** The field a drop carries, or null when it is not one this app put there. */
export function readFieldDrag(data: Pick<DataTransfer, "getData">): DraggedField | null {
    try {
        const field = JSON.parse(data.getData(FIELD_DRAG_TYPE)) as { kind?: unknown; table?: unknown; name?: unknown };
        if (typeof field.name !== "string" || !field.name) return null;
        if (field.kind === "table") return { kind: "table", name: field.name };
        if ((field.kind !== "column" && field.kind !== "measure") || typeof field.table !== "string" || !field.table) return null;
        return { kind: field.kind, table: field.table, name: field.name };
    } catch {
        return null;
    }
}
