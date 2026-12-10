import { useEffect, useState } from "react";
import { useApp } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { usePopup } from "@/layout/usePopup";
import type { DataType } from "@/model/types";
import { formatValue } from "./builder-edits";
import { searchesModel, VALUE_LIST_LIMIT, type ColumnValues } from "./column-values";
import type { FilterValue } from "./types";

interface ValuePickerProps {
    readonly table: string;
    readonly column: string;
    readonly dataType: DataType;
    /** The column as the filter names it, for the controls' labels. */
    readonly label: string;
    readonly values: readonly FilterValue[];
    readonly onValues: (values: FilterValue[]) => void;
}

/** The control beside a filter's list of values that opens the column's own values to tick. */
export function ValuePicker(props: ValuePickerProps) {
    const { open, toggle, ref } = usePopup();
    return (
        <div className="xp-anchor xp-values" ref={ref}>
            <button type="button" className="btn" aria-label={`Pick values for ${props.label}`} aria-haspopup="menu" aria-expanded={open} data-testid="filter-pick-values" onClick={toggle}>
                <Icon name="check" size={12} />Pick values
            </button>
            {/* Mounted while it is open, so each opening asks the model again. */}
            {open && <ValueList {...props} />}
        </div>
    );
}

interface Load extends ColumnValues {
    readonly loading: boolean;
    readonly error: string | null;
}

/** How long typing has to pause before the model is asked, so each key is not a query. */
const SEARCH_PAUSE_MS = 300;

function ValueList({ table, column, dataType, label, values, onValues }: ValuePickerProps) {
    const loadColumnValues = useApp((s) => s.loadColumnValues);
    const [search, setSearch] = useState("");
    const [load, setLoad] = useState<Load>({ loading: true, error: null, values: [], truncated: false });
    // A text column with more values than the list holds is searched by the model, which can find the ones not loaded.
    // Any other list is complete, or is not text, and is searched here.
    const [beyond, setBeyond] = useState(false);
    const needle = search.trim();
    const asked = beyond ? needle : "";

    useEffect(() => {
        let stale = false;
        const timer = setTimeout(() => {
            setLoad((current) => ({ ...current, loading: true, error: null }));
            loadColumnValues(table, column, asked).then(
                (result) => {
                    if (stale) return;
                    setLoad({ loading: false, error: null, ...result });
                    if (asked === "" && result.truncated && searchesModel(dataType)) setBeyond(true);
                },
                (error: unknown) => {
                    if (!stale) setLoad({ loading: false, error: error instanceof Error ? error.message : String(error), values: [], truncated: false });
                },
            );
        }, asked === "" ? 0 : SEARCH_PAUSE_MS);
        return () => {
            stale = true;
            clearTimeout(timer);
        };
    }, [loadColumnValues, table, column, dataType, asked]);

    const shown = beyond ? load.values : load.values.filter((value) => formatValue(value).toLowerCase().includes(needle.toLowerCase()));
    const toggle = (value: FilterValue) => onValues(values.includes(value) ? values.filter((existing) => existing !== value) : [...values, value]);

    return (
        <div className="menu open xp-pick" role="menu" aria-label={`Values of ${label}`} aria-busy={load.loading} data-testid="values-picker">
            <label className="find">
                <Icon name="search" />
                <input autoFocus type="search" placeholder="Search values" aria-label="Search values" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            {load.error !== null ? (
                <div className="xp-hint xp-values-err" role="alert" data-testid="values-error">The values could not be loaded. {load.error}</div>
            ) : load.loading && load.values.length === 0 ? (
                <div className="xp-hint" role="status">Loading values…</div>
            ) : (
                <div className="xp-pick-list">
                    {shown.map((value) => {
                        const text = formatValue(value);
                        const checked = values.includes(value);
                        return (
                            <button key={text} type="button" role="menuitemcheckbox" aria-checked={checked} className="mi" onClick={() => toggle(value)}>
                                <span className={`cb${checked ? " on" : ""}`} />
                                <span className="ell">{text}</span>
                            </button>
                        );
                    })}
                    {shown.length === 0 && <div className="xp-hint">{needle === "" ? "This column has no values." : `No values match "${search}".`}</div>}
                </div>
            )}
            {load.truncated && (
                <div className="mf" data-testid="values-truncated">
                    Only the first {VALUE_LIST_LIMIT} values are shown. {searchesModel(dataType) ? "Search to find others." : "Type any others in the box."}
                </div>
            )}
        </div>
    );
}
