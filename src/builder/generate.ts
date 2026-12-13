import { isNumeric, type DataType, type ModelMetadata } from "@/model/types";
import { columnRef, containsLiteral, measureRef, stringLiteral, tokenize } from "./tokenizer";
import { sameItem, type BuilderFilter, type BuilderState, type FilterOperator, type FilterValue, type OutputItem, type QueryMeasure } from "./types";

export const INDENT = "    ";
const EXPRESSION_INDENT = INDENT + INDENT;

export const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const TEXT_OPERATORS: readonly FilterOperator[] = ["in", "notIn", "is", "isNot", "contains", "startsWith", "isBlank", "isNotBlank"];
const RANGE_OPERATORS: readonly FilterOperator[] = ["in", "notIn", "is", "isNot", "gt", "gte", "lt", "lte", "between", "isBlank", "isNotBlank"];
const BOOLEAN_OPERATORS: readonly FilterOperator[] = ["is", "isNot", "isBlank", "isNotBlank"];
const UNTYPED_OPERATORS: readonly FilterOperator[] = ["in", "notIn", "is", "isNot", "isBlank", "isNotBlank"];

/** The filter operators offered for a column of this type, in menu order. */
export function operatorsFor(dataType: DataType): FilterOperator[] {
    if (dataType === "string") return [...TEXT_OPERATORS];
    if (dataType === "dateTime" || isNumeric(dataType)) return [...RANGE_OPERATORS];
    if (dataType === "boolean") return [...BOOLEAN_OPERATORS];
    return [...UNTYPED_OPERATORS];
}

/** `unknown` when the model has no such column, which leaves literals to follow the value's own type. */
export function columnDataType(metadata: ModelMetadata, table: string, column: string): DataType {
    const found = metadata.tables.find((t) => t.name === table)?.columns.find((c) => c.name === column);
    return found?.dataType ?? "unknown";
}

export function formatLiteral(value: FilterValue, dataType: DataType): string {
    if (typeof value === "number") return String(value);
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    const date = dataType === "dateTime" ? ISO_DATE.exec(value) : null;
    if (date) return `DATE ( ${Number(date[1])}, ${Number(date[2])}, ${Number(date[3])} )`;
    return stringLiteral(value);
}

const COMPARISONS: Partial<Record<FilterOperator, string>> = { is: "=", isNot: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

/**
 * The SUMMARIZECOLUMNS argument for one filter. Null while the filter has too few values to mean
 * anything (an empty list, a comparison with nothing to compare to), so a filter that is still
 * being filled in does not break the query.
 */
export function formatFilter(filter: BuilderFilter, metadata: ModelMetadata): string | null {
    const column = columnRef(filter.table, filter.column);
    const dataType = columnDataType(metadata, filter.table, filter.column);
    const values = filter.values.map((value) => formatLiteral(value, dataType));
    const needed = filter.operator === "between" ? 2 : filter.operator === "isBlank" || filter.operator === "isNotBlank" ? 0 : 1;
    if (values.length < needed) return null;

    if (filter.operator === "in") return `TREATAS ( { ${values.join(", ")} }, ${column} )`;
    return `KEEPFILTERS ( FILTER ( ALL ( ${column} ), ${predicate(filter, column, values)} ) )`;
}

function predicate(filter: BuilderFilter, column: string, values: readonly string[]): string {
    switch (filter.operator) {
        case "notIn":
            return `NOT ( ${column} IN { ${values.join(", ")} } )`;
        case "contains":
            return `CONTAINSSTRING ( ${column}, ${containsLiteral(String(filter.values[0]))} )`;
        case "startsWith": {
            const prefix = String(filter.values[0]);
            return `LEFT ( ${column}, ${prefix.length} ) = ${stringLiteral(prefix)}`;
        }
        case "isBlank":
            return `ISBLANK ( ${column} )`;
        case "isNotBlank":
            return `NOT ISBLANK ( ${column} )`;
        case "between":
            return `${column} >= ${values[0]} && ${column} <= ${values[1]}`;
        default:
            return `${column} ${COMPARISONS[filter.operator]} ${values[0]}`;
    }
}

/** Applies `change` to an expression outside its strings and names, where a line break is content, not layout. */
function outsideLiterals(expression: string, change: (text: string) => string): string {
    return tokenize(expression)
        .map((token) => (token.kind === "string" || token.kind === "quotedName" || token.kind === "bracketed" ? token.text : change(token.text)))
        .join("");
}

function indentExpression(expression: string): string {
    return outsideLiterals(expression.trim(), (text) => text.replace(/\r\n/g, "\n").replace(/\n(?!\n)/g, `\n${EXPRESSION_INDENT}`));
}

/** Undoes the indentation `formatMeasure` gives the lines of an expression. */
export function unindentExpression(expression: string): string {
    return outsideLiterals(expression.trim(), (text) => text.replace(/\r\n/g, "\n").replace(/\n {1,8}/g, "\n"));
}

/**
 * One MEASURE definition as it is written in a DEFINE block. The table is always quoted,
 * because an unquoted name that is a reserved word, such as Date, is not valid.
 */
export function formatMeasure(measure: QueryMeasure): string {
    const expression = indentExpression(measure.expression);
    return `${INDENT}MEASURE ${columnRef(measure.table, measure.name)} =${expression ? `\n${EXPRESSION_INDENT}${expression}` : ""}`;
}

function itemRef(item: OutputItem): string {
    return item.kind === "column" ? columnRef(item.table, item.name) : measureRef(item.name);
}

/**
 * The DAX query for the builder's state, or an empty string when nothing has been chosen. With query measures
 * and nothing in the output, the DEFINE block alone, so the definitions can be seen and edited before there is
 * anything to evaluate. That text cannot be run.
 *
 * With `rowLimit`, the same query with the limit applied by the model: the summary is wrapped in TOPN, ordered
 * as the query is sorted, so the model returns the rows the unlimited query would have started with. That form
 * is only ever sent, never shown, and `parseBuilderDax` does not read it. TOPN keeps every row that ties with
 * the last one, so it can return a few more rows than the limit.
 */
export function generateDax(state: BuilderState, metadata: ModelMetadata, rowLimit?: number): string {
    if (state.items.length === 0) return state.measures.length > 0 ? ["DEFINE", ...state.measures.map(formatMeasure)].join("\n") : "";

    const args: string[] = [];
    for (const item of state.items) if (item.kind === "column") args.push(itemRef(item));
    for (const filter of state.filters) {
        const arg = formatFilter(filter, metadata);
        if (arg) args.push(arg);
    }
    for (const item of state.items) if (item.kind === "measure") args.push(`${stringLiteral(item.name)}, ${itemRef(item)}`);

    // ORDER BY can only name a column of the result, so a sort left behind by a removed item is dropped.
    const sort = state.sort.filter((s) => state.items.some((item) => sameItem(item, s.item)));

    const lines: string[] = [];
    if (state.measures.length > 0) lines.push("DEFINE", ...state.measures.map(formatMeasure), "");
    const summary = ["SUMMARIZECOLUMNS (", args.map((arg) => INDENT + arg).join(",\n"), ")"];
    if (rowLimit === undefined) {
        lines.push("EVALUATE", ...summary);
    } else {
        // In TOPN's ordering a bracketed name is the summary's own column, as it is in ORDER BY, even where a
        // measure has the same name (checked against a model on 2026-12-10).
        const order = sort.map((s) => `${itemRef(s.item)}, ${s.direction === "desc" ? "DESC" : "ASC"}`);
        const inner = [String(rowLimit), summary.join("\n"), ...order].map((part) => part.replace(/^/gm, INDENT));
        lines.push("EVALUATE", "TOPN (", inner.join(",\n"), ")");
    }
    if (sort.length > 0) lines.push(`ORDER BY ${sort.map((s) => `${itemRef(s.item)} ${s.direction === "desc" ? "DESC" : "ASC"}`).join(", ")}`);
    return lines.join("\n");
}
