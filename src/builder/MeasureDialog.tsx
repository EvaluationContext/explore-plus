import { Button, Checkbox, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input, Select } from "@fluentui/react-components";
import { useState } from "react";
import { selectActiveTab, selectMetadata, useApp } from "@/app/store";
import type { QueryTab } from "@/app/tab";
import { ExpressionEditor } from "@/editor/ExpressionEditor";
import type { ModelMetadata } from "@/model/types";
import { visibleTables } from "@/model/visible";
import { measureKind, upsertMeasure } from "./builder-edits";
import { findModelMeasure, insertDefinitions } from "./define";
import { EMPTY_BUILDER, type QueryMeasure } from "./types";

/** `new`: a measure that exists only in the query. `edit`: a measure the query already defines. */
export type MeasureTarget = { readonly mode: "new" } | { readonly mode: "edit"; readonly name: string };

interface MeasureDialogProps {
    readonly target: MeasureTarget;
    readonly onClose: () => void;
}

const ALREADY_DEFINED = "This query already defines a measure with this name.";

/** The measure editor. Mount it while it is open: it takes its starting values from the query as it is then. */
export function MeasureDialog({ target, onClose }: MeasureDialogProps) {
    const tab = useApp(selectActiveTab);
    const metadata = useApp(selectMetadata);
    if (!tab || !metadata) return null;
    return <MeasureForm target={target} tab={tab} metadata={metadata} onClose={onClose} />;
}

function MeasureForm({ target, tab, metadata, onClose }: MeasureDialogProps & { tab: QueryTab; metadata: ModelMetadata }) {
    const updateBuilder = useApp((s) => s.updateBuilder);
    const setDax = useApp((s) => s.setDax);
    const { content } = tab;
    const builder = content.builder ?? EMPTY_BUILDER;

    const isNew = target.mode === "new";
    const existing = isNew ? undefined : builder.measures.find((m) => m.name === target.name);
    const model = isNew ? undefined : findModelMeasure(metadata, target.name);

    const [name, setName] = useState(isNew ? "" : target.name);
    // A new measure is hosted by the first table that already has measures, where the viewer would look for it.
    // Hidden tables are not offered as hosts.
    const tables = visibleTables(metadata);
    const [table, setTable] = useState(existing?.table ?? (tables.find((t) => t.measures.length > 0) ?? tables[0])?.name ?? "");
    const [expression, setExpression] = useState(existing?.expression ?? "");
    const [addToOutput, setAddToOutput] = useState(true);
    const [submitted, setSubmitted] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    const finalName = name.trim();
    const nameError = !isNew
        ? null
        : finalName === ""
          ? "Give the measure a name."
          : builder.measures.some((m) => m.name === finalName) && content.attached
            ? ALREADY_DEFINED
            : findModelMeasure(metadata, finalName)
              ? "The model already has a measure with this name. To change it for this query, use Define measure and then edit its definition."
              : null;
    const expressionError = expression.trim() === "" ? "Write the measure's expression." : null;
    const tableError = table === "" ? "The model has no table to host the measure." : null;

    const title = isNew ? "New query measure" : `Edit ${target.name} for this query`;

    const save = () => {
        setSubmitted(true);
        if (nameError || expressionError || tableError) return;
        const measure: QueryMeasure = { table, name: finalName, expression: expression.trim(), kind: measureKind(metadata, finalName, expression) };
        if (content.attached) {
            updateBuilder((current) => upsertMeasure(current, measure, isNew && addToOutput));
        } else {
            // A hand-written query gets the definition written into its text, as the Define commands do.
            const dax = insertDefinitions(content.dax, [measure]);
            if (dax === content.dax) {
                setSaveError(ALREADY_DEFINED);
                return;
            }
            setDax(dax);
        }
        onClose();
    };

    return (
        <Dialog open onOpenChange={(_, data) => { if (!data.open) onClose(); }}>
            <DialogSurface data-testid="measure-dialog">
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <DialogBody>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogContent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            <span>
                                {isNew
                                    ? "The measure exists only in this query. The model is not changed."
                                    : model
                                      ? "This changes the measure for this query only. The model's measure is not changed."
                                      : "This measure exists only in this query."}
                            </span>
                            <Field label="Name" required={isNew} validationMessage={submitted || saveError ? (saveError ?? nameError) : null}>
                                <Input
                                    data-testid="measure-name"
                                    value={name}
                                    readOnly={!isNew}
                                    autoFocus={isNew}
                                    onChange={(_, data) => {
                                        setName(data.value);
                                        setSaveError(null);
                                    }}
                                />
                            </Field>
                            <Field label="Table" hint={model ? "A model measure stays on its own table." : "The table the measure is listed under."} validationMessage={submitted ? tableError : null}>
                                <Select data-testid="measure-table" value={table} disabled={!!model} onChange={(_, data) => setTable(data.value)}>
                                    {tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                                </Select>
                            </Field>
                            <Field label="Expression" required validationMessage={submitted ? expressionError : null}>
                                <ExpressionEditor value={expression} onChange={setExpression} ariaLabel="Expression" autoFocus={!isNew} />
                            </Field>
                            {isNew && content.attached && (
                                <Checkbox data-testid="measure-add-to-output" label="Add to the query's output" checked={addToOutput} onChange={(_, data) => setAddToOutput(data.checked === true)} />
                            )}
                            {isNew && !content.attached && <span>The DAX was edited by hand, so the definition is added to the DEFINE block of the text.</span>}
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" data-testid="measure-cancel" onClick={onClose}>Cancel</Button>
                            <Button appearance="primary" type="submit" data-testid="measure-save">{isNew ? "Create" : "Save"}</Button>
                        </DialogActions>
                    </DialogBody>
                </form>
            </DialogSurface>
        </Dialog>
    );
}
