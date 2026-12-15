/**
 * The comment that carries the builder's state in a linked query, so the query can be opened
 * in the app again with its builder. It is the first line of the command text Excel sends to the model.
 *
 * It is a block comment because Excel puts a command that is edited from the table on one line, with
 * spaces where the line breaks were. A line comment then comments out the query that follows it, and
 * Excel reports that the database driver lacks necessary capabilities (seen in Excel on 2026-12-15).
 * A command edited in the connection's properties keeps its line breaks.
 */
import { readBuilderState } from "@/builder/read-state";
import type { BuilderState } from "@/builder/types";

const COMMENT_PREFIX = "/* explore+: ";
const COMMENT_SUFFIX = " */";
const NO_BUILDER = "none";

function toBase64(text: string): string {
    let binary = "";
    for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
    return btoa(binary);
}

function fromBase64(payload: string): string {
    const bytes = Uint8Array.from(atob(payload), (ch) => ch.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** The comment that carries the builder state in a linked query. `none` records a DAX-only query. */
export function encodeBuilderComment(state: BuilderState | null): string {
    return COMMENT_PREFIX + (state ? toBase64(JSON.stringify(state)) : NO_BUILDER) + COMMENT_SUFFIX;
}

/** The comment with the rest of its line: a line break as the app writes it, spaces once Excel has put the command on one line. */
const BLOCK_COMMENT = /^\s*\/\*\s*explore\+:([^*]*)\*\/[ \t]*(?:\r\n|\r|\n)?/;
/** The line comment that versions up to 0.2.0 wrote. */
const LINE_COMMENT = /^\s*\/\/[ \t]*explore\+:[ \t]*([^\r\n]*)(?:\r\n|\r|\n|$)/;
/** A line comment that Excel has put on one line with the query after it. */
const PAYLOAD_THEN_QUERY = /^(\S+)\s+((?:EVALUATE|DEFINE)\b[\s\S]*)$/i;

/**
 * Removes the builder comment from the start of a command text and reads the state it carries.
 * `builder` is null for `none` and for a payload that cannot be read; this never throws.
 */
export function decodeBuilderComment(dax: string): { dax: string; builder: BuilderState | null; hadComment: boolean } {
    const match = BLOCK_COMMENT.exec(dax) ?? LINE_COMMENT.exec(dax);
    if (!match) return { dax, builder: null, hadComment: false };

    let payload = match[1].trim();
    let rest = dax.slice(match[0].length);
    const flattened = match[0].trimStart().startsWith("//") ? PAYLOAD_THEN_QUERY.exec(payload) : null;
    if (flattened) {
        payload = flattened[1];
        rest = flattened[2] + rest;
    }

    let builder: BuilderState | null = null;
    if (payload !== NO_BUILDER) {
        try {
            // The file may come from anyone, so the state is checked entry by entry before the builder is given it.
            builder = readBuilderState(JSON.parse(fromBase64(payload)));
        } catch {
            // Someone edited the comment in Excel. The query still opens, as DAX only.
        }
    }
    return { dax: rest, builder, hadComment: true };
}
