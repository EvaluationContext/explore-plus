import { selectActiveTab, selectMetadataState, useApp, type DefineMode } from "@/app/store";
import { addItem } from "@/builder/builder-edits";
import { builderLock, DEFINE_COMMANDS, DEFINITIONS_UNREADABLE, METADATA_UNAVAILABLE, READ_ONLY } from "@/builder/query-state";
import type { OutputItem } from "@/builder/types";
import { fieldReference, type DraggedField } from "./field-drag";

/** A column or a measure, as the Data pane and the model view list them. */
export type ModelField = Extract<DraggedField, { kind: "column" | "measure" }>;

export interface FieldCommand {
    readonly id: "builder" | "dax" | DefineMode;
    readonly label: string;
    readonly description?: string;
    /** Why the command cannot run, or null when it can. */
    readonly lock: string | null;
    readonly run: () => void;
}

function outputItem(field: ModelField): OutputItem {
    return field.kind === "column" ? { kind: "column", table: field.table, name: field.name } : { kind: "measure", name: field.name };
}

/**
 * What can be done with a field from the Data pane or the model view, for the active query: `add` is the
 * double-click, and `commands` is the field's menu.
 */
export function useFieldCommands() {
    const tab = useApp(selectActiveTab);
    const metadataState = useApp(selectMetadataState);
    const updateBuilder = useApp((s) => s.updateBuilder);
    const insertIntoDax = useApp((s) => s.insertIntoDax);
    const defineMeasure = useApp((s) => s.defineMeasure);

    const metadata = metadataState?.status === "ready" ? metadataState.metadata : null;
    const toBuilder = builderLock(tab);
    const toDax = !tab ? "No query is open." : tab.readOnly ? READ_ONLY : null;
    const toDefine = toDax ?? (!metadata ? `${METADATA_UNAVAILABLE}.` : metadata.definitionsReadable ? null : DEFINITIONS_UNREADABLE);

    // A field already in the output is left as it is, as a drop leaves it.
    const addToBuilder = (field: ModelField) => updateBuilder((builder) => addItem(builder, outputItem(field)));
    const addToDax = (field: ModelField) => insertIntoDax(fieldReference(field));

    return {
        /** Adds the field wherever the query can take it: the builder while it can change the query, otherwise the DAX. */
        add(field: ModelField) {
            if (!toBuilder) addToBuilder(field);
            else if (!toDax) addToDax(field);
        },
        commands(field: ModelField): FieldCommand[] {
            const commands: FieldCommand[] = [
                { id: "builder", label: "Add to builder", lock: toBuilder, run: () => addToBuilder(field) },
                // Text the builder did not write makes the query DAX only, as a drop into the editor does.
                { id: "dax", label: "Add to DAX query", description: toBuilder ? undefined : "The builder stops changing this query", lock: toDax, run: () => addToDax(field) },
            ];
            if (field.kind === "measure") {
                for (const command of DEFINE_COMMANDS) commands.push({ id: command.mode, label: command.label, description: command.description, lock: toDefine, run: () => defineMeasure(field.name, command.mode) });
            }
            return commands;
        },
    };
}
