import type { ModelMetadata, ModelRelationship, ModelTable } from "@/model/types";

export interface Point {
    readonly x: number;
    readonly y: number;
}

export interface Size {
    readonly width: number;
    readonly height: number;
}

export interface Box extends Point, Size {}

/** Card geometry, taken from the diagram in design/mockup.html. */
export const CARD = {
    minWidth: 124,
    maxWidth: 220,
    header: 26,
    row: 17,
    footer: 16,
    /** Where a card's text starts, leaving a gutter for the icons. */
    textInset: 26,
} as const;

const MARGIN = 16;
const GAP_X = 12;
/** Between rows that relationship lines cross: room for the end markers and a few bend lanes. */
const ROW_GAP = 88;
/** Between rows of unrelated tables, which no line crosses. */
const UNRELATED_GAP = 24;
const DEFAULT_WRAP_WIDTH = 820;

// SVG text cannot be measured without a browser, so widths come from average glyph widths of the UI font.
const TITLE_CHAR = 6.8;
const FIELD_CHAR = 5.9;

/** Room at the right of a hidden table's title, or a hidden field's name, for the mark that says it is hidden. */
export const HIDDEN_MARK = 14;

export interface CardField {
    readonly kind: "column" | "measure";
    readonly name: string;
    /** True for a column that is one end of a relationship. */
    readonly inRelationship: boolean;
    /** True when the model hides the field, or the whole of its table. */
    readonly isHidden: boolean;
}

/** The columns that are one end of a relationship, by table. */
export type RelationshipColumns = ReadonlyMap<string, ReadonlySet<string>>;

const NO_COLUMNS: ReadonlySet<string> = new Set();

export function relationshipColumns(relationships: readonly ModelRelationship[]): RelationshipColumns {
    const columns = new Map<string, Set<string>>();
    const add = (table: string, column: string) => columns.set(table, (columns.get(table) ?? new Set()).add(column));
    for (const r of relationships) {
        add(r.fromTable, r.fromColumn);
        add(r.toTable, r.toColumn);
    }
    return columns;
}

/**
 * A card's rows: the columns that take part in a relationship, then the table's other columns, then its measures,
 * each group in the model's own order. A collapsed card keeps the first group only, so its lines still end beside
 * the columns they join.
 */
export function cardFields(table: ModelTable, inRelationship: ReadonlySet<string> = NO_COLUMNS, collapsed = false): CardField[] {
    const column = (related: boolean) =>
        table.columns.filter((c) => inRelationship.has(c.name) === related).map((c): CardField => ({ kind: "column", name: c.name, inRelationship: related, isHidden: table.isHidden || c.isHidden }));
    if (collapsed) return column(true);
    return [...column(true), ...column(false), ...table.measures.map((m): CardField => ({ kind: "measure", name: m.name, inRelationship: false, isHidden: table.isHidden || m.isHidden }))];
}

/**
 * A collapsed card is its header, the columns its relationships use, and its foot, which holds the control that
 * expands it again. It keeps its width, so collapsing a table does not shift the cards beside it.
 */
export function cardSize(table: ModelTable, inRelationship: ReadonlySet<string> = NO_COLUMNS, collapsed = false): Size {
    const fields = cardFields(table, inRelationship);
    const longest = fields.reduce((max, field) => Math.max(max, field.name.length * FIELD_CHAR + (field.isHidden ? HIDDEN_MARK : 0)), 0);
    const title = table.name.length * TITLE_CHAR + (table.isHidden ? HIDDEN_MARK : 0);
    const wanted = Math.max(CARD.textInset + title + 28, CARD.textInset + longest + 10);
    return {
        width: Math.round(Math.min(CARD.maxWidth, Math.max(CARD.minWidth, wanted))),
        height: CARD.header + (collapsed ? fields.filter((field) => field.inRelationship).length : fields.length) * CARD.row + CARD.footer,
    };
}

/**
 * How many characters of a title or a field name fit a card of this width. Longer text is cut with an ellipsis.
 * `hidden` leaves room for the mark that follows the name of a hidden table or field.
 */
export function fitChars(width: number, kind: "title" | "field", hidden = false): number {
    const room = width - CARD.textInset - (hidden ? HIDDEN_MARK : 0);
    return Math.max(3, Math.floor(kind === "title" ? (room - 26) / TITLE_CHAR : (room - 6) / FIELD_CHAR));
}

/** The relationships whose two tables are both in `tables`. A table related to itself has no line to draw. */
function relationshipsAmong(relationships: readonly ModelRelationship[], tables: ReadonlySet<string>): ModelRelationship[] {
    return relationships.filter((r) => r.fromTable !== r.toTable && tables.has(r.fromTable) && tables.has(r.toTable));
}

/**
 * The row each related table belongs on. Tables that are only ever the "one" side (dimensions) are on row 0;
 * a table on the "many" side sits one row below the lowest table it looks up, so a star schema gives
 * dimensions over facts and a snowflake gives one row per step. Unrelated tables are absent.
 */
function tableRows(tableNames: readonly string[], relationships: readonly ModelRelationship[]): Map<string, number> {
    const lookups = new Map<string, string[]>();
    const related = new Set<string>();
    for (const r of relationships) {
        related.add(r.fromTable).add(r.toTable);
        // One-to-one and many-to-many relationships give no reason to put either table above the other.
        if (r.fromCardinality === r.toCardinality) continue;
        const [many, one] = r.fromCardinality === "many" ? [r.fromTable, r.toTable] : [r.toTable, r.fromTable];
        lookups.set(many, [...(lookups.get(many) ?? []), one]);
    }

    const rows = new Map<string, number>();
    const visiting = new Set<string>();
    const rowOf = (table: string): number => {
        const known = rows.get(table);
        if (known !== undefined) return known;
        // A cycle cannot be layered; the relationship that closes it is ignored.
        if (visiting.has(table)) return -1;
        visiting.add(table);
        const row = (lookups.get(table) ?? []).reduce((max, one) => Math.max(max, rowOf(one) + 1), 0);
        visiting.delete(table);
        rows.set(table, row);
        return row;
    };
    for (const name of tableNames) if (related.has(name)) rowOf(name);
    return rows;
}

/** Splits one logical row into as many physical rows as `wrapWidth` needs. A row always takes at least one card. */
function wrap(names: readonly string[], sizes: ReadonlyMap<string, Size>, wrapWidth: number): string[][] {
    const rows: string[][] = [];
    let width = 0;
    for (const name of names) {
        const cardWidth = sizes.get(name)!.width;
        const current = rows[rows.length - 1];
        if (!current || width + GAP_X + cardWidth > wrapWidth) {
            rows.push([name]);
            width = cardWidth;
        } else {
            current.push(name);
            width += GAP_X + cardWidth;
        }
    }
    return rows;
}

export interface LayoutOptions {
    /** The widest a row of cards may be before it wraps. */
    readonly wrapWidth?: number;
    /** The collapsed tables. Their cards take a collapsed card's height, and the rows below close up. */
    readonly collapsed?: ReadonlySet<string>;
}

/**
 * Places every table's card: dimensions in a row along the top, the tables that look them up in rows below,
 * unrelated tables last. Rows are centred on each other and wrap when they get too wide. No two cards overlap,
 * and the same metadata always gives the same arrangement.
 */
export function layoutModel(metadata: ModelMetadata, options: LayoutOptions = {}): Map<string, Box> {
    const wrapWidth = options.wrapWidth ?? DEFAULT_WRAP_WIDTH;
    const names = metadata.tables.map((table) => table.name);
    const related = relationshipColumns(metadata.relationships);
    const sizes = new Map(metadata.tables.map((table) => [table.name, cardSize(table, related.get(table.name), options.collapsed?.has(table.name))]));
    const relationships = relationshipsAmong(metadata.relationships, new Set(names));
    const rowOf = tableRows(names, relationships);

    // Dimensions keep the order the relationships name them in, which is how the model's author listed them.
    const firstMention = new Map<string, number>();
    relationships.forEach((r, index) => {
        for (const table of [r.fromTable, r.toTable]) if (!firstMention.has(table)) firstMention.set(table, index);
    });
    const tableIndex = new Map(names.map((name, index) => [name, index]));
    const byMention = (a: string, b: string) => firstMention.get(a)! - firstMention.get(b)! || tableIndex.get(a)! - tableIndex.get(b)!;

    // Where a table sits along its row, as a fraction, so a lower row can line up under the tables it is related to.
    const along = new Map<string, number>();
    const logicalRows: string[][] = [];
    const depth = Math.max(-1, ...rowOf.values());
    for (let row = 0; row <= depth; row++) {
        const members = names.filter((name) => rowOf.get(name) === row);
        const pull = new Map(
            members.map((name) => {
                const neighbours = relationships.flatMap((r) => (r.fromTable === name ? [r.toTable] : r.toTable === name ? [r.fromTable] : [])).filter((other) => along.has(other));
                // With nothing above to line up under, a table belongs in the middle.
                return [name, neighbours.length ? neighbours.reduce((sum, other) => sum + along.get(other)!, 0) / neighbours.length : 0.5] as const;
            }),
        );
        members.sort((a, b) => pull.get(a)! - pull.get(b)! || byMention(a, b));
        members.forEach((name, index) => along.set(name, (index + 0.5) / members.length));
        logicalRows.push(members);
    }

    const physical: { names: string[]; gapAbove: number }[] = [];
    for (const members of logicalRows) for (const part of wrap(members, sizes, wrapWidth)) physical.push({ names: part, gapAbove: ROW_GAP });
    const unrelated = names.filter((name) => !rowOf.has(name));
    wrap(unrelated, sizes, wrapWidth).forEach((part, index) => physical.push({ names: part, gapAbove: index === 0 ? ROW_GAP / 2 : UNRELATED_GAP }));

    const rowWidth = (row: readonly string[]) => row.reduce((sum, name) => sum + sizes.get(name)!.width, 0) + GAP_X * (row.length - 1);
    const widest = Math.max(0, ...physical.map((row) => rowWidth(row.names)));

    const boxes = new Map<string, Box>();
    let y = MARGIN;
    physical.forEach((row, index) => {
        if (index > 0) y += row.gapAbove;
        let x = MARGIN + Math.round((widest - rowWidth(row.names)) / 2);
        let tallest = 0;
        for (const name of row.names) {
            const size = sizes.get(name)!;
            boxes.set(name, { x, y, ...size });
            x += size.width + GAP_X;
            tallest = Math.max(tallest, size.height);
        }
        y += tallest;
    });
    return boxes;
}

/** The automatic layout with the viewer's remembered positions applied. A table with none keeps its automatic place. */
export function placeCards(auto: ReadonlyMap<string, Box>, remembered: ReadonlyMap<string, Point>): Map<string, Box> {
    return new Map(
        [...auto].map(([table, box]): [string, Box] => {
            const position = remembered.get(table);
            // A card that has not been moved keeps the same box object, so it is not redrawn while another one is dragged.
            return [table, position ? { ...box, x: position.x, y: position.y } : box];
        }),
    );
}

/** The smallest box around all of `boxes`, or null when there are none. */
export function boundsOf(boxes: Iterable<Box>): Box | null {
    const all = [...boxes];
    if (all.length === 0) return null;
    const left = Math.min(...all.map((box) => box.x));
    const top = Math.min(...all.map((box) => box.y));
    const right = Math.max(...all.map((box) => box.x + box.width));
    const bottom = Math.max(...all.map((box) => box.y + box.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
}
