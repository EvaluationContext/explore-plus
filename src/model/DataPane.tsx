import { Tooltip } from "@fluentui/react-components";
import { useEffect, useMemo, useRef, useState } from "react";
import { selectActiveTab, selectMetadataState, useApp, type DiagramPick, type MetadataState } from "@/app/store";
import { searchTables } from "@/builder/builder-edits";
import { MetadataUnavailable } from "@/builder/MetadataUnavailable";
import { builderLock, DEFINITIONS_UNREADABLE, fieldId, READ_ONLY } from "@/builder/query-state";
import type { OutputItem } from "@/builder/types";
import { columnKey, usedFields } from "@/builder/used-fields";
import { Icon, type IconName } from "@/layout/Icon";
import { LoadingOutline, Skeleton } from "@/layout/Loading";
import { useFieldCommands, type ModelField } from "./field-commands";
import { writeFieldDrag } from "./field-drag";
import { asksForMenu, useFieldMenu } from "./useFieldMenu";
import { isNumeric, type ModelMetadata, type ModelTable } from "./types";
import { fieldInfoKey, tableInfoKey, useInfoCard } from "./useInfoCard";
import { visibleTables } from "./visible";
import "./data-pane.css";

const NO_FIELDS: { readonly columns: ReadonlySet<string>; readonly measures: ReadonlySet<string> } = { columns: new Set(), measures: new Set() };

/** The Data pane: the selected model's tables with their measures and columns, each tickable into the query. */
export function DataPane() {
    const modelId = useApp((s) => s.selectedModelId);
    const state = useApp(selectMetadataState);
    if (!state) return <div className="scroll tree"><div className="xp-placeholder">Choose a model to see its tables, columns and measures.</div></div>;
    // Keyed by model, so the search and the expanded tables of one model are not applied to another.
    return <ModelFields key={modelId} state={state} />;
}

function ModelFields({ state }: { state: MetadataState }) {
    const loadMetadata = useApp((s) => s.loadMetadata);
    const [search, setSearch] = useState("");
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
    const toggleTable = (name: string) =>
        setExpanded((current) => {
            const next = new Set(current);
            if (!next.delete(name)) next.add(name);
            return next;
        });
    // Resting on a table or a field, or reaching it with the keyboard, shows what the model says about it.
    const listed = state.status === "ready" ? visibleTables(state.metadata) : null;
    const info = useInfoCard(listed);

    // What the viewer clicks in the model diagram is marked here too. A field's table is opened for it, once per
    // click, so the viewer can close it again. What the model hides is not listed, and opens nothing.
    const picked = useApp((s) => s.diagramPick);
    const [shown, setShown] = useState<DiagramPick | null>(null);
    if (picked !== shown) {
        setShown(picked);
        if (picked?.field && listsField(listed, picked.table, picked.field)) setExpanded((current) => new Set(current).add(picked.table));
    }
    // The picked row is brought into view once, when it is first drawn: at the click, or later if a search was hiding it.
    const tree = useRef<HTMLDivElement>(null);
    const unseen = useRef(false);
    useEffect(() => {
        unseen.current = picked !== null;
    }, [picked]);
    useEffect(() => {
        if (!unseen.current) return;
        const row = tree.current?.querySelector(".sel");
        if (!row) return;
        row.scrollIntoView({ block: "nearest" });
        unseen.current = false;
    });

    return (
        <>
            <div className="xp-data-tools">
                <label className="find">
                    <Icon name="search" />
                    <input type="search" placeholder="Search" aria-label="Search tables and fields" data-testid="data-search" value={search} onChange={(event) => setSearch(event.target.value)} />
                </label>
                <button type="button" className="xp-data-refresh" aria-label="Refresh model metadata" title="Refresh model metadata" data-testid="data-refresh" disabled={state.status === "loading"} onClick={() => void loadMetadata(true)}>
                    <Icon name="refresh" />
                </button>
            </div>
            <div ref={tree} className="scroll tree" data-testid="data-tree" data-status={state.status} {...info.surface}>
                {state.status === "loading" && <FieldsLoading />}
                {state.status === "unavailable" && <MetadataUnavailable message={state.message} testId="data-unavailable" />}
                {state.status === "ready" && <FieldTree metadata={state.metadata} search={search} expanded={expanded} picked={picked} onToggleTable={toggleTable} />}
            </div>
            {info.card}
        </>
    );
}

/** Whether the pane lists the field, named as `fieldId` names it. */
function listsField(tables: readonly ModelTable[] | null, table: string, field: string): boolean {
    const owner = tables?.find((one) => one.name === table);
    if (!owner) return false;
    return owner.columns.some((column) => fieldId({ kind: "column", table, name: column.name }) === field) || owner.measures.some((measure) => fieldId({ kind: "measure", name: measure.name }) === field);
}

/** How wide each waiting row's name is, as a share of the pane: uneven, as a list of table names is. */
const LOADING_ROWS = [58, 44, 36, 52, 40, 48];

/** The Data pane while the model is being read: rows in the shape of the closed tables that will replace them. */
function FieldsLoading() {
    return (
        <LoadingOutline label="Loading the model's tables…" testId="data-loading">
            {LOADING_ROWS.map((width) => (
                <div key={width} className="xp-skel-row">
                    <Skeleton width={12} />
                    <Skeleton width={16} height={14} />
                    <Skeleton width={`${width}%`} />
                </div>
            ))}
        </LoadingOutline>
    );
}

function FieldTree({ metadata, search, expanded, picked, onToggleTable }: { metadata: ModelMetadata; search: string; expanded: ReadonlySet<string>; picked: DiagramPick | null; onToggleTable: (name: string) => void }) {
    const tab = useApp(selectActiveTab);
    const content = tab?.content;
    const editable = !!tab && !tab.readOnly && tab.content.attached;
    // While the builder owns the query a tick means "in the output", which is exactly what ticking toggles.
    // Otherwise the ticks cannot be changed and show everything the query refers to.
    const ticked = useMemo(() => {
        if (!content) return NO_FIELDS;
        if (!editable) return usedFields(content, metadata);
        const items = content.builder?.items ?? [];
        return {
            columns: new Set(items.flatMap((item) => (item.kind === "column" ? [columnKey(item.table, item.name)] : []))),
            measures: new Set(items.flatMap((item) => (item.kind === "measure" ? [item.name] : []))),
        };
    }, [content, editable, metadata]);
    // Hidden tables and fields are not offered here. The model view is where they can be seen.
    const tables = useMemo(() => searchTables(visibleTables(metadata), search), [metadata, search]);
    const searching = search.trim() !== "";

    // A detached query can still take a field: by dragging it into the editor.
    const lock = builderLock(tab);
    const tickLock = lock && tab && !tab.readOnly ? `${lock} Drag the field into the editor instead.` : lock;
    const defineLock = !tab ? lock : tab.readOnly ? READ_ONLY : metadata.definitionsReadable ? null : DEFINITIONS_UNREADABLE;
    const { add } = useFieldCommands();
    const { openAt, menu } = useFieldMenu();

    if (tables.length === 0) return <div className="xp-placeholder" data-testid="data-no-match">{searching ? `No tables or fields match "${search.trim()}".` : "This model has no visible tables."}</div>;

    return (
        <>
            {tables.map((table) => {
                // Matching tables are shown open while searching, whatever was expanded before.
                const open = searching || expanded.has(table.name);
                // The dot on a closed table follows the ticks inside it, whichever rule they are under.
                const hasTicked = table.measures.some((measure) => ticked.measures.has(measure.name)) || table.columns.some((column) => ticked.columns.has(columnKey(column.table, column.name)));
                // What was picked in the model diagram: this table when its header was clicked, or one of its fields.
                const pickedHere = picked?.table === table.name ? picked : null;
                const tablePicked = pickedHere?.field === null;
                return (
                    <div key={table.name} role="group" aria-label={table.name}>
                        <button type="button" className={`tr xp-table${tablePicked ? " sel" : ""}`} aria-expanded={open} aria-current={tablePicked || undefined} data-testid={`table-${table.name}`} data-info={tableInfoKey(table.name)} onClick={() => onToggleTable(table.name)}>
                            <Icon name={open ? "chevD" : "chevR"} size={12} />
                            <Icon name="table" />
                            <span className="ell">{table.name}</span>
                            {!open && hasTicked && <span className="xp-used-dot" data-testid="table-used" title={editable ? "Fields of this table are in the query's output" : "The query uses fields of this table"} />}
                        </button>
                        {open && table.measures.map((measure) => (
                            <FieldRow
                                key={`m:${measure.name}`}
                                item={{ kind: "measure", name: measure.name }}
                                table={measure.table}
                                icon="calc"
                                checked={ticked.measures.has(measure.name)}
                                picked={pickedHere?.field === fieldId({ kind: "measure", name: measure.name })}
                                tickLock={tickLock}
                                defineLock={defineLock}
                                onAdd={add}
                                onMenu={openAt}
                            />
                        ))}
                        {open && table.columns.map((column) => (
                            <FieldRow
                                key={`c:${column.name}`}
                                item={{ kind: "column", table: column.table, name: column.name }}
                                table={column.table}
                                icon={isNumeric(column.dataType) ? "sigma" : "none"}
                                checked={ticked.columns.has(columnKey(column.table, column.name))}
                                picked={pickedHere?.field === fieldId({ kind: "column", table: column.table, name: column.name })}
                                tickLock={tickLock}
                                onAdd={add}
                                onMenu={openAt}
                            />
                        ))}
                    </div>
                );
            })}
            {menu}
        </>
    );
}

interface FieldRowProps {
    readonly item: OutputItem;
    /** The table that owns the field. A measure item does not carry its own. */
    readonly table: string;
    readonly icon: IconName;
    readonly checked: boolean;
    /** Whether this is the field the viewer clicked in the model diagram. */
    readonly picked: boolean;
    /** Why the field cannot be ticked, or null when it can. */
    readonly tickLock: string | null;
    /** Measures only: why Define is off, or null when it can run. */
    readonly defineLock?: string | null;
    /** Adds the field wherever the query can take it, for a double-click. */
    readonly onAdd: (field: ModelField) => void;
    /** Opens the field's menu, from a right-click or a key, beside the element given. */
    readonly onMenu: (field: ModelField, event: React.MouseEvent | React.KeyboardEvent, element: HTMLElement) => void;
}

function FieldRow({ item, table, icon, checked, picked, tickLock, defineLock, onAdd, onMenu }: FieldRowProps) {
    const toggleField = useApp((s) => s.toggleField);
    const defineMeasure = useApp((s) => s.defineMeasure);
    const field: ModelField = { kind: item.kind, table, name: item.name };
    // The tick box is the part of the row that takes focus, so the menu returns there.
    const tickBox = useRef<HTMLButtonElement>(null);

    // `aria-disabled` rather than `disabled`, so the control can still be focused and hovered to read why it is off.
    // A control that is off says why in a tooltip of its own, so it opts out of the row's card (an empty `data-info`).
    const checkbox = (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            // The tick box is the part of the row a screen reader reaches, so it carries the row's mark.
            aria-current={picked || undefined}
            aria-disabled={!!tickLock}
            aria-label={`${item.name}, ${item.kind} in ${table}`}
            data-info={tickLock ? "" : undefined}
            className={`cb${checked ? " on" : ""}`}
            ref={tickBox}
            onClick={() => {
                if (!tickLock) toggleField(item);
            }}
            onKeyDown={(event) => {
                if (asksForMenu(event)) onMenu(field, event, event.currentTarget);
            }}
        />
    );
    const define = item.kind === "measure" && (
        <button
            type="button"
            className="act"
            aria-disabled={!!defineLock}
            aria-label={`Define ${item.name} in the query`}
            data-info={defineLock ? "" : undefined}
            data-testid="field-define"
            onClick={() => {
                if (!defineLock) defineMeasure(item.name, "define");
            }}
        >
            fx Define
        </button>
    );

    return (
        <div
            className={`tr c xp-field${picked ? " sel" : ""}`}
            data-testid={`field-${fieldId(item)}`}
            data-kind={item.kind}
            data-info={fieldInfoKey(item.kind, table, item.name)}
            draggable
            onDragStart={(event) => writeFieldDrag(event.dataTransfer, field)}
            onDoubleClick={(event) => {
                // A double-click on the tick box or on Define is two clicks on that control, not one on the row.
                if (!(event.target as Element).closest("button")) onAdd(field);
            }}
            onContextMenu={(event) => onMenu(field, event, tickBox.current ?? event.currentTarget)}
        >
            {tickLock ? <Tooltip content={tickLock} relationship="description" positioning="after">{checkbox}</Tooltip> : checkbox}
            {/* The row's card says what kind of field this is, so the icon needs no tooltip of its own. */}
            <Icon name={icon} />
            <span className="ell">{item.name}</span>
            {define && (defineLock ? <Tooltip content={defineLock} relationship="description" positioning="below-end">{define}</Tooltip> : define)}
        </div>
    );
}
