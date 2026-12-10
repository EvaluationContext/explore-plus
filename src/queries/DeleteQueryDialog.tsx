import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, tokens } from "@fluentui/react-components";
import { useState } from "react";
import { useApp } from "@/app/store";
import { useReturnFocus } from "./hooks";
import { errorText, sentence } from "./save-flow";
import type { SavedQuery } from "./types";

/** Confirms deleting a saved query. Mount it while it is open. */
export function DeleteQueryDialog({ query, onClose }: { query: SavedQuery; onClose: () => void }) {
    const deleteSaved = useApp((s) => s.deleteSaved);
    const refreshQueries = useApp((s) => s.refreshQueries);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    useReturnFocus();

    const confirm = async () => {
        setBusy(true);
        try {
            await deleteSaved(query.id);
            onClose();
        } catch (error) {
            // The versions are deleted before the query (docs/saved-queries.md), so a failure can leave the query without its history.
            setFailure(`"${query.name}" was not deleted: ${sentence(errorText(error))} Its earlier versions may already be gone. Deleting again is safe.`);
            setBusy(false);
            void refreshQueries().catch(() => undefined);
        }
    };

    return (
        <Dialog open onOpenChange={(_, data) => { if (!data.open && !busy) onClose(); }}>
            <DialogSurface data-testid="delete-dialog" style={{ maxWidth: 440 }}>
                <DialogBody>
                    <DialogTitle>Delete "{query.name}"?</DialogTitle>
                    <DialogContent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <span>The query and its earlier versions are deleted. This cannot be undone.</span>
                        <span>A tab that has the query open stays open as an unsaved query.</span>
                        {failure && <span role="alert" data-testid="delete-error" style={{ color: tokens.colorPaletteRedForeground1 }}>{failure}</span>}
                    </DialogContent>
                    <DialogActions>
                        <Button appearance="secondary" data-testid="delete-cancel" disabled={busy} onClick={onClose}>Cancel</Button>
                        <Button appearance="primary" data-testid="delete-confirm" disabled={busy} onClick={() => void confirm()}>Delete</Button>
                    </DialogActions>
                </DialogBody>
            </DialogSurface>
        </Dialog>
    );
}
