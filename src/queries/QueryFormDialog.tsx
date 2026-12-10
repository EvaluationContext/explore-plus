import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input, Textarea, tokens } from "@fluentui/react-components";
import { useState } from "react";
import { useReturnFocus } from "./hooks";
import { nameError } from "./save-flow";

interface QueryFormDialogProps {
    /** Prefix for the test ids: `<testId>-dialog`, `-name`, `-description`, `-confirm`, `-cancel`, `-error`. */
    readonly testId: string;
    readonly title: string;
    readonly intro?: string;
    readonly submitLabel: string;
    /** The starting name, or undefined to leave the name field out. */
    readonly name?: string;
    /** The starting description, or undefined to leave the description field out. */
    readonly description?: string;
    /** Resolves with a message to show when the change failed, or null when the dialog is done. */
    readonly onSubmit: (values: { name: string; description: string }) => Promise<string | null>;
    readonly onCancel: () => void;
}

/**
 * Asks for a query's name, its description, or both: saving a new query, renaming, editing the description.
 * Mount it while it is open: it takes its starting values when it mounts.
 */
export function QueryFormDialog({ testId, title, intro, submitLabel, name: initialName, description: initialDescription, onSubmit, onCancel }: QueryFormDialogProps) {
    const hasName = initialName !== undefined;
    const hasDescription = initialDescription !== undefined;
    const [name, setName] = useState(initialName ?? "");
    const [description, setDescription] = useState(initialDescription ?? "");
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    const invalidName = hasName ? nameError(name) : null;
    useReturnFocus();

    const submit = async () => {
        setSubmitted(true);
        if (invalidName || busy) return;
        setBusy(true);
        setFailure(null);
        const message = await onSubmit({ name: name.trim(), description: description.trim() });
        // On success the parent unmounts the dialog; only a failure leaves it open to try again.
        if (message !== null) {
            setFailure(message);
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={(_, data) => { if (!data.open && !busy) onCancel(); }}>
            <DialogSurface data-testid={`${testId}-dialog`} style={{ maxWidth: 440 }}>
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        void submit();
                    }}
                >
                    <DialogBody>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogContent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            {intro && <span>{intro}</span>}
                            {hasName && (
                                <Field label="Name" required validationMessage={submitted ? invalidName : null}>
                                    <Input data-testid={`${testId}-name`} value={name} autoFocus onChange={(_, data) => setName(data.value)} />
                                </Field>
                            )}
                            {hasDescription && (
                                <Field label="Description" hint="Optional. Shown when you point at the query in the list.">
                                    <Textarea data-testid={`${testId}-description`} value={description} autoFocus={!hasName} resize="vertical" rows={3} onChange={(_, data) => setDescription(data.value)} />
                                </Field>
                            )}
                            {failure && <span role="alert" data-testid={`${testId}-error`} style={{ color: tokens.colorPaletteRedForeground1 }}>{failure}</span>}
                        </DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" data-testid={`${testId}-cancel`} disabled={busy} onClick={onCancel}>Cancel</Button>
                            <Button appearance="primary" type="submit" data-testid={`${testId}-confirm`} disabled={busy}>{submitLabel}</Button>
                        </DialogActions>
                    </DialogBody>
                </form>
            </DialogSurface>
        </Dialog>
    );
}
