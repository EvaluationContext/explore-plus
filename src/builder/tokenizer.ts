/**
 * A small DAX tokenizer: enough to read the builder's own output and to find measure
 * references in any expression without being misled by strings and comments.
 */

export type TokenKind =
    | "whitespace"
    | "lineComment"
    | "blockComment"
    | "string"
    | "quotedName"
    | "bracketed"
    | "number"
    | "identifier"
    | "punctuation";

export interface Token {
    readonly kind: TokenKind;
    readonly text: string;
    readonly start: number;
}

// An unterminated string, name or block comment runs to the end of the text, as it does in DAX.
// The last pattern matches any character, so every position yields a token.
const PATTERNS: readonly (readonly [TokenKind, RegExp])[] = [
    ["whitespace", /\s+/y],
    ["lineComment", /(?:\/\/|--)[^\r\n]*/y],
    ["blockComment", /\/\*[\s\S]*?(?:\*\/|$)/y],
    ["string", /"(?:[^"]|"")*"?/y],
    ["quotedName", /'(?:[^']|'')*'?/y],
    ["bracketed", /\[(?:[^\]]|\]\])*\]?/y],
    ["number", /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y],
    // Dots are part of function names such as STDEV.P and INFO.VIEW.TABLES.
    ["identifier", /[\p{L}_][\p{L}\p{N}_.]*/uy],
    ["punctuation", /<>|<=|>=|&&|\|\||==|[\s\S]/uy],
];

export function tokenize(text: string): Token[] {
    const tokens: Token[] = [];
    let position = 0;
    while (position < text.length) {
        for (const [kind, pattern] of PATTERNS) {
            pattern.lastIndex = position;
            const match = pattern.exec(text);
            if (!match) continue;
            tokens.push({ kind, text: match[0], start: position });
            position += match[0].length;
            break;
        }
    }
    return tokens;
}

/** False for whitespace and comments. */
export function isSignificant(token: Token): boolean {
    return token.kind !== "whitespace" && token.kind !== "lineComment" && token.kind !== "blockComment";
}

/** Whether the token is the given keyword or function name. DAX keywords are not case-sensitive. */
export function isKeyword(token: Token | undefined, word: string): boolean {
    return token?.kind === "identifier" && token.text.toUpperCase() === word;
}

const DELIMITED: Partial<Record<TokenKind, { readonly pattern: RegExp; readonly escaped: string; readonly plain: string }>> = {
    string: { pattern: /^"((?:[^"]|"")*)"$/, escaped: '""', plain: '"' },
    quotedName: { pattern: /^'((?:[^']|'')*)'$/, escaped: "''", plain: "'" },
    bracketed: { pattern: /^\[((?:[^\]]|\]\])*)\]$/, escaped: "]]", plain: "]" },
};

/** The content of a string, quoted table name or bracketed name. Null for other tokens and unterminated ones. */
export function unquote(token: Token): string | null {
    const rule = DELIMITED[token.kind];
    const match = rule?.pattern.exec(token.text);
    return rule && match ? match[1].replaceAll(rule.escaped, rule.plain) : null;
}

/**
 * A canonical form that ignores whitespace and comments, so that reformatting a query does not
 * make it a different query. Strings and names keep their exact content.
 */
export function normalizeDax(text: string): string {
    return tokenize(text)
        .filter(isSignificant)
        .map((token) => token.text)
        .join(" ");
}

export function quoteTable(name: string): string {
    return `'${name.replaceAll("'", "''")}'`;
}

export function measureRef(name: string): string {
    return `[${name.replaceAll("]", "]]")}]`;
}

/** `'Table'[Column]`. The table is always quoted, which is valid for every table name. */
export function columnRef(table: string, name: string): string {
    return quoteTable(table) + measureRef(name);
}

export function stringLiteral(value: string): string {
    return `"${value.replaceAll('"', '""')}"`;
}

/**
 * CONTAINSSTRING reads `*` and `?` in the text it looks for as wildcards, and `~` as their escape.
 * This is the text written so that it is found as typed, as a string literal.
 */
export function containsLiteral(text: string): string {
    return stringLiteral(text.replace(/[~*?]/g, "~$&"));
}

/** The typed text behind a CONTAINSSTRING search text written by `containsLiteral`. */
export function containsText(search: string): string {
    return search.replace(/~([~*?])/g, "$1");
}
