import type { DataType, ModelMetadata } from "@/model/types";
import { measureKind } from "./builder-edits";
import { columnDataType, generateDax, ISO_DATE, unindentExpression } from "./generate";
import { containsText, isKeyword, isSignificant, normalizeDax, tokenize, unquote, type Token, type TokenKind } from "./tokenizer";
import type { BuilderFilter, BuilderState, FilterOperator, FilterValue, OutputItem, QueryMeasure, SortItem } from "./types";

/** Thrown inside the parser to give up on text that is not in the builder's form. */
class NotBuilderDax extends Error {}

function fail(): never {
    throw new NotBuilderDax();
}

interface ColumnName {
    readonly table: string;
    readonly name: string;
}

/** A literal as written, before it is known which column it is compared with. */
interface Literal {
    readonly value: FilterValue;
    readonly isDate: boolean;
}

const COMPARISONS: Readonly<Record<string, FilterOperator>> = { "=": "is", "<>": "isNot", ">": "gt", ">=": "gte", "<": "lt", "<=": "lte" };
const OTHER_DEFINITIONS = ["TABLE", "COLUMN", "FUNCTION", "MPARAMETER"];

/**
 * A measure's expression is read up to the next MEASURE or EVALUATE, so a VAR, TABLE, COLUMN or
 * FUNCTION definition that follows it in the DEFINE block would be taken as part of it. This spots
 * one: a VAR that never reaches its RETURN, or a definition keyword followed by a name being defined.
 */
function hasOtherDefinition(expression: readonly Token[]): boolean {
    let openVar = false;
    for (const [index, token] of expression.entries()) {
        if (isKeyword(token, "VAR")) openVar = true;
        else if (isKeyword(token, "RETURN")) openVar = false;
        else if (OTHER_DEFINITIONS.some((keyword) => isKeyword(token, keyword))) {
            const name = expression[index + 1];
            const after = expression[index + 2];
            const namesSomething = name?.kind === "identifier" || name?.kind === "quotedName";
            if (namesSomething && (after?.kind === "bracketed" || (after?.kind === "punctuation" && after.text === "="))) return true;
        }
    }
    return openVar;
}

class Parser {
    private readonly text: string;
    private readonly metadata: ModelMetadata;
    private readonly tokens: readonly Token[];
    private position = 0;

    constructor(text: string, metadata: ModelMetadata) {
        this.text = text;
        this.metadata = metadata;
        this.tokens = tokenize(text).filter(isSignificant);
    }

    query(): BuilderState {
        return this.read(false).state;
    }

    /** The query in the form `generateDax` writes with a row limit: the summary inside TOPN. */
    limitedQuery(): { state: BuilderState; rowLimit: number } {
        const { state, rowLimit } = this.read(true);
        return { state, rowLimit: rowLimit ?? fail() };
    }

    private read(limited: boolean): { state: BuilderState; rowLimit: number | null } {
        const measures = this.at("DEFINE") ? this.define() : [];
        // Query measures with nothing in the output are written as the DEFINE block alone, which has nothing to limit.
        if (measures.length > 0 && !this.peek()) return { state: { items: [], filters: [], measures, sort: [] }, rowLimit: null };
        this.keyword("EVALUATE");
        let rowLimit: number | null = null;
        if (limited) {
            this.keyword("TOPN");
            this.symbol("(");
            const count = this.next();
            if (count.kind !== "number" || !/^\d+$/.test(count.text)) fail();
            rowLimit = Number(count.text);
            if (!Number.isSafeInteger(rowLimit) || rowLimit < 1) fail();
            this.symbol(",");
        }
        this.keyword("SUMMARIZECOLUMNS");
        this.symbol("(");

        // The builder writes columns, then filters, then measures. Any other order is not its output.
        const columns: OutputItem[] = [];
        const filters: BuilderFilter[] = [];
        const measureItems: OutputItem[] = [];
        do {
            if (this.peek()?.kind === "string") measureItems.push(this.measureItem());
            else if (measureItems.length > 0) fail();
            else if ((this.at("TREATAS") || this.at("KEEPFILTERS")) && this.isSymbol("(", 1)) filters.push(this.filter());
            else if (filters.length > 0) fail();
            else columns.push({ kind: "column", ...this.column() });
        } while (this.acceptSymbol(","));
        this.symbol(")");
        if (limited) {
            // TOPN's own ordering repeats ORDER BY. It is not read here: the caller generates the query again and compares.
            while (!this.isSymbol(")")) this.next();
            this.symbol(")");
        }

        let sort: SortItem[] = [];
        if (this.acceptKeyword("ORDER")) {
            this.keyword("BY");
            sort = this.sort();
        }
        // Nothing may follow, and filters alone are not a query the builder generates.
        if (this.peek() || columns.length + measureItems.length === 0) fail();
        return { state: { items: [...columns, ...measureItems], filters, measures, sort }, rowLimit };
    }

    private define(): QueryMeasure[] {
        this.keyword("DEFINE");
        const measures: QueryMeasure[] = [];
        do measures.push(this.measure());
        while (this.at("MEASURE"));
        return measures;
    }

    private measure(): QueryMeasure {
        this.keyword("MEASURE");
        const table = this.tableName();
        const name = this.name("bracketed");
        const equals = this.next();
        if (equals.kind !== "punctuation" || equals.text !== "=") fail();

        const first = this.position;
        while (this.peek() && !this.at("MEASURE") && !this.at("EVALUATE")) this.next();
        if (hasOtherDefinition(this.tokens.slice(first, this.position))) fail();
        // The last definition of a DEFINE block with nothing after it runs to the end of the text.
        const end = this.peek()?.start ?? this.text.length;

        // Taken from the text rather than the tokens, so the expression keeps its comments and layout.
        const expression = unindentExpression(this.text.slice(equals.start + 1, end));
        return { table, name, expression, kind: measureKind(this.metadata, name, expression) };
    }

    private measureItem(): OutputItem {
        const title = this.name("string");
        this.symbol(",");
        const name = this.name("bracketed");
        // The builder cannot rename a column, so the title is always the measure's name.
        if (title !== name) fail();
        return { kind: "measure", name };
    }

    private filter(): BuilderFilter {
        if (this.acceptKeyword("TREATAS")) {
            this.symbol("(");
            const literals = this.literalList();
            this.symbol(",");
            const column = this.column();
            this.symbol(")");
            const dataType = this.dataType(column);
            return { table: column.table, column: column.name, operator: "in", values: literals.map((literal) => this.typed(literal, dataType)) };
        }
        this.keyword("KEEPFILTERS");
        this.symbol("(");
        this.keyword("FILTER");
        this.symbol("(");
        this.keyword("ALL");
        this.symbol("(");
        const column = this.column();
        this.symbol(")");
        this.symbol(",");
        const { operator, values } = this.predicate(column);
        this.symbol(")");
        this.symbol(")");
        return { table: column.table, column: column.name, operator, values };
    }

    private predicate(column: ColumnName): { operator: FilterOperator; values: FilterValue[] } {
        const dataType = this.dataType(column);
        if (this.acceptKeyword("NOT")) {
            if (this.at("ISBLANK")) {
                this.isBlank(column);
                return { operator: "isNotBlank", values: [] };
            }
            this.symbol("(");
            this.sameColumn(column);
            this.keyword("IN");
            const values = this.literalList().map((literal) => this.typed(literal, dataType));
            this.symbol(")");
            return { operator: "notIn", values };
        }
        if (this.at("ISBLANK")) {
            this.isBlank(column);
            return { operator: "isBlank", values: [] };
        }
        if (this.acceptKeyword("CONTAINSSTRING")) {
            this.symbol("(");
            this.sameColumn(column);
            this.symbol(",");
            const value = containsText(this.name("string"));
            this.symbol(")");
            return { operator: "contains", values: [value] };
        }
        if (this.acceptKeyword("LEFT")) {
            this.symbol("(");
            this.sameColumn(column);
            this.symbol(",");
            const length = this.next();
            this.symbol(")");
            this.symbol("=");
            const value = this.name("string");
            if (length.kind !== "number" || length.text !== String(value.length)) fail();
            return { operator: "startsWith", values: [value] };
        }

        this.sameColumn(column);
        const comparison = this.next();
        const operator = comparison.kind === "punctuation" ? COMPARISONS[comparison.text] : undefined;
        if (!operator) fail();
        const value = this.typed(this.literal(), dataType);
        if (operator === "gte" && this.acceptSymbol("&&")) {
            this.sameColumn(column);
            this.symbol("<=");
            return { operator: "between", values: [value, this.typed(this.literal(), dataType)] };
        }
        return { operator, values: [value] };
    }

    private isBlank(column: ColumnName): void {
        this.keyword("ISBLANK");
        this.symbol("(");
        this.sameColumn(column);
        this.symbol(")");
    }

    private sort(): SortItem[] {
        const sort: SortItem[] = [];
        do {
            const item: OutputItem = this.peek()?.kind === "bracketed" ? { kind: "measure", name: this.name("bracketed") } : { kind: "column", ...this.column() };
            const descending = this.acceptKeyword("DESC");
            if (!descending) this.acceptKeyword("ASC");
            sort.push({ item, direction: descending ? "desc" : "asc" });
        } while (this.acceptSymbol(","));
        return sort;
    }

    private literalList(): Literal[] {
        this.symbol("{");
        const literals: Literal[] = [];
        do literals.push(this.literal());
        while (this.acceptSymbol(","));
        this.symbol("}");
        return literals;
    }

    private literal(): Literal {
        const token = this.next();
        if (token.kind === "string") return { value: unquote(token) ?? fail(), isDate: false };
        if (token.kind === "number") return { value: Number(token.text), isDate: false };
        if (token.kind === "punctuation" && token.text === "-" && this.peek()?.kind === "number") return { value: -Number(this.next().text), isDate: false };
        if (isKeyword(token, "TRUE")) return { value: true, isDate: false };
        if (isKeyword(token, "FALSE")) return { value: false, isDate: false };
        if (isKeyword(token, "DATE")) {
            this.symbol("(");
            const year = this.datePart(4);
            this.symbol(",");
            const month = this.datePart(2);
            this.symbol(",");
            const day = this.datePart(2);
            this.symbol(")");
            return { value: `${year}-${month}-${day}`, isDate: true };
        }
        return fail();
    }

    private datePart(digits: number): string {
        const token = this.next();
        if (token.kind !== "number" || !/^\d+$/.test(token.text) || token.text.length > digits) fail();
        return token.text.padStart(digits, "0");
    }

    /**
     * The value a literal stands for when compared with a column of this type. The builder writes a date
     * as DATE ( ... ) on a date column and nowhere else, so any other pairing is not its output.
     */
    private typed(literal: Literal, dataType: DataType): FilterValue {
        const writtenAsDate = dataType === "dateTime" && typeof literal.value === "string" && ISO_DATE.test(literal.value);
        if (literal.isDate !== writtenAsDate) fail();
        return literal.value;
    }

    private dataType(column: ColumnName): DataType {
        return columnDataType(this.metadata, column.table, column.name);
    }

    private column(): ColumnName {
        return { table: this.tableName(), name: this.name("bracketed") };
    }

    private sameColumn(expected: ColumnName): void {
        const column = this.column();
        if (column.table !== expected.table || column.name !== expected.name) fail();
    }

    private tableName(): string {
        const token = this.next();
        if (token.kind === "identifier") return token.text;
        return token.kind === "quotedName" ? (unquote(token) ?? fail()) : fail();
    }

    /** The content of the next token, which must be a terminated string or name of this kind. */
    private name(kind: TokenKind): string {
        const token = this.next();
        return token.kind === kind ? (unquote(token) ?? fail()) : fail();
    }

    private peek(offset = 0): Token | undefined {
        return this.tokens[this.position + offset];
    }

    private next(): Token {
        const token = this.peek() ?? fail();
        this.position++;
        return token;
    }

    private at(word: string): boolean {
        return isKeyword(this.peek(), word);
    }

    private isSymbol(text: string, offset = 0): boolean {
        const token = this.peek(offset);
        return token?.kind === "punctuation" && token.text === text;
    }

    private keyword(word: string): void {
        if (!this.acceptKeyword(word)) fail();
    }

    private symbol(text: string): void {
        if (!this.acceptSymbol(text)) fail();
    }

    private acceptKeyword(word: string): boolean {
        if (!this.at(word)) return false;
        this.position++;
        return true;
    }

    private acceptSymbol(text: string): boolean {
        if (!this.isSymbol(text)) return false;
        this.position++;
        return true;
    }
}

/**
 * Reads DAX in the form `generateDax` writes back into builder state. Null for anything else.
 * Whitespace and comments may be anywhere. This is deliberately not a DAX parser: it knows one shape.
 */
export function parseBuilderDax(text: string, metadata: ModelMetadata): BuilderState | null {
    try {
        return new Parser(text, metadata).query();
    } catch (error) {
        if (error instanceof NotBuilderDax) return null;
        throw error;
    }
}

/**
 * Whether the text is a builder query. Generating from the parsed state must give the text back,
 * so anything the parser misreads counts as hand-written rather than being silently changed.
 */
export function isBuilderDax(text: string, metadata: ModelMetadata): boolean {
    const state = parseBuilderDax(text, metadata);
    return state !== null && normalizeDax(generateDax(state, metadata)) === normalizeDax(text);
}

/**
 * A builder query rewritten so that the model applies the row limit, for sending in place of the text.
 * Null for anything that is not a builder query: hand-written DAX is sent as it was written.
 */
export function limitBuilderDax(text: string, rowLimit: number, metadata: ModelMetadata): string | null {
    const state = parseBuilderDax(text, metadata);
    if (state === null || normalizeDax(generateDax(state, metadata)) !== normalizeDax(text)) return null;
    return generateDax(state, metadata, rowLimit);
}

/**
 * The other way round: the builder query and the row limit that `limitBuilderDax` made the text from.
 * Null for anything else, so a query someone wrote around TOPN by hand is left as they wrote it.
 */
export function readLimitedBuilderDax(text: string, metadata: ModelMetadata): { dax: string; rowLimit: number } | null {
    let read: { state: BuilderState; rowLimit: number };
    try {
        read = new Parser(text, metadata).limitedQuery();
    } catch (error) {
        if (error instanceof NotBuilderDax) return null;
        throw error;
    }
    if (normalizeDax(generateDax(read.state, metadata, read.rowLimit)) !== normalizeDax(text)) return null;
    return { dax: generateDax(read.state, metadata), rowLimit: read.rowLimit };
}
