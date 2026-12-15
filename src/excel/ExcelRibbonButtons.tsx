import { useRef, type ChangeEvent } from "react";
import { selectActiveTab, selectMetadata, selectSelectedModel, useApp, useAppStore, type AppStore, type Notice } from "@/app/store";
import { hasQueryToRun } from "@/app/tab";
import { limitBuilderDax } from "@/builder/parse";
import { Icon, type IconName } from "@/layout/Icon";
import { usePopup } from "@/layout/usePopup";
import { canDownloadFiles, downloadFile, DOWNLOADS_UNAVAILABLE, safeFileName } from "./download";
import { buildExportData, copiedMessage, exportClipboardText } from "./export-data";
import { linkedWorkbook, pivotWorkbook } from "./connected-workbook";
import { MAX_OPEN_FILE_BYTES, openFromFile } from "./open-from-excel";
import { paneFields } from "./power-bi-pane";
import "./excel.css";

type ExportKind = "copy" | "static" | "linked" | "pivot";

const EXPORTS: readonly { kind: ExportKind; icon: IconName; label: string; description: string; failed: string }[] = [
    { kind: "copy", icon: "copy", label: "Copy to clipboard", description: "Paste straight into Excel", failed: "Could not copy the result" },
    { kind: "static", icon: "table", label: "Static", description: "Workbook with a copy of the current result (.xlsx)", failed: "Could not create the workbook" },
    { kind: "linked", icon: "link", label: "Linked table", description: "Workbook with a table that runs this query when it is refreshed (.xlsx)", failed: "Could not create the workbook" },
    { kind: "pivot", icon: "builder", label: "PivotTable on the model", description: "Workbook with a PivotTable connected to the model, no query (.xlsx)", failed: "Could not create the workbook" },
];

const NO_RESULT = "There is no result yet. Run the query first.";
const NO_QUERY = "The query is empty.";
const ONLY_DEFINITIONS = "The query only defines measures. Add a column or measure to its output first.";
const NO_MODEL = "No model is selected.";

/**
 * Whether the two exports that connect a workbook to the model are offered. The documentation site's
 * demo build has them off: its models are made up, so Excel would open the workbook and fail to load it.
 */
const CONNECTED_EXPORTS_AVAILABLE = import.meta.env.VITE_EXPLORE_CONNECTED_EXPORTS !== "off";
const NO_CONNECTED_EXPORTS = "Not in the demo: its models are made up, so Excel would have nothing to connect to.";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const DOWNLOADS_REASON_ID = "xp-export-downloads-reason";

const errorText = (error: unknown) => (error instanceof Error && error.message ? error.message : String(error));

/**
 * Puts text on the clipboard. The Clipboard API is refused in a frame the host has not granted
 * `clipboard-write`, which is how the app runs when deployed, so the older copy command is tried too.
 */
async function copyText(text: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text);
        return;
    } catch {
        // Fall through to the copy command.
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    try {
        area.select();
        if (!document.execCommand("copy")) throw new Error("The browser did not allow access to the clipboard.");
    } finally {
        area.remove();
    }
}

/**
 * Selects the model and waits until its metadata has loaded or failed. `openExternal` decides
 * whether a query is attached from the metadata it finds at that moment, and straight after a
 * switch of model there is none yet, which would open every builder query detached.
 */
function whenMetadataSettled(store: AppStore, modelId: string): Promise<void> {
    const settled = () => {
        const status = store.getState().metadataByModel[modelId]?.status;
        return status === "ready" || status === "unavailable";
    };
    if (store.getState().selectedModelId !== modelId) store.getState().selectModel(modelId);
    if (settled()) return Promise.resolve();
    return new Promise((resolve) => {
        const unsubscribe = store.subscribe(() => {
            if (!settled()) return;
            unsubscribe();
            resolve();
        });
    });
}

/** The ribbon's Export menu and its Open from Excel button. */
export function ExcelRibbonButtons() {
    const { open, toggle, close, ref } = usePopup<HTMLSpanElement>();
    const store = useAppStore();
    const fileInput = useRef<HTMLInputElement>(null);
    // The last failure reported from here, so a later success can take that message down again.
    const lastError = useRef<Notice | null>(null);

    const hasModel = useApp((s) => s.selectedModelId !== null);
    const hasResult = useApp((s) => !!selectActiveTab(s)?.result.lastSuccess);
    const hasQuery = useApp((s) => (selectActiveTab(s)?.content.dax.trim() ?? "") !== "");
    // A builder query with nothing in its output is only its DEFINE block, which Excel could not refresh.
    const hasQueryToLink = useApp((s) => { const tab = selectActiveTab(s); return !!tab && hasQueryToRun(tab.content); });
    const downloads = canDownloadFiles();

    /** Why an export cannot be used right now, apart from downloads being withheld. */
    const blocked: Readonly<Record<ExportKind, string | null>> = {
        copy: hasResult ? null : NO_RESULT,
        static: hasResult ? null : NO_RESULT,
        linked: !CONNECTED_EXPORTS_AVAILABLE ? NO_CONNECTED_EXPORTS : !hasModel ? NO_MODEL : !hasQuery ? NO_QUERY : hasQueryToLink ? null : ONLY_DEFINITIONS,
        pivot: !CONNECTED_EXPORTS_AVAILABLE ? NO_CONNECTED_EXPORTS : hasModel ? null : NO_MODEL,
    };
    const withheld = (kind: ExportKind) => kind !== "copy" && !downloads;

    const fail = (text: string) => {
        lastError.current = { kind: "error", text };
        store.getState().setNotice(lastError.current);
    };
    const succeed = (text?: string) => {
        const { notice, setNotice } = store.getState();
        if (text) setNotice({ kind: "info", text });
        else if (notice && notice === lastError.current) setNotice(null);
    };

    const exportAs = async (kind: ExportKind) => {
        // Read when the command runs, not when the menu was drawn, so the export is of what is on screen now.
        const state = store.getState();
        const tab = selectActiveTab(state);
        const model = selectSelectedModel(state);
        const success = tab?.result.lastSuccess;

        if (kind === "copy") {
            if (!tab || !success) return;
            const data = buildExportData(success.result, tab.gridView, selectMetadata(state));
            await copyText(exportClipboardText(data));
            succeed(copiedMessage(data.rows.length));
        } else if (kind === "static") {
            if (!tab || !success) return;
            const data = buildExportData(success.result, tab.gridView, selectMetadata(state));
            // ExcelJS is large, so it is only fetched when a workbook is first asked for.
            const { buildStaticWorkbook } = await import("./xlsx-writer");
            const bytes = await buildStaticWorkbook({ sheetName: tab.name, columns: data.columns, rows: data.rows });
            downloadFile(`${safeFileName(tab.name)}.xlsx`, bytes, XLSX_TYPE);
            succeed();
        } else if (kind === "linked") {
            if (!tab || !model || !hasQueryToRun(tab.content)) return;
            // A detached query's builder state no longer describes its DAX, so it is not sent along.
            const builder = tab.content.attached ? tab.content.builder : null;
            // A builder query goes to Excel with its row limit applied by the model, as it runs here. Any other query goes as it is written.
            const metadata = selectMetadata(state);
            const limited = metadata ? limitBuilderDax(tab.content.dax, tab.content.rowLimit, metadata) : null;
            // A query of columns and the model's own measures is also described to Excel's Power BI pane.
            const pane = paneFields(builder, metadata);
            downloadFile(`${safeFileName(tab.name)}.xlsx`, linkedWorkbook(model, tab.name, limited ?? tab.content.dax, builder, pane), XLSX_TYPE);
            succeed();
        } else {
            if (!model) return;
            downloadFile(`${safeFileName(model.name, "model")}.xlsx`, pivotWorkbook(model), XLSX_TYPE);
            succeed();
        }
    };

    const choose = (kind: ExportKind, failed: string) => {
        if (blocked[kind] || withheld(kind)) return;
        close();
        exportAs(kind).catch((error: unknown) => fail(`${failed}: ${errorText(error)}`));
    };

    const openFile = async (file: File) => {
        // Checked before the file is read into memory.
        if (file.size > MAX_OPEN_FILE_BYTES) return fail(`"${file.name}" is too large to open here.`);
        const opened = openFromFile(file.name, new Uint8Array(await file.arrayBuffer()), store.getState().models);
        if (opened.status === "noQuery") return fail(`No query was found in "${file.name}".`);
        if (opened.status === "unregisteredModel") {
            const model = opened.modelId ? `model ${opened.modelId}, which` : "a model that";
            return fail(`The query in "${file.name}" is for ${model} is not available in the app, so it was not opened.`);
        }
        const { model, dax, builder } = opened;
        if (store.getState().probes[model.id]?.status !== "available") {
            return fail(`The query in "${file.name}" is for ${model.name}, which is not available to you, so it was not opened.`);
        }
        await whenMetadataSettled(store, model.id);
        store.getState().openExternal(model.id, file.name.replace(/\.[^.]*$/, "") || file.name, dax, builder);
        succeed();
    };

    const onFileChosen = (event: ChangeEvent<HTMLInputElement>) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        // Cleared at once, so choosing the same file again is still a change.
        input.value = "";
        if (file) openFile(file).catch((error: unknown) => fail(`Could not open "${file.name}": ${errorText(error)}`));
    };

    return (
        <>
            <span ref={ref} style={{ position: "relative" }}>
                <button type="button" className="tb" data-testid="export-button" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
                    <Icon name="excel" />Export<Icon name="chevD" size={12} />
                </button>
                {open && (
                    <div className="menu open xp-export" role="menu" aria-label="Export" data-testid="export-menu">
                        {EXPORTS.map(({ kind, icon, label, description, failed }) => {
                            const off = !!blocked[kind] || withheld(kind);
                            return (
                                <button
                                    key={kind}
                                    type="button"
                                    role="menuitem"
                                    className={`mi${off ? " off" : ""}`}
                                    // Not `disabled`: the entry stays focusable so its reason is reachable by keyboard.
                                    aria-disabled={off}
                                    aria-describedby={withheld(kind) ? DOWNLOADS_REASON_ID : undefined}
                                    data-testid={`export-${kind}`}
                                    onClick={() => choose(kind, failed)}
                                >
                                    <Icon name={icon} />
                                    {/* Downloads being withheld is said once, below; any other reason replaces the description. */}
                                    <span>{label}<span className="ms">{withheld(kind) ? description : blocked[kind] ?? description}</span></span>
                                </button>
                            );
                        })}
                        {!downloads && <div className="mf" id={DOWNLOADS_REASON_ID} data-testid="export-downloads-reason">{DOWNLOADS_UNAVAILABLE}</div>}
                    </div>
                )}
            </span>
            <button type="button" className="tb" data-testid="open-excel-button" onClick={() => fileInput.current?.click()}>
                <Icon name="import" />Open from Excel
            </button>
            <input ref={fileInput} type="file" accept=".odc,.xlsx" hidden data-testid="open-excel-input" onChange={onFileChosen} />
        </>
    );
}
