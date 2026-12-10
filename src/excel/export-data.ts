import type { DataType, ModelMetadata, QueryResult } from "@/model/types";
import { matchModelObject } from "@/results/format";
import { applyGridView } from "@/results/grid-view";
import type { GridView } from "@/results/types";
import { describeColumns } from "@/results/view-model";
import { guardFormula, rawCellText, toClipboardText } from "./clipboard";

/** One exported column: the grid's header, and what the workbook needs to type and format its cells. */
export interface ExportColumn {
    readonly header: string;
    readonly dataType: DataType;
    readonly formatString?: string;
}

/** The result as the grid shows it: the same headers, and the rows left after the in-place sort and filter. */
export interface ExportData {
    readonly columns: readonly ExportColumn[];
    readonly rows: readonly (readonly unknown[])[];
}

export function buildExportData(result: QueryResult, view: GridView, metadata: ModelMetadata | null): ExportData {
    // The grid's own column descriptions, so headers and the text the filters compare are the same as on screen.
    const described = describeColumns(result.columns, metadata);
    const { rows } = applyGridView(result, view, described.map((column) => column.format));
    const columns = described.map((column): ExportColumn => {
        const formatString = matchModelObject(column.name, metadata).formatString;
        return { header: column.label, dataType: column.dataType, ...(formatString ? { formatString } : {}) };
    });
    return { columns, rows };
}

/** Tab-separated text for the clipboard. Values are raw, not formatted, so Excel reads numbers as numbers. */
export function exportClipboardText(data: ExportData): string {
    return toClipboardText(
        data.columns.map((column) => guardFormula(column.header)),
        data.rows.map((row) => data.columns.map((_, index) => rawCellText(row[index]))),
    );
}

/** "Copied 10 rows." */
export function copiedMessage(rowCount: number): string {
    return `Copied ${rowCount.toLocaleString("en")} row${rowCount === 1 ? "" : "s"}.`;
}
