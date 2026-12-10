import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, DialogTrigger } from "@fluentui/react-components";
import { useState } from "react";
import { useServices } from "@/app/services";
import { selectSelectedModel, useApp } from "@/app/store";
import { downloadFile } from "@/excel/download";
import { linkedWorkbook } from "@/excel/connected-workbook";
import { Icon } from "@/layout/Icon";
import { runPlatformChecks, type CheckResult } from "./platform-checks";

/** The Help tab's "Platform checks" button and report. Only shown in the deployed app. */
export function PlatformChecks() {
    const { platformChecks } = useServices();
    const model = useApp(selectSelectedModel);
    const models = useApp((s) => s.models);
    const [results, setResults] = useState<CheckResult[] | null>(null);
    const [running, setRunning] = useState(false);
    if (!platformChecks) return null;

    const report = results ? JSON.stringify({ at: new Date().toISOString(), model: model?.name ?? null, userAgent: navigator.userAgent, results }, null, 2) : "";
    const run = async () => {
        if (!model) return;
        setRunning(true);
        try {
            setResults(await runPlatformChecks(platformChecks.execute, model, models));
        } catch (error) {
            setResults([{ check: "Platform checks", status: "failed", detail: error instanceof Error ? error.message : String(error) }]);
        } finally {
            setRunning(false);
        }
    };

    return (
        <Dialog>
            <DialogTrigger disableButtonEnhancement>
                <button type="button" className="tb" data-testid="help-platform-checks">
                    <Icon name="check" />
                    Platform checks
                </button>
            </DialogTrigger>
            <DialogSurface style={{ maxWidth: 760 }}>
                <DialogBody>
                    <DialogTitle>Platform checks</DialogTitle>
                    <DialogContent>
                        <p style={{ marginTop: 0 }}>
                            These run a few read-only queries against {model ? model.name : "the selected model"} as you, call DAX Formatter once, and report what the frame allows.
                            They are the checks listed in docs/feasibility.md that need the deployed app.
                        </p>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                            <Button appearance="primary" disabled={running || !model} onClick={() => void run()}>{running ? "Running…" : "Run the checks"}</Button>
                            <Button onClick={() => downloadFile("explore-plus-download-test.txt", "If you can read this, file downloads work from the deployed app.\r\n", "text/plain")}>Download a test file</Button>
                            <Button disabled={!model} onClick={() => model && downloadFile("explore-plus-linked-test.xlsx", linkedWorkbook(model, "Explore+ linked test", `EVALUATE\nROW ( "ok", 1 )`, null), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}>
                                Download a linked workbook
                            </Button>
                            <Button disabled={!results} onClick={() => void navigator.clipboard.writeText(report)}>Copy the report</Button>
                        </div>
                        {results && (
                            <>
                                <table data-testid="platform-check-results" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                                    <tbody>
                                        {results.map((result) => (
                                            <tr key={result.check} style={{ borderTop: "1px solid #e0e0e0" }}>
                                                <td style={{ padding: "4px 10px 4px 0", whiteSpace: "nowrap", verticalAlign: "top" }}>{result.check}</td>
                                                <td style={{ padding: "4px 10px 4px 0", fontWeight: 600, verticalAlign: "top", color: result.status === "failed" ? "#b10e1c" : result.status === "ok" ? "#117865" : "#616161" }}>{result.status}</td>
                                                <td style={{ padding: "4px 0", wordBreak: "break-word" }}>{result.detail}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <textarea readOnly aria-label="Report" value={report} style={{ width: "100%", height: 120, marginTop: 10, font: "11px Consolas, monospace" }} />
                            </>
                        )}
                    </DialogContent>
                    <DialogActions>
                        <DialogTrigger disableButtonEnhancement>
                            <Button>Close</Button>
                        </DialogTrigger>
                    </DialogActions>
                </DialogBody>
            </DialogSurface>
        </Dialog>
    );
}
