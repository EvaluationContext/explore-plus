import { useState } from "react";
import { Icon } from "@/layout/Icon";
import { isNumeric, type DataType } from "@/model/types";
import { formatValue, OPERATOR_LABELS, parseList, parseValue, sameValues, valueShape, withOperator } from "./builder-edits";
import { operatorsFor } from "./generate";
import type { BuilderFilter, FilterOperator, FilterValue } from "./types";
import { ValuePicker } from "./ValuePicker";

interface FilterRowProps {
    readonly filter: BuilderFilter;
    readonly dataType: DataType;
    readonly onChange: (filter: BuilderFilter) => void;
    readonly onRemove: () => void;
}

/** One filter: its column, an operator suited to the column's type, and value entry suited to the operator. */
export function FilterRow({ filter, dataType, onChange, onRemove }: FilterRowProps) {
    const label = `${filter.table}[${filter.column}]`;
    const offered = operatorsFor(dataType);
    // A filter read back from hand-edited DAX can carry an operator the type would not offer; it stays listed so it is not silently changed.
    const operators = offered.includes(filter.operator) ? offered : [filter.operator, ...offered];
    const shape = valueShape(filter.operator);

    return (
        <li className="row xp-filter" data-testid="filter-row" data-column={label}>
            <Icon name="filter" />
            <span className="ell" title={label}>{label}</span>
            <select
                className="inp xp-select"
                aria-label={`Operator for ${label}`}
                data-testid="filter-operator"
                value={filter.operator}
                onChange={(event) => onChange(withOperator(filter, event.target.value as FilterOperator))}
            >
                {operators.map((operator) => <option key={operator} value={operator}>{OPERATOR_LABELS[operator]}</option>)}
            </select>
            <span className="x">
                <button type="button" className="xp-ib" aria-label={`Remove filter on ${label}`} data-testid="filter-remove" onClick={onRemove}><Icon name="close" /></button>
            </span>
            {shape !== "none" && (
                // Keyed by shape so a change of operator starts the entry again from the values that were kept.
                <FilterValues key={shape} filter={filter} dataType={dataType} label={label} onValues={(values) => onChange({ ...filter, values })} />
            )}
        </li>
    );
}

type Shape = "one" | "two" | "list";

function toDrafts(values: readonly FilterValue[], shape: Shape): string[] {
    if (shape === "list") return [values.map(formatValue).join("\n")];
    return shape === "two" ? [formatValue(values[0]), formatValue(values[1])] : [formatValue(values[0])];
}

function fromDrafts(drafts: readonly string[], shape: Shape, dataType: DataType): { values: FilterValue[]; rejected: string[] } {
    if (shape === "list") return parseList(drafts[0], dataType);
    const parsed = drafts.map((draft) => parseValue(draft, dataType));
    const rejected = drafts.filter((draft, index) => draft.trim() !== "" && parsed[index] === null);
    // Values are kept from the first one on, so a half-entered range never stores its end as its start.
    const firstGap = parsed.findIndex((value) => value === null);
    return { values: (firstGap < 0 ? parsed : parsed.slice(0, firstGap)) as FilterValue[], rejected };
}

function describeType(dataType: DataType): string {
    if (isNumeric(dataType)) return "a number";
    return dataType === "dateTime" ? "a date written as YYYY-MM-DD" : "a value of this column";
}

function FilterValues({ filter, dataType, label, onValues }: { filter: BuilderFilter; dataType: DataType; label: string; onValues: (values: FilterValue[]) => void }) {
    const shape = valueShape(filter.operator) as Shape;
    // What is typed is kept as text beside the stored values, so "1." or a half-typed date is not rewritten under the cursor.
    const [drafts, setDrafts] = useState(() => toDrafts(filter.values, shape));
    const [seen, setSeen] = useState(filter.values);
    if (seen !== filter.values) {
        setSeen(filter.values);
        // Values that changed elsewhere, such as an edit to the DAX, replace the text. Our own edits already match it.
        if (!sameValues(fromDrafts(drafts, shape, dataType).values, filter.values)) setDrafts(toDrafts(filter.values, shape));
    }

    const { rejected } = fromDrafts(drafts, shape, dataType);
    const edit = (index: number, text: string) => {
        const next = drafts.map((draft, i) => (i === index ? text : draft));
        setDrafts(next);
        const { values } = fromDrafts(next, shape, dataType);
        if (!sameValues(values, filter.values)) onValues(values);
    };

    const input = (index: number, name: string) => {
        const common = { "aria-label": `${name} for ${label}`, "data-testid": `filter-value-${index}`, value: drafts[index], "aria-invalid": rejected.includes(drafts[index]) || undefined };
        if (dataType === "boolean") {
            return (
                <select key={index} className="inp xp-select" {...common} onChange={(event) => edit(index, event.target.value)}>
                    <option value="">Choose</option>
                    <option value="true">True</option>
                    <option value="false">False</option>
                </select>
            );
        }
        const kind = dataType === "dateTime" ? { type: "date" } : isNumeric(dataType) ? { type: "text", inputMode: "decimal" as const } : { type: "text" };
        return <input key={index} className="inp xp-value" {...kind} {...common} onChange={(event) => edit(index, event.target.value)} />;
    };

    return (
        <div className="xp-filter-values">
            {shape === "list" && (
                <>
                    <textarea
                        className="inp xp-value"
                        rows={Math.min(6, Math.max(2, drafts[0].split("\n").length))}
                        spellCheck={false}
                        placeholder={dataType === "dateTime" ? "One date per line, as YYYY-MM-DD" : "One value per line"}
                        aria-label={`Values for ${label}, one per line`}
                        aria-invalid={rejected.length > 0 || undefined}
                        data-testid="filter-values"
                        value={drafts[0]}
                        onChange={(event) => edit(0, event.target.value)}
                    />
                    {/* Ticked values come back through the filter, which rewrites the text above. */}
                    <ValuePicker table={filter.table} column={filter.column} dataType={dataType} label={label} values={filter.values} onValues={onValues} />
                </>
            )}
            {shape === "one" && input(0, "Value")}
            {shape === "two" && (
                <>
                    {input(0, "From")}
                    <span className="mut">and</span>
                    {input(1, "To")}
                </>
            )}
            {rejected.length > 0 && <span className="xp-filter-err" data-testid="filter-error">Not {describeType(dataType)}: {rejected.join(", ")}</span>}
        </div>
    );
}
