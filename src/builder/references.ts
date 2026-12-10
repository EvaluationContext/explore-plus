import { isSignificant, tokenize, unquote, type Token } from "./tokenizer";

/** Finds a measure's definition by name. Undefined when it is not known or its expression is not available. */
export type MeasureLookup = (measureName: string) => { table: string; expression: string } | undefined;

export interface MeasureRef {
    readonly name: string;
    readonly start: number;
    readonly end: number;
}

// Words that can come directly before an expression. Any other word before a bracketed name is its table.
export const NOT_A_TABLE = new Set(["RETURN", "NOT", "IN", "BY"]);

function isTable(token: Token | undefined): boolean {
    if (!token) return false;
    return token.kind === "quotedName" || (token.kind === "identifier" && !NOT_A_TABLE.has(token.text.toUpperCase()));
}

/**
 * Every reference to a measure in `measureNames`, in order, with where it is in the text.
 * A bracketed name after a table is a column, and names inside strings and comments are not references.
 */
export function findMeasureRefs(expression: string, measureNames: ReadonlySet<string>): MeasureRef[] {
    const refs: MeasureRef[] = [];
    let previous: Token | undefined;
    for (const token of tokenize(expression)) {
        if (!isSignificant(token)) continue;
        const name = token.kind === "bracketed" && !isTable(previous) ? unquote(token) : null;
        if (name !== null && measureNames.has(name)) refs.push({ name, start: token.start, end: token.start + token.text.length });
        previous = token;
    }
    return refs;
}

/** The measures an expression refers to directly, each once, in order of first appearance. */
export function extractMeasureRefs(expression: string, measureNames: ReadonlySet<string>): string[] {
    return [...new Set(findMeasureRefs(expression, measureNames).map((ref) => ref.name))];
}

/**
 * The measure followed by every measure it refers to, directly or through other measures,
 * each once, depth first.
 */
export function resolveDependencies(name: string, lookup: MeasureLookup, measureNames: ReadonlySet<string>): string[] {
    // Doubles as the visited set, which is what stops a cycle.
    const resolved = new Set<string>();
    const visit = (measureName: string): void => {
        if (resolved.has(measureName)) return;
        resolved.add(measureName);
        const definition = lookup(measureName);
        if (definition) extractMeasureRefs(definition.expression, measureNames).forEach(visit);
    };
    visit(name);
    return [...resolved];
}
