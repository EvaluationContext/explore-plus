import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, DialogTrigger } from "@fluentui/react-components";
import { SHORTCUTS } from "@/editor/shortcuts";
import { Icon } from "./Icon";

/** The Help tab's ribbon. For now it holds the keyboard shortcut list, which is also in docs/shortcuts.md. */
export function HelpRibbon() {
    return (
        <Dialog>
            <DialogTrigger disableButtonEnhancement>
                <button type="button" className="tb" data-testid="help-shortcuts">
                    <Icon name="palette" />
                    Keyboard shortcuts
                </button>
            </DialogTrigger>
            <DialogSurface>
                <DialogBody>
                    <DialogTitle>Keyboard shortcuts</DialogTitle>
                    <DialogContent>
                        <table data-testid="shortcuts-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                            <tbody>
                                {SHORTCUTS.map((shortcut) => (
                                    <tr key={`${shortcut.keys}-${shortcut.action}`}>
                                        <td style={{ padding: "3px 16px 3px 0", whiteSpace: "nowrap", fontFamily: "Consolas, monospace", verticalAlign: "top" }}>{shortcut.keys}</td>
                                        <td style={{ padding: "3px 0" }}>{shortcut.action}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </DialogContent>
                    <DialogActions>
                        <DialogTrigger disableButtonEnhancement>
                            <Button appearance="primary">Close</Button>
                        </DialogTrigger>
                    </DialogActions>
                </DialogBody>
            </DialogSurface>
        </Dialog>
    );
}
