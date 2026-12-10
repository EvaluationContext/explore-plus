import { useMemo, useState } from "react";
import { Icon } from "@/layout/Icon";
import { isNumeric, type ModelTable } from "@/model/types";
import { searchTables } from "./builder-edits";
import { fieldId } from "./query-state";
import type { OutputItem } from "./types";

interface FieldPickerProps {
    readonly tables: readonly ModelTable[];
    /** `columns` leaves measures out, for a filter. */
    readonly kinds: "all" | "columns";
    /** Measures that exist only in the query, offered ahead of the model's tables. */
    readonly queryMeasures?: readonly string[];
    /** When given, each field shows a tick and the picker stays open, so several can be chosen. */
    readonly isChecked?: (item: OutputItem) => boolean;
    readonly onPick: (item: OutputItem) => void;
    readonly label: string;
    readonly testId: string;
}

/** A searchable list of the model's fields by table, shown as a menu under the control that opened it. */
export function FieldPicker({ tables, kinds, queryMeasures = [], isChecked, onPick, label, testId }: FieldPickerProps) {
    const [search, setSearch] = useState("");
    const found = useMemo(() => searchTables(tables, search), [tables, search]);
    const needle = search.trim().toLowerCase();
    const ownMeasures = kinds === "all" ? queryMeasures.filter((name) => name.toLowerCase().includes(needle)) : [];

    const option = (item: OutputItem, icon: "calc" | "sigma" | "none") => {
        const checked = isChecked?.(item);
        return (
            <button
                key={fieldId(item)}
                type="button"
                role={isChecked ? "menuitemcheckbox" : "menuitem"}
                aria-checked={isChecked ? !!checked : undefined}
                className="mi"
                data-testid={`pick-${fieldId(item)}`}
                onClick={() => onPick(item)}
            >
                {isChecked && <span className={`cb${checked ? " on" : ""}`} />}
                <Icon name={icon} />
                <span className="ell">{item.name}</span>
            </button>
        );
    };

    const groups = found
        .map((table) => ({ table, fields: [...(kinds === "all" ? table.measures.map((m) => option({ kind: "measure", name: m.name }, "calc")) : []), ...table.columns.map((c) => option({ kind: "column", table: c.table, name: c.name }, isNumeric(c.dataType) ? "sigma" : "none"))] }))
        .filter((group) => group.fields.length > 0);

    return (
        <div className="menu open xp-pick" role="menu" aria-label={label} data-testid={testId}>
            <label className="find">
                <Icon name="search" />
                <input autoFocus type="search" placeholder="Search fields" aria-label="Search fields" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <div className="xp-pick-list">
                {ownMeasures.length > 0 && (
                    <div role="group" aria-label="Query measures">
                        <div className="mh">Query measures</div>
                        {ownMeasures.map((name) => option({ kind: "measure", name }, "calc"))}
                    </div>
                )}
                {groups.map(({ table, fields }) => (
                    <div key={table.name} role="group" aria-label={table.name}>
                        <div className="mh">{table.name}</div>
                        {fields}
                    </div>
                ))}
                {groups.length + ownMeasures.length === 0 && <div className="xp-hint">No fields match "{search}".</div>}
            </div>
        </div>
    );
}
