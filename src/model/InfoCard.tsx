import type { Ref } from "react";
import type { DataType, ModelColumn, ModelMeasure, ModelTable } from "./types";
import "./info-card.css";

/** A description or an expression can be pages long. The card shows the start of it. */
const DESCRIPTION_MAX_CHARS = 500;
const EXPRESSION_MAX_CHARS = 500;
const EXPRESSION_MAX_LINES = 10;

const TYPE_NAMES: Record<DataType, string | null> = {
    string: "Text",
    int64: "Whole number",
    double: "Decimal number",
    decimal: "Fixed decimal number",
    dateTime: "Date/time",
    boolean: "True/false",
    unknown: null,
};

/** The thing a card describes. `tableHidden` is true for a field of a hidden table, which is hidden with it. */
export type ModelObject =
    | { readonly kind: "table"; readonly table: ModelTable }
    | { readonly kind: "column"; readonly field: ModelColumn; readonly tableHidden?: boolean }
    | { readonly kind: "measure"; readonly field: ModelMeasure; readonly tableHidden?: boolean };

function cut(text: string, maxChars: number, maxLines = Infinity): string {
    const lines = text.trim().split("\n");
    const kept = lines.slice(0, maxLines).join("\n");
    if (kept.length > maxChars) return `${kept.slice(0, maxChars).trimEnd()}…`;
    return lines.length > maxLines ? `${kept}\n…` : kept;
}

const count = (items: readonly unknown[], noun: string) => `${items.length} ${noun}${items.length === 1 ? "" : "s"}`;

/** What the thing is: a table with what it holds, a column or a measure with its data type. Last, that the model hides it. */
function kindLine(object: ModelObject): string {
    if (object.kind === "table") {
        const { columns, measures, isHidden } = object.table;
        return ["Table", ...(columns.length ? [count(columns, "column")] : []), ...(measures.length ? [count(measures, "measure")] : []), ...(isHidden ? ["Hidden"] : [])].join(" · ");
    }
    const type = TYPE_NAMES[object.field.dataType];
    return [object.kind === "column" ? "Column" : "Measure", ...(type ? [type] : []), ...(object.field.isHidden || object.tableHidden ? ["Hidden"] : [])].join(" · ");
}

/**
 * The card that says what a table, column or measure is: its name and kind, then its description, format string
 * and (for a measure whose definition the model returns) the start of its expression, where it has them.
 * The Data pane and the model diagram show the same card; `useInfoCard` decides when and where.
 *
 * Everything a model says about itself is untrusted, so it is only ever rendered as text: no HTML, no Markdown, no links.
 */
export function InfoCard({ object, id, ref }: { object: ModelObject; id: string; ref?: Ref<HTMLDivElement> }) {
    const { name, description } = object.kind === "table" ? object.table : object.field;
    const formatString = object.kind === "table" ? undefined : object.field.formatString;
    const expression = object.kind === "measure" ? object.field.expression : undefined;
    return (
        <div ref={ref} id={id} role="tooltip" className="xp-info" data-testid="info-card" data-kind={object.kind}>
            <div className="xp-info-name">{name}</div>
            <div className="xp-info-kind">{kindLine(object)}</div>
            {description?.trim() && <p className="xp-info-text">{cut(description, DESCRIPTION_MAX_CHARS)}</p>}
            {formatString && <div className="xp-info-format">Format <code>{formatString}</code></div>}
            {expression?.trim() && <pre className="xp-info-dax">{cut(expression, EXPRESSION_MAX_CHARS, EXPRESSION_MAX_LINES)}</pre>}
        </div>
    );
}
