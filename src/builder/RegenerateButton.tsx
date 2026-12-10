import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle } from "@fluentui/react-components";
import { useState } from "react";
import { selectMetadata, useApp } from "@/app/store";
import { METADATA_UNAVAILABLE } from "./query-state";

/** "Regenerate from builder", which replaces hand-edited DAX and so asks first. */
export function RegenerateButton({ testId }: { testId: string }) {
    const [confirming, setConfirming] = useState(false);
    const regenerate = useApp((s) => s.regenerateFromBuilder);
    // The DAX is generated against the model's metadata, so there is nothing to regenerate from without it.
    const metadata = useApp(selectMetadata);

    return (
        <>
            <button type="button" className="btn" data-testid={testId} disabled={!metadata} title={metadata ? undefined : METADATA_UNAVAILABLE} onClick={() => setConfirming(true)}>
                Regenerate from builder
            </button>
            <Dialog open={confirming} onOpenChange={(_, data) => setConfirming(data.open)}>
                <DialogSurface data-testid="regenerate-dialog">
                    <DialogBody>
                        <DialogTitle>Regenerate from builder?</DialogTitle>
                        <DialogContent>The DAX you edited by hand will be replaced by the query the builder generates. Your hand edits will be lost.</DialogContent>
                        <DialogActions>
                            <Button appearance="secondary" data-testid="regenerate-cancel" onClick={() => setConfirming(false)}>Keep my edits</Button>
                            <Button
                                appearance="primary"
                                data-testid="regenerate-confirm"
                                onClick={() => {
                                    regenerate();
                                    setConfirming(false);
                                }}
                            >
                                Replace with builder query
                            </Button>
                        </DialogActions>
                    </DialogBody>
                </DialogSurface>
            </Dialog>
        </>
    );
}
