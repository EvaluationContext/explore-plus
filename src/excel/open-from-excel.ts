import { strFromU8, unzipSync } from "fflate";
import type { BuilderState } from "@/builder/types";
import type { RegisteredModel } from "@/model/types";
import { decodeBuilderComment } from "./builder-comment";

export type OpenedQuery =
    | { status: "ok"; model: RegisteredModel; dax: string; builder: BuilderState | null }
    /** The file points at a model that is not in `models`. `modelId` is as written in the file, and empty if it names none. */
    | { status: "unregisteredModel"; modelId: string }
    /** There is no DAX query connection in the file. */
    | { status: "noQuery" };

const NO_QUERY: OpenedQuery = { status: "noQuery" };
/** Some connections name a Power BI model by this prefix followed by its ID; the ones Power BI and this app write use the ID alone. */
const CATALOG_PREFIX = "sobe_wowvirtualserver-";
const CONNECTIONS_PATH = "xl/connections.xml";

/** The largest file Open from Excel reads. A workbook with a linked table and its rows is far smaller. */
export const MAX_OPEN_FILE_BYTES = 50 * 1024 * 1024;
/**
 * A connection file, and a workbook's list of connections, are a few kilobytes. A file can come from
 * anyone, so anything much larger is refused before it is unpacked or searched.
 */
const MAX_CONNECTION_BYTES = 1024 * 1024;

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function xmlUnescape(text: string): string {
    return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity: string) => {
        if (entity[0] !== "#") return ENTITIES[entity.toLowerCase()];
        const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

/** Excel writes characters that an attribute cannot hold, such as line breaks, as `_xHHHH_`. */
function decodeExcelEscapes(text: string): string {
    return text.replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function isDaxQuery(text: string): boolean {
    let rest = text.trimStart();
    for (;;) {
        const comment = /^(?:(?:\/\/|--)[^\r\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
        if (!comment) return /^(?:EVALUATE|DEFINE)\b/i.test(rest);
        rest = rest.slice(comment[0].length).trimStart();
    }
}

function findModel(connection: string, models: readonly RegisteredModel[]): RegisteredModel | string {
    const catalog = /(?:^|;)\s*Initial Catalog\s*=\s*"?([^;"]*)/i.exec(connection)?.[1].trim() ?? "";
    const modelId = catalog.toLowerCase().startsWith(CATALOG_PREFIX) ? catalog.slice(CATALOG_PREFIX.length) : catalog;
    return models.find((m) => m.modelId.toLowerCase() === modelId.toLowerCase()) ?? modelId;
}

/** Opens one connection, or returns null when its command text is not a DAX query. */
function openConnection(connection: string, command: string, models: readonly RegisteredModel[]): OpenedQuery | null {
    const { dax, builder } = decodeBuilderComment(command);
    if (!isDaxQuery(dax)) return null;
    const model = findModel(connection, models);
    if (typeof model === "string") return { status: "unregisteredModel", modelId: model };
    // Excel stores line breaks as CR LF; the editor and the DAX generator use LF.
    return { status: "ok", model, dax: dax.replace(/\r\n?/g, "\n"), builder };
}

function odcElement(text: string, name: string): string | null {
    const match = new RegExp(`<odc:${name}\\b[^>]*>([\\s\\S]*?)</odc:${name}\\s*>`, "i").exec(text);
    return match ? xmlUnescape(match[1]) : null;
}

/** Reads the query from the text of an `.odc` connection file. */
export function openFromOdc(text: string, models: readonly RegisteredModel[]): OpenedQuery {
    if (text.length > MAX_CONNECTION_BYTES) return NO_QUERY;
    const command = odcElement(text, "CommandText");
    // A Cube connection names an object to browse (the PivotTable export), not a query.
    if (command === null || odcElement(text, "CommandType")?.trim().toLowerCase() === "cube") return NO_QUERY;
    return openConnection(odcElement(text, "ConnectionString") ?? "", command, models) ?? NO_QUERY;
}

function attribute(tag: string, name: string): string | null {
    const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
    return match ? decodeExcelEscapes(xmlUnescape(match[1] ?? match[2])) : null;
}

/** Reads the first DAX query connection from the bytes of an `.xlsx` workbook. */
export function openFromXlsx(bytes: Uint8Array, models: readonly RegisteredModel[]): OpenedQuery {
    let xml: string;
    try {
        // The size is the one the archive declares, checked before any of the entry is unpacked.
        const entry = unzipSync(bytes, { filter: (file) => file.name === CONNECTIONS_PATH && file.originalSize <= MAX_CONNECTION_BYTES })[CONNECTIONS_PATH];
        if (!entry) return NO_QUERY;
        xml = strFromU8(entry);
    } catch {
        // Not a zip file, or a damaged one: there is no query to be read from it.
        return NO_QUERY;
    }

    // Quoted values are matched whole, so a `>` inside a query does not end the tag early.
    for (const [tag] of xml.matchAll(/<(?:\w+:)?dbPr\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
        const command = attribute(tag, "command");
        if (command === null) continue;
        const opened = openConnection(attribute(tag, "connection") ?? "", command, models);
        if (opened) return opened;
    }
    return NO_QUERY;
}

/** Opens a file the viewer chose. Only `.odc` and `.xlsx` files can carry a query. */
export function openFromFile(name: string, bytes: Uint8Array, models: readonly RegisteredModel[]): OpenedQuery {
    const lower = name.toLowerCase();
    if (bytes.length > MAX_OPEN_FILE_BYTES) return NO_QUERY;
    if (lower.endsWith(".odc")) return bytes.length > MAX_CONNECTION_BYTES ? NO_QUERY : openFromOdc(new TextDecoder().decode(bytes), models);
    if (lower.endsWith(".xlsx")) return openFromXlsx(bytes, models);
    return NO_QUERY;
}
