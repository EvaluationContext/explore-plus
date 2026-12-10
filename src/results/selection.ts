import { guardFormula, rawCellText, toClipboardText } from "@/excel/clipboard";
import type { GridColumn } from "./view-model";

/** One cell of the grid: the row as shown, after the in-place sort and filter, and the column, both from 0. */
export interface CellPosition {
    readonly row: number;
    readonly column: number;
}

/**
 * The cells selected in the grid: the rectangle between the cell the selection started at and the
 * cell it was last taken to. Held as positions, not as cells on screen, so a range can run past the
 * rows the virtualised grid has drawn.
 */
export interface GridSelection {
    readonly anchor: CellPosition;
    readonly focus: CellPosition;
    /** Made by selecting everything at once, which copies the headers too. */
    readonly everything: boolean;
}

export interface SelectionBounds {
    readonly top: number;
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
}

export function selectionBounds(selection: GridSelection): SelectionBounds {
    return {
        top: Math.min(selection.anchor.row, selection.focus.row),
        bottom: Math.max(selection.anchor.row, selection.focus.row),
        left: Math.min(selection.anchor.column, selection.focus.column),
        right: Math.max(selection.anchor.column, selection.focus.column),
    };
}

/** A selection of the one cell, or with `extend` the earlier selection taken as far as that cell. */
export function selectTo(selection: GridSelection | null, cell: CellPosition, extend: boolean): GridSelection {
    return { anchor: extend && selection ? selection.anchor : cell, focus: cell, everything: false };
}

/** Every cell of a grid with this many rows and columns, or nothing when it has none. */
export function selectEverything(rowCount: number, columnCount: number): GridSelection | null {
    if (rowCount === 0 || columnCount === 0) return null;
    return { anchor: { row: 0, column: 0 }, focus: { row: rowCount - 1, column: columnCount - 1 }, everything: true };
}

/** The selection after an arrow key: the cell it was last taken to moves one step, staying in the grid, and with `extend` the range follows it. */
export function moveSelection(selection: GridSelection, step: { readonly down: number; readonly across: number }, rowCount: number, columnCount: number, extend: boolean): GridSelection {
    const within = (value: number, count: number) => Math.min(count - 1, Math.max(0, value));
    return selectTo(selection, { row: within(selection.focus.row + step.down, rowCount), column: within(selection.focus.column + step.across, columnCount) }, extend);
}

/**
 * The selected cells as text for the clipboard: tab-separated, one line per row, which Excel pastes
 * as one cell per value. Values are raw, as in the Copy to clipboard export, so numbers paste as
 * numbers, and text that Excel would run as a formula is marked as text. A range has no header row;
 * everything selected at once has one, like the export of the whole result.
 */
export function selectionClipboardText(selection: GridSelection, columns: readonly GridColumn[], rows: readonly (readonly unknown[])[]): string {
    const { top, bottom, left, right } = selectionBounds(selection);
    const selected = columns.slice(left, right + 1);
    const lines = rows.slice(top, bottom + 1).map((row) => selected.map((column) => rawCellText(row[column.index])));
    if (selection.everything) return toClipboardText(selected.map((column) => guardFormula(column.label)), lines);
    // The helper writes its first argument as a line like any other, so the first row stands in for the header it expects.
    return lines.length > 0 ? toClipboardText(lines[0], lines.slice(1)) : "";
}
