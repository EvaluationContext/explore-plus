import { memo } from "react";
import type { UsedFields } from "@/builder/used-fields";
import { columnKey } from "@/builder/used-fields";
import { useFieldCommands, type ModelField } from "@/model/field-commands";
import { writeFieldDrag } from "@/model/field-drag";
import { asksForMenu } from "@/model/useFieldMenu";
import { fieldInfoKey, tableInfoKey } from "@/model/useInfoCard";
import type { ModelRelationship, ModelTable } from "@/model/types";
import { CARD, cardFields, fitChars, HIDDEN_MARK, type Box, type Point } from "./layout";
import type { Direction, RelationshipRoute } from "./routing";

function clip(text: string, chars: number): string {
    return text.length > chars ? `${text.slice(0, chars - 1).trimEnd()}…` : text;
}

/** Up and Down move the focus along a card's fields, which share one tab stop. */
function focusNeighbour(event: React.KeyboardEvent<HTMLElement>) {
    const neighbour = event.key === "ArrowDown" ? event.currentTarget.nextElementSibling : event.key === "ArrowUp" ? event.currentTarget.previousElementSibling : null;
    if (!(neighbour instanceof HTMLElement)) return;
    event.preventDefault();
    neighbour.focus();
}

/** An eye with a line through it, as Power BI marks what a model hides. Twelve by ten. */
const HIDDEN_EYE = "M1 5c1.3-2.2 3-3.3 5-3.3s3.7 1.1 5 3.3c-1.3 2.2-3 3.3-5 3.3S2.3 7.2 1 5zM6 3.6a1.4 1.4 0 1 0 .01 0zM2.4 9.2l7.2-8.4";

interface TableCardProps {
    table: ModelTable;
    box: Box;
    used: UsedFields;
    /** The table's columns that are one end of a relationship. They are listed first, and are all a collapsed card lists. */
    inRelationship: ReadonlySet<string> | undefined;
    collapsed: boolean;
    /** The selected field, as its `data-field`, when it is one of this table's. */
    selected: string | null;
    /** Whether the table itself is what is selected, which a click on its header does. */
    tableSelected: boolean;
    menuOpen: boolean;
    onHeaderPointerDown: (event: React.PointerEvent<SVGGElement>, table: string) => void;
    onToggleCollapsed: (table: string) => void;
    onMenu: (table: string, button: HTMLElement) => void;
    /** A field was clicked, or chosen with the keyboard. */
    onPickField: (table: string, field: string) => void;
    /** A field was picked up to be dragged out. */
    onSelectField: (table: string, field: string) => void;
    /** Opens a field's menu, from a right-click or a key, beside the field. */
    onFieldMenu: (field: ModelField, event: React.MouseEvent | React.KeyboardEvent, element: HTMLElement) => void;
}

/**
 * One table, drawn as in the mockup: icon, name and "···" in the header, one row per field, a chevron at the foot.
 * The fields that take part in a relationship come first, marked with a key and ruled off from the rest, and they
 * stay when the card is collapsed. What the model hides is drawn greyed, with an eye that has a line through it.
 * Memoised, as the lines are, because panning and zooming redraw the diagram many times a second without changing either.
 *
 * The card is SVG, but its buttons and field rows are HTML inside `foreignObject`: a browser only starts a
 * drag-and-drop from an HTML element, and HTML buttons bring their keyboard behaviour with them.
 */
export const TableCard = memo(function TableCard({ table, box, used, inRelationship, collapsed, selected, tableSelected, menuOpen, onHeaderPointerDown, onToggleCollapsed, onMenu, onPickField, onSelectField, onFieldMenu }: TableCardProps) {
    const { width, height } = box;
    // A double-click adds a field wherever the query can take it, hidden or not, as a drag does.
    const { add } = useFieldCommands();
    const tableUsed = used.tables.has(table.name);
    const fields = cardFields(table, inRelationship, collapsed);
    // The relationship fields are the first rows. A rule under the last of them says where the rest begin.
    const ruledRow = fields.filter((field) => field.inRelationship).length - 1;
    return (
        <g
            role="group"
            aria-label={`Table ${table.name}${table.isHidden ? ", hidden in the model" : ""}${tableUsed ? ", used by the query" : ""}${collapsed ? ", collapsed" : ""}${tableSelected ? ", selected" : ""}`}
            transform={`translate(${box.x} ${box.y})`}
            data-testid="model-card"
            data-table={table.name}
            data-used={tableUsed}
            data-hidden={table.isHidden}
            data-collapsed={collapsed}
            data-selected={tableSelected}
            data-x={box.x}
            data-y={box.y}
        >
            <rect className={`card${table.isHidden ? " xp-hidden" : ""}`} width={width} height={height} rx={2} />
            {tableUsed && <rect className="used" width={width} height={3} />}
            <g data-info={tableInfoKey(table.name)}>
                {/* The header is the handle a card is moved by. */}
                <g className="xp-card-head" data-testid="model-card-header" onPointerDown={(event) => onHeaderPointerDown(event, table.name)}>
                    <rect className="xp-hit" width={width} height={CARD.header} />
                    <rect className="ico" x={8} y={7} width={12} height={12} rx={2.5} />
                    <path className="ico" d="M11 11.5h6M11 14.5h6" />
                    <text className="t" x={CARD.textInset} y={17}>{clip(table.name, fitChars(width, "title", table.isHidden))}</text>
                    {table.isHidden && <path className="xp-hidden-mark" transform={`translate(${width - 26 - HIDDEN_MARK} 8)`} d={HIDDEN_EYE} />}
                </g>
                <foreignObject x={width - 26} y={3} width={24} height={20}>
                    <button
                        type="button"
                        className="xp-card-ctl xp-card-dots"
                        aria-label={`Options for ${table.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        data-testid="model-card-menu-button"
                        // An open menu closes on a press anywhere outside it. Its own button closes it on the click instead, or the click would open it again.
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => onMenu(table.name, event.currentTarget)}
                    >
                        ···
                    </button>
                </foreignObject>
            </g>
            <path className="hl" d={`M0 ${CARD.header}h${width}`} />
            {fields.length > 0 && (
                <foreignObject y={CARD.header + 1} width={width} height={fields.length * CARD.row}>
                    <div role="listbox" aria-label={`Fields of ${table.name}`}>
                        {fields.map((field, index) => {
                            const id = field.kind === "column" ? columnKey(table.name, field.name) : `[${field.name}]`;
                            const fieldUsed = field.kind === "column" ? used.columns.has(id) : used.measures.has(field.name);
                            const isSelected = selected === id;
                            const modelField: ModelField = { kind: field.kind, table: table.name, name: field.name };
                            return (
                                <div
                                    key={`${field.kind}:${field.name}`}
                                    className={`xp-card-field${index === ruledRow && index < fields.length - 1 ? " xp-ruled" : ""}`}
                                    role="option"
                                    aria-selected={isSelected}
                                    aria-label={`${field.kind === "measure" ? "Measure" : "Column"} ${field.name}${field.inRelationship ? ", in a relationship" : ""}${field.isHidden ? ", hidden in the model" : ""}${fieldUsed ? ", used by the query" : ""}`}
                                    // One tab stop per card: the selected field, or the first.
                                    tabIndex={(selected === null ? index === 0 : isSelected) ? 0 : -1}
                                    draggable
                                    data-testid="model-field"
                                    data-field={id}
                                    data-kind={field.kind}
                                    data-used={fieldUsed}
                                    data-relationship={field.inRelationship}
                                    data-hidden={field.isHidden}
                                    data-info={fieldInfoKey(field.kind, table.name, field.name)}
                                    onClick={() => onPickField(table.name, id)}
                                    onDoubleClick={() => add(modelField)}
                                    onContextMenu={(event) => {
                                        // Selected on its card, as a field picked up to drag is. The Data pane is left as it is.
                                        onSelectField(table.name, id);
                                        onFieldMenu(modelField, event, event.currentTarget);
                                    }}
                                    onKeyDown={(event) => {
                                        if (asksForMenu(event)) onFieldMenu(modelField, event, event.currentTarget);
                                        else if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault();
                                            onPickField(table.name, id);
                                        } else focusNeighbour(event);
                                    }}
                                    onDragStart={(event) => {
                                        writeFieldDrag(event.dataTransfer, modelField);
                                        onSelectField(table.name, id);
                                    }}
                                >
                                    {fieldUsed && <span className="xp-used-bar" />}
                                    {/* A small calculator in the gutter tells a measure from a column. */}
                                    {field.kind === "measure" && (
                                        <svg viewBox="0 0 9 11" aria-hidden="true">
                                            <path className="ico xp-measure" d="M1 1h7v9h-7zM3 3.5h3M3 6.2h.01M6 6.2h.01M3 8h.01M6 8h.01" />
                                        </svg>
                                    )}
                                    {/* A key in the same gutter says why a column is listed ahead of the others. */}
                                    {field.inRelationship && (
                                        <svg viewBox="0 0 9 11" aria-hidden="true">
                                            <path className="ico xp-key" d="M3.1 1.2a2.1 2.1 0 1 0 .01 0zM4.5 4.9l3.3 4.3M6.3 7.3l-1.3 1M7.4 8.7l-1.2.9" />
                                        </svg>
                                    )}
                                    {clip(field.name, fitChars(width, "field", field.isHidden))}
                                    {field.isHidden && (
                                        <svg className="xp-hidden-mark" viewBox="0 0 12 10" aria-hidden="true">
                                            <path d={HIDDEN_EYE} />
                                        </svg>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </foreignObject>
            )}
            <foreignObject x={width - 26} y={height - CARD.footer} width={24} height={CARD.footer}>
                <button
                    type="button"
                    className="xp-card-ctl"
                    aria-label={`${collapsed ? "Expand" : "Collapse"} ${table.name}`}
                    aria-expanded={!collapsed}
                    data-testid="model-card-collapse"
                    onClick={() => onToggleCollapsed(table.name)}
                >
                    <svg viewBox="0 0 12 8" aria-hidden="true">
                        <path className="chev" d={collapsed ? "M2 2l4 4 4-4" : "M2 6l4-4 4 4"} />
                    </svg>
                </button>
            </foreignObject>
        </g>
    );
});

/** SVG rotation that turns a shape drawn pointing down to point the given way. */
const TURN: Record<Direction, number> = { down: 0, left: 90, up: 180, right: 270 };

function describe(r: ModelRelationship): string {
    const filter = r.crossFilter === "both" ? `${r.toTable} and ${r.fromTable} filter each other` : `${r.toTable} filters ${r.fromTable}`;
    return `${r.fromTable}[${r.fromColumn}] to ${r.toTable}[${r.toColumn}]: ${r.fromCardinality} to ${r.toCardinality}, ${filter}${r.isActive ? "" : ", inactive"}`;
}

function EndMarker({ at, end, relationship, inQuery }: { at: Point; end: "from" | "to"; relationship: ModelRelationship; inQuery: boolean }) {
    const cardinality = end === "from" ? relationship.fromCardinality : relationship.toCardinality;
    return (
        <g data-testid="model-marker" data-end={end} data-table={end === "from" ? relationship.fromTable : relationship.toTable} data-cardinality={cardinality}>
            <rect className={`mk${inQuery ? " inq" : ""}`} x={at.x - 6} y={at.y - 6} width={12} height={12} />
            <text className="mt" x={at.x} y={at.y + 3.5}>{cardinality === "one" ? "1" : "✱"}</text>
        </g>
    );
}

/**
 * One relationship: the line, a "1" or "✱" where it meets each card, and a boxed arrow pointing from the table
 * that filters towards the table it filters. A relationship that filters both ways has an arrowhead each way.
 */
export const RelationshipLine = memo(function RelationshipLine({ route, inQuery }: { route: RelationshipRoute; inQuery: boolean }) {
    const { relationship, midMarker: mid } = route;
    const both = relationship.crossFilter === "both";
    const state = `${inQuery ? " inq" : ""}${relationship.isActive ? "" : " inactive"}`;
    return (
        <g
            data-testid="model-relationship"
            data-from={relationship.fromTable}
            data-from-column={relationship.fromColumn}
            data-to={relationship.toTable}
            data-to-column={relationship.toColumn}
            data-active={relationship.isActive}
            data-used={inQuery}
        >
            <title>{describe(relationship)}</title>
            <path className={`rel${state}`} d={route.path} />
            <EndMarker at={route.fromMarker} end="from" relationship={relationship} inQuery={inQuery} />
            <EndMarker at={route.toMarker} end="to" relationship={relationship} inQuery={inQuery} />
            <g
                data-testid="model-direction"
                data-cross-filter={relationship.crossFilter}
                data-points={route.towardFrom}
                data-filtered={both ? `${relationship.fromTable},${relationship.toTable}` : relationship.fromTable}
                transform={`rotate(${TURN[route.towardFrom]} ${mid.x} ${mid.y})`}
            >
                <rect className={`mk${inQuery ? " inq" : ""}`} x={mid.x - 6} y={mid.y - 6} width={12} height={12} />
                <path className="arr" d={both ? `M${mid.x - 3} ${mid.y + 1}h6l-3 4zM${mid.x - 3} ${mid.y - 1}h6l-3 -4z` : `M${mid.x - 3} ${mid.y - 2}h6l-3 4.5z`} />
            </g>
        </g>
    );
});
