import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/layout/Icon";
import type { QueryResult } from "@/model/types";
import type { GridSort, GridView } from "./types";
import { BLANK_LABEL, excludedFor, filterEntries, withExcluded, withSort, type GridColumn } from "./view-model";

/** A result can have thousands of distinct values; the list shows this many and search narrows it. */
const MAX_LISTED = 200;
export const COLUMN_MENU_WIDTH = 232;

interface ColumnMenuProps {
    column: GridColumn;
    result: QueryResult;
    view: GridView;
    /** Viewport position of the header cell's bottom-left corner. */
    left: number;
    top: number;
    /** True when this column's in-place sort or filter can be moved into the query. */
    canAddToQuery: boolean;
    onChange(view: GridView): void;
    onAddToQuery(): void;
    onClose(returnFocus: boolean): void;
}

/** The sort and filter menu of one grid column. Everything in it acts on the rows already returned. */
export function ColumnMenu({ column, result, view, left, top, canAddToQuery, onChange, onAddToQuery, onClose }: ColumnMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);
    const selectAllRef = useRef<HTMLInputElement>(null);
    const [search, setSearch] = useState("");

    const entries = useMemo(() => filterEntries(result, column), [result, column]);
    const excluded = excludedFor(view, column.name);
    const hidden = new Set(excluded);
    const sort = view.sort?.column === column.name ? view.sort.direction : null;

    const needle = search.trim().toLowerCase();
    const display = (text: string) => (text === "" ? BLANK_LABEL : text);
    const matching = needle ? entries.filter((text) => display(text).toLowerCase().includes(needle)) : entries;
    const listed = matching.slice(0, MAX_LISTED);
    const shownCount = matching.filter((text) => !hidden.has(text)).length;
    const allShown = matching.length > 0 && shownCount === matching.length;
    const someShown = shownCount > 0 && !allShown;

    useEffect(() => {
        menuRef.current?.focus({ preventScroll: true });
    }, []);

    useEffect(() => {
        if (selectAllRef.current) selectAllRef.current.indeterminate = someShown;
    }, [someShown]);

    useEffect(() => {
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Element;
            // A header's own funnel button opens, switches or closes the menu itself.
            if (menuRef.current?.contains(target) || target.closest?.("[data-column-menu-button]")) return;
            onClose(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose(true);
        };
        const onResize = () => onClose(false);
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        window.addEventListener("resize", onResize);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("resize", onResize);
        };
    }, [onClose]);

    const applySort = (next: GridSort | null) => {
        onChange(withSort(view, next));
        onClose(true);
    };
    const toggleValue = (text: string) => {
        onChange(withExcluded(view, column.name, hidden.has(text) ? excluded.filter((value) => value !== text) : [...excluded, text]));
    };
    /** Ticks or unticks the values the search is showing, leaving the rest as they are. */
    const toggleAll = () => {
        const inSearch = new Set(matching);
        const others = excluded.filter((value) => !inSearch.has(value));
        onChange(withExcluded(view, column.name, allShown ? [...others, ...matching] : others));
    };

    return (
        <div
            ref={menuRef}
            className="menu open xp-res-colmenu"
            role="dialog"
            aria-label={`Sort and filter ${column.label}`}
            tabIndex={-1}
            data-testid="column-menu"
            data-column={column.name}
            style={{ left, top, width: COLUMN_MENU_WIDTH, maxHeight: `calc(100vh - ${Math.round(top) + 8}px)` }}
        >
            <button type="button" className={`mi${sort === "asc" ? " on" : ""}`} aria-pressed={sort === "asc"} onClick={() => applySort({ column: column.name, direction: "asc" })}>
                <Icon name="arrU" />Sort ascending
            </button>
            <button type="button" className={`mi${sort === "desc" ? " on" : ""}`} aria-pressed={sort === "desc"} onClick={() => applySort({ column: column.name, direction: "desc" })}>
                <Icon name="arrD" />Sort descending
            </button>
            {sort && (
                <button type="button" className="mi" onClick={() => applySort(null)}>
                    <Icon name="close" />Clear sort
                </button>
            )}

            <label className="find xp-res-colmenu-find">
                <Icon name="search" />
                <input type="search" placeholder="Search values" aria-label="Search values" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <div className="xp-res-colmenu-values" role="group" aria-label="Values">
                {matching.length > 0 && (
                    <label className="mi">
                        <input ref={selectAllRef} type="checkbox" className="xp-res-check" checked={allShown} onChange={toggleAll} />
                        <span className={`cb${allShown ? " on" : someShown ? " some" : ""}`} aria-hidden />
                        (Select all)
                    </label>
                )}
                {listed.map((text) => (
                    <label key={text} className="mi" data-value={text}>
                        <input type="checkbox" className="xp-res-check" checked={!hidden.has(text)} onChange={() => toggleValue(text)} />
                        <span className={`cb${hidden.has(text) ? "" : " on"}`} aria-hidden />
                        <span className="ell" title={display(text)}>{display(text)}</span>
                    </label>
                ))}
                {matching.length === 0 && <div className="mh">No values match.</div>}
                {matching.length > listed.length && <div className="mh">{(matching.length - listed.length).toLocaleString("en")} more values. Search to narrow the list.</div>}
            </div>
            {excluded.length > 0 && (
                <button type="button" className="mi" onClick={() => onChange(withExcluded(view, column.name, []))}>
                    <Icon name="close" />Clear filter
                </button>
            )}

            <div className="mf">
                Sorts and filters the rows already returned. The query is not run again.
                {canAddToQuery && (
                    <>
                        {" "}
                        <button type="button" className="lnk" data-testid="menu-add-to-query" onClick={onAddToQuery}>Add to query</button>
                    </>
                )}
            </div>
        </div>
    );
}
