import { columnRef, isSignificant, measureRef, quoteTable, tokenize, unquote, type Token } from "@/builder/tokenizer";
import type { ModelMeasure, ModelMetadata, ModelTable } from "@/model/types";
import { visibleTables } from "@/model/visible";
import { DAX_FUNCTIONS, DAX_KEYWORDS } from "./dax-functions";

/**
 * What the viewer is typing, worked out from the text before the cursor.
 * `from` is the offset where the text being completed starts: a suggestion replaces everything from there to the cursor.
 */
export type CompletionContext =
    /** Inside a string or a comment: nothing to offer. */
    | { readonly kind: "none" }
    /** After `'Table'[` or `Table[`. `from` is the bracket. */
    | { readonly kind: "members"; readonly table: string; readonly from: number }
    /** After a `[` that has no table before it. `from` is the bracket. */
    | { readonly kind: "bracket"; readonly from: number }
    /** Inside an unclosed `'quoted table name`. `from` is the quote. */
    | { readonly kind: "tableName"; readonly from: number }
    /** Anywhere else. `from` is the start of the word being typed, or the cursor. */
    | { readonly kind: "general"; readonly from: number };

function isUnclosed(token: Token): boolean {
    return unquote(token) === null;
}

/** The table named just before the token at `index`, as in `'Table'[Name]` or `Table[Name]`. Null when there is none. */
function tableBefore(tokens: readonly Token[], index: number): string | null {
    for (let i = index - 1; i >= 0; i--) {
        const token = tokens[i];
        if (!isSignificant(token)) continue;
        return token.kind === "quotedName" ? unquote(token) : token.kind === "identifier" ? token.text : null;
    }
    return null;
}

export function completionContext(textBefore: string): CompletionContext {
    const tokens = tokenize(textBefore);
    const last = tokens.at(-1);
    const general: CompletionContext = { kind: "general", from: textBefore.length };
    if (!last) return general;

    // A line comment that reaches the cursor has not ended. The tokenizer reads "/*/" as a block comment ending in "*/", hence the length.
    const openBlockComment = last.kind === "blockComment" && !(last.text.length >= 4 && last.text.endsWith("*/"));
    if (last.kind === "lineComment" || openBlockComment || (last.kind === "string" && isUnclosed(last))) return { kind: "none" };

    // Names do not span lines, so an unclosed bracket or quote on an earlier line is a typo, not a name being typed.
    const spansLines = last.text.includes("\n");
    if (last.kind === "bracketed" && isUnclosed(last) && !spansLines) {
        const table = tableBefore(tokens, tokens.length - 1);
        return table === null ? { kind: "bracket", from: last.start } : { kind: "members", table, from: last.start };
    }
    if (last.kind === "quotedName" && isUnclosed(last) && !spansLines) return { kind: "tableName", from: last.start };
    if (last.kind === "identifier") return { kind: "general", from: last.start };
    return general;
}

export type SuggestionKind = "table" | "column" | "measure" | "function" | "keyword";

export interface Suggestion {
    readonly kind: SuggestionKind;
    readonly label: string;
    /** Shown dimmed beside the label: the table an object belongs to. */
    readonly description?: string;
    readonly detail: string;
    /** Markdown. */
    readonly documentation?: string;
    readonly insertText: string;
    /** The text matched against what has been typed since `from`. */
    readonly filterText: string;
    /** True when `insertText` uses snippet syntax to place the cursor. */
    readonly snippet?: boolean;
    readonly sortText: string;
}

export interface Suggestions {
    /** Offset where the replaced text starts. */
    readonly from: number;
    /** How many characters after the cursor a suggestion also replaces: the closing bracket or quote the editor typed for the viewer. */
    readonly consumeAfter: number;
    readonly items: readonly Suggestion[];
}

function sameName(a: string, b: string): boolean {
    return a.toLowerCase() === b.toLowerCase();
}

// Names, descriptions, format strings and expressions come from the model, and the editor renders
// hovers and suggestion details as Markdown. These keep model text as the plain text or code it is,
// so it cannot add a link, an image or formatting of its own.

function plainMarkdown(text: string): string {
    return text.replace(/[\\`*_{}[\]()#+\-.!|<>~&]/g, "\\$&");
}

function longestBacktickRun(text: string): number {
    return Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
}

/** An inline code span, delimited by more backticks than the text has in a row. */
function codeSpan(text: string): string {
    const oneLine = text.replace(/\s*[\r\n]+\s*/g, " ");
    const run = longestBacktickRun(oneLine);
    const delimiter = "`".repeat(run + 1);
    return run > 0 ? `${delimiter} ${oneLine} ${delimiter}` : `${delimiter}${oneLine}${delimiter}`;
}

/** A fenced DAX block, with a fence longer than any run of backticks in the expression. */
function codeBlock(expression: string): string {
    const fence = "`".repeat(Math.max(3, longestBacktickRun(expression) + 1));
    return `${fence}msdax\n${expression}\n${fence}`;
}

function measureDetails(measure: ModelMeasure): string[] {
    return [
        ...(measure.description ? [plainMarkdown(measure.description)] : []),
        ...(measure.formatString ? [`Format: ${codeSpan(measure.formatString)}`] : []),
        ...(measure.expression ? [codeBlock(measure.expression)] : []),
    ];
}

function measureDocumentation(measure: ModelMeasure): string | undefined {
    const parts = measureDetails(measure);
    return parts.length ? parts.join("\n\n") : undefined;
}

/** `[Name]` suggestions for a table's columns and measures. `qualified` puts the table in front of a column, as a bare `[` needs. */
function memberSuggestions(table: ModelTable, qualified: boolean): Suggestion[] {
    const measures = table.measures.map((measure): Suggestion => ({
        kind: "measure",
        label: measure.name,
        description: table.name,
        detail: `Measure in ${table.name}`,
        documentation: measureDocumentation(measure),
        insertText: measureRef(measure.name),
        filterText: measureRef(measure.name),
        sortText: `1${measure.name}`,
    }));
    const columns = table.columns.map((column): Suggestion => ({
        kind: "column",
        label: column.name,
        description: table.name,
        detail: `Column in ${table.name}, ${column.dataType}`,
        documentation: column.description ? plainMarkdown(column.description) : undefined,
        insertText: qualified ? columnRef(table.name, column.name) : measureRef(column.name),
        filterText: measureRef(column.name),
        sortText: `2${column.name}`,
    }));
    return [...measures, ...columns];
}

function tableSuggestions(tables: readonly ModelTable[], quotedFilter: boolean): Suggestion[] {
    return tables.map((table) => ({
        kind: "table",
        label: table.name,
        detail: "Table",
        documentation: table.description ? plainMarkdown(table.description) : undefined,
        insertText: quoteTable(table.name),
        filterText: quotedFilter ? quoteTable(table.name) : table.name,
        sortText: `2${table.name}`,
    }));
}

function generalSuggestions(tables: readonly ModelTable[]): Suggestion[] {
    const measures = tables.flatMap((table) => memberSuggestions(table, true).filter((item) => item.kind === "measure"));
    return [
        // Here the viewer types the name itself, not a bracket, so that is what is matched.
        ...measures.map((item) => ({ ...item, filterText: item.label })),
        ...tableSuggestions(tables, false),
        ...DAX_FUNCTIONS.map((fn): Suggestion => ({
            kind: "function",
            label: fn.name,
            detail: fn.signature,
            documentation: fn.description,
            // The cursor lands between the brackets, or after them for a function that takes no arguments.
            insertText: fn.signature.endsWith("( )") ? `${fn.name} ()` : `${fn.name} ( $0 )`,
            filterText: fn.name,
            snippet: true,
            sortText: `3${fn.name}`,
        })),
        ...DAX_KEYWORDS.map((keyword): Suggestion => ({
            kind: "keyword",
            label: keyword.name,
            detail: "Keyword",
            documentation: keyword.description,
            insertText: keyword.name,
            filterText: keyword.name,
            sortText: `4${keyword.name}`,
        })),
    ];
}

/**
 * The suggestions for a cursor position. `textBefore` and `textAfter` are the query on either side of the cursor.
 * Without metadata only functions and keywords are offered. Hidden tables and fields are never suggested.
 */
export function suggest(textBefore: string, textAfter: string, metadata: ModelMetadata | null): Suggestions {
    const context = completionContext(textBefore);
    const tables = metadata ? visibleTables(metadata) : [];
    const closedBy = (closer: string) => (textAfter.startsWith(closer) ? 1 : 0);

    switch (context.kind) {
        case "none":
            return { from: textBefore.length, consumeAfter: 0, items: [] };
        case "members": {
            const table = tables.find((candidate) => sameName(candidate.name, context.table));
            // A word that is not a table (RETURN, IN, a variable) is followed by an ordinary measure or column reference.
            const items = table ? memberSuggestions(table, false) : tables.flatMap((candidate) => memberSuggestions(candidate, true));
            return { from: context.from, consumeAfter: closedBy("]"), items };
        }
        case "bracket":
            return { from: context.from, consumeAfter: closedBy("]"), items: tables.flatMap((table) => memberSuggestions(table, true)) };
        case "tableName":
            return { from: context.from, consumeAfter: closedBy("'"), items: tableSuggestions(tables, true) };
        case "general":
            return { from: context.from, consumeAfter: 0, items: generalSuggestions(tables) };
    }
}

export interface MeasureHover {
    /** Offsets of the reference in the text. */
    readonly start: number;
    readonly end: number;
    readonly measure: ModelMeasure;
}

/** The model measure referred to at `offset`, if that is on a `[Measure]` reference outside strings and comments. */
export function measureAt(text: string, offset: number, metadata: ModelMetadata | null): MeasureHover | null {
    if (!metadata) return null;
    const tokens = tokenize(text);
    const index = tokens.findIndex((candidate) => candidate.start <= offset && offset < candidate.start + candidate.text.length);
    const token = tokens[index];
    const name = token?.kind === "bracketed" ? unquote(token) : null;
    if (name === null) return null;

    // `'Product'[Margin]` is that table's column when it has one, even if a measure elsewhere shares the name.
    const qualifier = tableBefore(tokens, index);
    const table = qualifier === null ? undefined : metadata.tables.find((candidate) => sameName(candidate.name, qualifier));
    if (table?.columns.some((column) => sameName(column.name, name))) return null;

    for (const candidate of metadata.tables) {
        const measure = candidate.measures.find((m) => sameName(m.name, name));
        if (measure) return { start: token.start, end: token.start + token.text.length, measure };
    }
    return null;
}

/** Markdown paragraphs describing a measure: its table, format string and, when readable, its expression. */
export function describeMeasure(measure: ModelMeasure): string[] {
    return [`**${plainMarkdown(measure.name)}**, measure in ${plainMarkdown(measure.table)}`, ...measureDetails(measure)];
}
