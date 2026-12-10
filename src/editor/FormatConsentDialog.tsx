import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle } from "@fluentui/react-components";

/** Shown before the first Format: formatting is the one place query text leaves Fabric, so the viewer has to agree to it. */
export function FormatConsentDialog({ open, onAnswer }: { open: boolean; onAnswer: (agreed: boolean) => void }) {
    return (
        <Dialog open={open} onOpenChange={(_, data) => { if (!data.open) onAnswer(false); }}>
            <DialogSurface data-testid="format-consent">
                <DialogBody>
                    <DialogTitle>Send this query to DAX Formatter?</DialogTitle>
                    <DialogContent>
                        <p>
                            Format tidies the query using DAX Formatter (daxformatter.com), a service run by SQLBI <b>outside Fabric</b>.
                            The whole text of the query is sent to it, including any measure definitions and filter values written in it.
                            Query results are not sent.
                        </p>
                        <p>If you agree, you will not be asked again.</p>
                    </DialogContent>
                    <DialogActions>
                        <Button appearance="primary" data-testid="format-consent-agree" onClick={() => onAnswer(true)}>Send and format</Button>
                        <Button data-testid="format-consent-cancel" onClick={() => onAnswer(false)}>Cancel</Button>
                    </DialogActions>
                </DialogBody>
            </DialogSurface>
        </Dialog>
    );
}
