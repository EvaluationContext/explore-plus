/**
 * The comment line that carries the builder's state in a linked query, so the query can be opened
 * in the app again with its builder. It is the first line of the command text Excel sends to the model.
 */
import { readBuilderState } from "@/builder/read-state";
import type { BuilderState } from "@/builder/types";

const COMMENT_PREFIX = "// explore+: ";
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

/** The comment line that carries the builder state in a linked query. `none` records a DAX-only query. */
export function encodeBuilderComment(state: BuilderState | null): string {
    return COMMENT_PREFIX + (state ? toBase64(JSON.stringify(state)) : NO_BUILDER);
}

const COMMENT_LINE = /^\s*\/\/[ \t]*explore\+:[ \t]*([^\r\n]*)(?:\r\n|\r|\n|$)/;

/**
 * Removes the builder comment from the start of a command text and reads the state it carries.
 * `builder` is null for `none` and for a payload that cannot be read; this never throws.
 */
export function decodeBuilderComment(dax: string): { dax: string; builder: BuilderState | null; hadComment: boolean } {
    const match = COMMENT_LINE.exec(dax);
    if (!match) return { dax, builder: null, hadComment: false };

    let builder: BuilderState | null = null;
    const payload = match[1].trim();
    if (payload !== NO_BUILDER) {
        try {
            // The file may come from anyone, so the state is checked entry by entry before the builder is given it.
            builder = readBuilderState(JSON.parse(fromBase64(payload)));
        } catch {
            // Someone edited the comment in Excel. The query still opens, as DAX only.
        }
    }
    return { dax: dax.slice(match[0].length), builder, hadComment: true };
}
