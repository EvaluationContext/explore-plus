import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/layout/Icon";
import type { QueryResult } from "@/model/types";
import { COLUMN_MENU_WIDTH, ColumnMenu } from "./ColumnMenu";
import { moveSelection, selectEverything, selectionBounds, selectionClipboardText, selectTo, type CellPosition, type GridSelection } from "./selection";
import type { GridView } from "./types";
import { columnWidths, excludedFor, MAX_RESIZED_WIDTH, MIN_COLUMN_WIDTH, withColumnWidth, type GridColumn, type ResizedWidths } from "./view-model";

/** Kept in step with `.xp-res-grid` in results.css: the virtualiser positions rows from these heights. */
const ROW_HEIGHT = 24;
const HEADER_HEIGHT = 26;
/** Rows measured to size the columns. Wider values further down are cut off with an ellipsis. */
const WIDTH_SAMPLE_ROWS = 1000;
const LONG_TEXT = 50;
/** Around a header's label: cell padding, the funnel, and room for the sort arrow. */
const HEADER_CHROME = 66;
/** How far an arrow key moves a column's edge. */
const KEY_STEP = 16;
/** Where each arrow key takes the selected cell. */
const ARROW_STEPS: Readonly<Record<string, { down: number; across: number }>> = {
    ArrowUp: { down: -1, across: 0 },
    ArrowDown: { down: 1, across: 0 },
    ArrowLeft: { down: 0, across: -1 },
    ArrowRight: { down: 0, across: 1 },
};

/** The cell a pointer event landed on, or null for a row number, a header or the space around the table. */
function cellAt(target: EventTarget): CellPosition | null {
    const cell = target instanceof Element ? target.closest("td") : null;
    const row = cell?.parentElement?.dataset.row;
    if (!cell || !row || cell.cellIndex === 0) return null;
    return { row: Number(row) - 1, column: cell.cellIndex - 1 };
}

let measureContext: CanvasRenderingContext2D | null | undefined;

/** Measures text in the app's font, bold for headers. Falls back to a per-character estimate where there is no canvas. */
function textWidth(text: string, font: string): number {
    if (measureContext === undefined) measureContext = document.createElement("canvas").getContext("2d");
    if (!measureContext) return text.length * 7;
    measureContext.font = font;
    return measureContext.measureText(text).width;
}

interface ColumnMeasures {
    /** The row-number column, which is never resized or squeezed. */
    readonly index: number;
    /** What each column needs to show its whole header and its widest sampled value. */
    readonly content: number[];
    /** The least each column can be squeezed to: its header label, funnel and sort arrow, and its widest sampled value. Only the header's type gives way. */
    readonly minimum: number[];
    /** The width each column's widest sampled value needs, to tell when cells are being cut off. */
    readonly cell: number[];
}

/**
 * Text measurements worked out once per result, from the headers and the sampled values.
 * Rows are virtualised, so letting the table size itself would make columns jump while scrolling.
 */
function measureColumns(columns: readonly GridColumn[], result: QueryResult): ColumnMeasures {
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const cellFont = `12px ${family}`;
    const sample = result.rows.slice(0, WIDTH_SAMPLE_ROWS);
    const measures: ColumnMeasures = { index: Math.ceil(Math.max(36, textWidth(String(result.rows.length), cellFont) + 26)), content: [], minimum: [], cell: [] };

    for (const column of columns) {
        const label = textWidth(column.label, `600 12px ${family}`) + HEADER_CHROME;
        // The type sits 6px after the label.
        const header = label + textWidth(column.typeLabel, `10px ${family}`) + 6;
        // Every distinct value is measured: the columns are no wider than their content, so the text with the most characters is not a safe stand-in for the widest.
        const seen = new Set<string>();
        let widest = 0;
        for (const row of sample) {
            const text = column.format(row[column.index]);
            if (seen.has(text)) continue;
            seen.add(text);
            widest = Math.max(widest, textWidth(text, cellFont));
        }
        const cell = Math.ceil(widest + 28);
        measures.content.push(Math.ceil(Math.max(header, cell)));
        measures.minimum.push(Math.ceil(Math.max(label, cell)));
        measures.cell.push(cell);
    }
    return measures;
}

interface ResultsGridProps {
    result: QueryResult;
    columns: readonly GridColumn[];
    /** The rows to show, after the in-place sort and filter. */
    rows: readonly (readonly unknown[])[];
    view: GridView;
    /** The column widths the viewer has set by hand. Held by the panel, so they outlast the grid being hidden. */
    resized: ResizedWidths | null;
    /** A query is running, so the grid is out of reach until it ends. */
    busy: boolean;
    /** Whether "Add to query" has something to move for this column. */
    canAddToQuery(columnName: string): boolean;
    onViewChange(view: GridView): void;
    onResizedChange(resized: ResizedWidths): void;
    onAddToQuery(columnName: string): void;
    onClearView(): void;
}

interface OpenMenu {
    readonly column: string;
    readonly left: number;
    readonly top: number;
}

interface EdgeDrag {
    readonly column: string;
    readonly startX: number;
    readonly startWidth: number;
}

/** The result as a table: typed headers with a sort and filter menu and an edge to resize by, numbered rows, virtualised. */
export function ResultsGrid({ result, columns, rows, view, resized, busy, canAddToQuery, onViewChange, onResizedChange, onAddToQuery, onClearView }: ResultsGridProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [menu, setMenu] = useState<OpenMenu | null>(null);
    // The menu is drawn over a grid that cannot be used while a query runs, so a run that starts with it open closes it.
    if (busy && menu) setMenu(null);

    const measures = useMemo(() => measureColumns(columns, result), [columns, result]);
    const names = useMemo(() => columns.map((column) => column.name), [columns]);

    // The pane's width changes with the Table and Visual switches, a collapsed side pane, a vertical scrollbar and the window.
    const [paneWidth, setPaneWidth] = useState(0);
    useLayoutEffect(() => {
        const pane = scrollRef.current;
        if (!pane) return;
        const observer = new ResizeObserver(() => setPaneWidth(pane.clientWidth));
        observer.observe(pane);
        return () => observer.disconnect();
    }, []);
    const drag = useRef<EdgeDrag | null>(null);
    const [resizing, setResizing] = useState<{ readonly column: string; readonly widths: readonly number[] } | null>(null);
    const widths = useMemo(() => {
        const fitted = columnWidths(names, measures, resized, paneWidth - measures.index);
        // While an edge is dragged the other columns hold still, so the edge stays under the pointer. They settle into the pane again when it is let go.
        return resizing ? fitted.map((width, index) => (names[index] === resizing.column ? width : resizing.widths[index] ?? width)) : fitted;
    }, [names, measures, resized, paneWidth, resizing]);
    const tableWidth = measures.index + widths.reduce((sum, width) => sum + width, 0);
    const resize = (column: string, width: number) => onResizedChange(withColumnWidth(resized, names, column, width));
    /** The whole header and the widest sampled value, however long: wider than a column makes itself when a value is very long. */
    const fit = (column: GridColumn) => resize(column.name, measures.content[column.index]);

    // The rule only says the React Compiler would skip this component; the app does not use the compiler.
    // eslint-disable-next-line react-hooks/incompatible-library
    const virtualizer = useVirtualizer({
        count: rows.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => ROW_HEIGHT,
        scrollMargin: HEADER_HEIGHT,
        overscan: 12,
    });
    const items = virtualizer.getVirtualItems();
    const padTop = items.length ? items[0].start - HEADER_HEIGHT : 0;
    const padBottom = items.length ? virtualizer.getTotalSize() - (items[items.length - 1].end - HEADER_HEIGHT) : 0;

    const closeMenu = useCallback((returnFocus: boolean) => {
        // The open column's funnel is the one marked expanded.
        if (returnFocus) scrollRef.current?.querySelector<HTMLElement>('[data-column-menu-button][aria-expanded="true"]')?.focus();
        setMenu(null);
    }, []);

    const toggleMenu = (column: GridColumn, button: HTMLElement) => {
        if (menu?.column === column.name) {
            setMenu(null);
            return;
        }
        const header = button.closest("th")!.getBoundingClientRect();
        const left = Math.max(8, Math.min(header.left, window.innerWidth - COLUMN_MENU_WIDTH - 8));
        setMenu({ column: column.name, left, top: header.bottom + 2 });
    };

    // The selection is of positions in the rows as shown, so it goes with them: a new result, sort or filter starts with nothing selected.
    const [selected, setSelected] = useState<{ readonly rows: ResultsGridProps["rows"]; readonly selection: GridSelection } | null>(null);
    const selection = selected?.rows === rows ? selected.selection : null;
    const bounds = selection ? selectionBounds(selection) : null;
    const select = (next: GridSelection | null) => setSelected(next && { rows, selection: next });
    const selecting = useRef(false);

    /** Scrolls a cell into view, clear of the header that stays at the top. Rows are all one height, so its place is known without it being drawn. */
    const reveal = (cell: CellPosition) => {
        const pane = scrollRef.current;
        if (!pane) return;
        const top = cell.row * ROW_HEIGHT;
        const bottom = top + ROW_HEIGHT + HEADER_HEIGHT;
        if (top < pane.scrollTop) pane.scrollTop = top;
        else if (bottom > pane.scrollTop + pane.clientHeight) pane.scrollTop = bottom - pane.clientHeight;
        const left = measures.index + widths.slice(0, cell.column).reduce((sum, width) => sum + width, 0);
        const right = left + widths[cell.column];
        if (left < pane.scrollLeft) pane.scrollLeft = left;
        else if (right > pane.scrollLeft + pane.clientWidth) pane.scrollLeft = right - pane.clientWidth;
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "a") {
            select(selectEverything(rows.length, columns.length));
            // The browser would otherwise select the text of the whole page.
            event.preventDefault();
            return;
        }
        // The other keys belong to whatever inside the grid has the focus: a header's edge resizes with the arrows.
        if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey || rows.length === 0 || columns.length === 0) return;
        const step = ARROW_STEPS[event.key];
        if (step) {
            // With nothing selected, an arrow key starts at the first row on screen, so the keyboard alone can select.
            const next = selection
                ? moveSelection(selection, step, rows.length, columns.length, event.shiftKey)
                : selectTo(null, { row: Math.min(rows.length - 1, Math.ceil(event.currentTarget.scrollTop / ROW_HEIGHT)), column: 0 }, false);
            select(next);
            reveal(next.focus);
        } else if (event.key === "Escape" && selection) select(null);
        else return;
        event.preventDefault();
    };

    const menuColumn = menu ? columns.find((column) => column.name === menu.column) : undefined;
    const span = columns.length + 1;

    return (
        <>
            {/* The menu is placed against the viewport, so it would be left behind if the grid moved under it. */}
            <div
                className="grid xp-res-grid"
                ref={scrollRef}
                // Focusable so that a click on a cell brings the keyboard here, for the arrow keys, select all and copy.
                tabIndex={0}
                data-testid="results-grid"
                data-selection={selection ? true : undefined}
                onScroll={() => menu && setMenu(null)}
                onKeyDown={onKeyDown}
                // The copy event carries its own clipboard, which works where the host frame refuses the Clipboard API.
                onCopy={(event) => {
                    if (!selection) return;
                    event.clipboardData.setData("text/plain", selectionClipboardText(selection, columns, rows));
                    event.preventDefault();
                }}
            >
                <table data-testid="results-table" aria-rowcount={rows.length + 1} style={{ width: tableWidth }}>
                    <colgroup>
                        <col style={{ width: measures.index }} />
                        {columns.map((column) => <col key={column.name} style={{ width: widths[column.index] }} />)}
                    </colgroup>
                    <thead>
                        <tr aria-rowindex={1}>
                            <th className="i" aria-label="Row number" />
                            {columns.map((column) => {
                                const sort = view.sort?.column === column.name ? view.sort.direction : null;
                                const filtered = excludedFor(view, column.name).length > 0;
                                const width = widths[column.index];
                                return (
                                    <th
                                        key={column.name}
                                        scope="col"
                                        className={column.numeric ? "r" : undefined}
                                        data-column={column.name}
                                        aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}
                                    >
                                        <span className="xp-res-th">
                                            <span className="ell" title={column.name} data-testid="column-label">{column.label}</span>
                                            <small data-testid="column-type">{column.typeLabel}</small>
                                            {sort && <Icon name={sort === "asc" ? "arrU" : "arrD"} size={12} className="xp-res-sorted" title={sort === "asc" ? "Sorted ascending" : "Sorted descending"} />}
                                            <button
                                                type="button"
                                                className={`xp-res-hf${filtered ? " on" : ""}`}
                                                aria-label={`Sort and filter ${column.label}`}
                                                aria-haspopup="dialog"
                                                aria-expanded={menu?.column === column.name}
                                                data-column-menu-button={column.name}
                                                data-filtered={filtered}
                                                onClick={(event) => toggleMenu(column, event.currentTarget)}
                                            >
                                                <Icon name="filter" className="hf" />
                                            </button>
                                        </span>
                                        <span
                                            role="separator"
                                            aria-orientation="vertical"
                                            aria-label={`Resize ${column.label}`}
                                            aria-valuemin={MIN_COLUMN_WIDTH}
                                            aria-valuemax={MAX_RESIZED_WIDTH}
                                            aria-valuenow={width}
                                            tabIndex={0}
                                            className="xp-res-edge"
                                            title="Drag to resize. Double-click to fit the content."
                                            data-column-edge={column.name}
                                            data-resizing={resizing?.column === column.name || undefined}
                                            onPointerDown={(event) => {
                                                if (event.button !== 0) return;
                                                // Captured, so the drag carries on when the pointer leaves the narrow edge.
                                                event.currentTarget.setPointerCapture(event.pointerId);
                                                drag.current = { column: column.name, startX: event.clientX, startWidth: width };
                                                setResizing({ column: column.name, widths });
                                            }}
                                            onPointerMove={(event) => {
                                                const from = drag.current;
                                                // A click moves nothing, and must not turn a width that follows the content into one set by hand.
                                                if (!from || from.column !== column.name || event.clientX === from.startX) return;
                                                resize(column.name, from.startWidth + event.clientX - from.startX);
                                            }}
                                            onLostPointerCapture={() => {
                                                drag.current = null;
                                                setResizing(null);
                                            }}
                                            onDoubleClick={() => fit(column)}
                                            onKeyDown={(event) => {
                                                if (event.key === "ArrowLeft" || event.key === "ArrowRight") resize(column.name, width + (event.key === "ArrowLeft" ? -KEY_STEP : KEY_STEP));
                                                else if (event.key === "Enter") fit(column);
                                                else return;
                                                // The arrow keys would otherwise scroll the grid as well.
                                                event.preventDefault();
                                            }}
                                        />
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody
                        onPointerDown={(event) => {
                            const cell = event.button === 0 ? cellAt(event.target) : null;
                            if (!cell) return;
                            selecting.current = true;
                            select(selectTo(selection, cell, event.shiftKey));
                        }}
                        onPointerMove={(event) => {
                            if (!selecting.current) return;
                            // The button can be let go outside the grid, where nothing says so.
                            if (!(event.buttons & 1)) {
                                selecting.current = false;
                                return;
                            }
                            const cell = cellAt(event.target);
                            if (cell && selection && (cell.row !== selection.focus.row || cell.column !== selection.focus.column)) select(selectTo(selection, cell, true));
                        }}
                        onPointerUp={() => {
                            selecting.current = false;
                        }}
                    >
                        {padTop > 0 && <tr className="xp-res-pad" aria-hidden style={{ height: padTop }}><td colSpan={span} /></tr>}
                        {items.map((item) => {
                            const row = rows[item.index];
                            const across = bounds && item.index >= bounds.top && item.index <= bounds.bottom ? bounds : null;
                            return (
                                <tr key={item.index} data-row={item.index + 1} aria-rowindex={item.index + 2}>
                                    <td className="i">{item.index + 1}</td>
                                    {columns.map((column) => {
                                        const text = column.format(row[column.index]);
                                        // A column narrower than its values cuts some off, so the full value is kept on hover.
                                        const cut = text.length > LONG_TEXT || widths[column.index] < measures.cell[column.index];
                                        const classes = [
                                            column.numeric ? "r" : "",
                                            across && column.index >= across.left && column.index <= across.right ? "xp-res-sel" : "",
                                            // The cell the selection started at, marked as Excel marks its active cell.
                                            selection?.anchor.row === item.index && selection.anchor.column === column.index ? "xp-res-anchor" : "",
                                        ].filter(Boolean).join(" ");
                                        return <td key={column.name} className={classes || undefined} title={cut ? text : undefined}>{text}</td>;
                                    })}
                                </tr>
                            );
                        })}
                        {padBottom > 0 && <tr className="xp-res-pad" aria-hidden style={{ height: padBottom }}><td colSpan={span} /></tr>}
                    </tbody>
                </table>
                {rows.length === 0 && (
                    <div className="xp-res-grid-empty" data-testid="no-rows">
                        {result.rows.length === 0 ? "The query returned no rows." : (
                            <>No rows match the filter. <button type="button" className="lnk" onClick={onClearView}>Clear all</button></>
                        )}
                    </div>
                )}
            </div>
            {menu && menuColumn && (
                <ColumnMenu
                    key={menu.column}
                    column={menuColumn}
                    result={result}
                    view={view}
                    left={menu.left}
                    top={menu.top}
                    canAddToQuery={canAddToQuery(menu.column)}
                    onChange={onViewChange}
                    onAddToQuery={() => {
                        onAddToQuery(menu.column);
                        setMenu(null);
                    }}
                    onClose={closeMenu}
                />
            )}
        </>
    );
}
