import { useState } from "react";
import { selectActiveTab, selectMetadataState, useApp } from "@/app/store";
import { Icon, type IconName } from "@/layout/Icon";
import { LoadingOutline, Skeleton } from "@/layout/Loading";
import { usePopup } from "@/layout/usePopup";
import type { ModelMetadata } from "@/model/types";
import { visibleTables } from "@/model/visible";
import { addFilter, addItem, canMove, itemLabel, moved, moveItem, removeItem, removeMeasure, setSortDirection, unsortedItems } from "./builder-edits";
import { findModelMeasure } from "./define";
import { useFieldDrop } from "./field-drop";
import { FieldPicker } from "./FieldPicker";
import { FilterRow } from "./FilterRow";
import { columnDataType } from "./generate";
import { MeasureDialog, type MeasureTarget } from "./MeasureDialog";
import { MetadataUnavailable } from "./MetadataUnavailable";
import { fieldId, queryState, READ_ONLY } from "./query-state";
import { RegenerateButton } from "./RegenerateButton";
import { EMPTY_BUILDER, sameItem, type BuilderState, type OutputItem, type SortItem } from "./types";
import "./builder.css";

/** Marks a drag as one of the builder's own rows, so a field dragged from the Data pane is not taken for a reorder. */
const ROW_DRAG_TYPE = "application/x-explore-builder-item";

/** The builder: the query's columns and measures, filters, query measures and sort. Every change regenerates the DAX. */
export function BuilderView() {
    const metadataState = useApp(selectMetadataState);
    const tab = useApp(selectActiveTab);
    const [editing, setEditing] = useState<MeasureTarget | null>(null);

    if (!metadataState || !tab) return <div className="builder xp-builder"><div className="xp-hint">Choose a model to build a query.</div></div>;
    if (metadataState.status === "loading") return <div className="builder xp-builder"><BuilderLoading /></div>;
    if (metadataState.status === "unavailable") return <div className="builder xp-builder"><MetadataUnavailable message={metadataState.message} testId="builder-unavailable" /></div>;

    const { metadata } = metadataState;
    const state = queryState(tab);
    const builder = tab.content.builder ?? EMPTY_BUILDER;
    const locked = tab.readOnly || !tab.content.attached;

    return (
        <div className="builder xp-builder" data-testid="builder" data-state={state}>
            {locked && (
                <div className="xp-builder-lock" role="status" data-testid="builder-lock">
                    <Icon name={state === "outOfDate" ? "warn" : "info"} />
                    <span>
                        {state === "readOnly" && READ_ONLY}
                        {state === "outOfDate" && "The builder is out of date: the DAX was edited by hand. This is its last state, and it cannot be changed until you regenerate."}
                        {(state === "daxOnly" || state === "empty") && "This query is DAX only, so the builder has nothing to show. To build a query here, clear the DAX or open a new query."}
                    </span>
                    {state === "outOfDate" && <RegenerateButton testId="builder-regenerate" />}
                </div>
            )}
            {/* A disabled fieldset turns off every control inside it, so the last state stays readable but cannot be changed. */}
            <fieldset className="xp-wells" disabled={locked}>
                <ItemsWell builder={builder} metadata={metadata} locked={locked} onEdit={(name) => setEditing({ mode: "edit", name })} />
                <FiltersWell builder={builder} metadata={metadata} locked={locked} />
                <MeasuresWell builder={builder} metadata={metadata} onNew={() => setEditing({ mode: "new" })} onEdit={(name) => setEditing({ mode: "edit", name })} />
                <SortWell builder={builder} />
            </fieldset>
            {editing && <MeasureDialog target={editing} onClose={() => setEditing(null)} />}
        </div>
    );
}

/** The width of each waiting well's heading, and how many rows wait under it. */
const LOADING_WELLS = [{ heading: 132, rows: 2 }, { heading: 44, rows: 1 }, { heading: 96, rows: 1 }];

/** The builder while the model is being read: wells in outline, since nothing can be picked until the fields are known. */
function BuilderLoading() {
    return (
        <LoadingOutline label="Loading the model…" testId="builder-loading">
            {LOADING_WELLS.map((well) => (
                <div key={well.heading} className="well">
                    <div className="well-h"><Skeleton width={well.heading} height={12} /></div>
                    {Array.from({ length: well.rows }, (_, row) => <Skeleton key={row} width="100%" height={26} />)}
                </div>
            ))}
        </LoadingOutline>
    );
}

function IconButton({ icon, label, testId, disabled, onClick }: { icon: IconName; label: string; testId: string; disabled?: boolean; onClick: () => void }) {
    return <button type="button" className="xp-ib" aria-label={label} title={label} data-testid={testId} disabled={disabled} onClick={onClick}><Icon name={icon} /></button>;
}

/** A well's heading with its Add control, and the menu that control opens underneath it. */
function WellHeader({ title, action, actionLabel, testId, disabled, children }: { title: string; action: string; actionLabel: string; testId: string; disabled?: boolean; children: (close: () => void) => React.ReactNode }) {
    const { open, toggle, close, ref } = usePopup();
    return (
        <div className="xp-anchor" ref={ref}>
            <div className="well-h">
                {title}
                <button type="button" className="add" aria-label={actionLabel} aria-haspopup="menu" aria-expanded={open} data-testid={testId} disabled={disabled} onClick={toggle}>
                    <Icon name="plus" size={12} />{action}
                </button>
            </div>
            {open && children(close)}
        </div>
    );
}

function ItemsWell({ builder, metadata, locked, onEdit }: { builder: BuilderState; metadata: ModelMetadata; locked: boolean; onEdit: (measure: string) => void }) {
    const updateBuilder = useApp((s) => s.updateBuilder);
    const toggleField = useApp((s) => s.toggleField);
    const [dragFrom, setDragFrom] = useState<number | null>(null);
    const [dragOver, setDragOver] = useState<number | null>(null);
    const { items } = builder;
    const move = (from: number, to: number) => updateBuilder((current) => ({ ...current, items: moveItem(current.items, from, to) }));
    const endDrag = () => {
        setDragFrom(null);
        setDragOver(null);
    };
    // A dropped field is added and never taken out, so dropping one the query already has changes nothing.
    const drop = useFieldDrop(
        !locked,
        (field) => field.kind !== "table",
        (field) => {
            if (field.kind !== "table") updateBuilder((current) => addItem(current, field.kind === "column" ? { kind: "column", table: field.table, name: field.name } : { kind: "measure", name: field.name }));
        },
    );

    return (
        <div className={`well${drop.over ? " xp-drop" : ""}`} data-testid="well-items" {...drop.handlers}>
            <WellHeader title="Columns and measures" action="Add" actionLabel="Add columns and measures" testId="items-add">
                {() => (
                    <FieldPicker
                        tables={visibleTables(metadata)}
                        kinds="all"
                        queryMeasures={builder.measures.filter((m) => m.kind === "new").map((m) => m.name)}
                        isChecked={(item) => items.some((existing) => sameItem(existing, item))}
                        onPick={toggleField}
                        label="Add columns and measures"
                        testId="items-picker"
                    />
                )}
            </WellHeader>
            {items.length === 0 && <div className="xp-hint" data-testid="builder-empty">Tick fields in the Data pane, or use Add, to start a query.</div>}
            <ol className="xp-rows" aria-label="Columns and measures">
                {items.map((item, index) => {
                    const label = itemLabel(item);
                    const definition = item.kind === "measure" ? builder.measures.find((m) => m.name === item.name) : undefined;
                    return (
                        <li
                            key={fieldId(item)}
                            className={`row xp-item${dragOver === index ? " over" : ""}${dragFrom === index ? " dragging" : ""}`}
                            data-testid={`item-${fieldId(item)}`}
                            data-kind={item.kind}
                            draggable={!locked}
                            onDragStart={(event) => {
                                event.dataTransfer.setData(ROW_DRAG_TYPE, String(index));
                                event.dataTransfer.effectAllowed = "move";
                                setDragFrom(index);
                            }}
                            onDragOver={(event) => {
                                // Only a row of the same kind is a place to drop: columns stay ahead of measures.
                                if (dragFrom === null || !canMove(items, dragFrom, index)) return;
                                event.preventDefault();
                                event.dataTransfer.dropEffect = "move";
                                if (dragOver !== index) setDragOver(index);
                            }}
                            onDragLeave={() => setDragOver((over) => (over === index ? null : over))}
                            onDrop={(event) => {
                                event.preventDefault();
                                if (dragFrom !== null) move(dragFrom, index);
                                endDrag();
                            }}
                            onDragEnd={endDrag}
                        >
                            <Icon name="grip" className="g" />
                            {item.kind === "measure" && <Icon name="calc" title="Measure" />}
                            <span className="ell" title={label}>{label}</span>
                            <span className="x">
                                {definition?.kind === "override" && <span className="pill warn" data-testid="override-badge">Query override</span>}
                                {definition?.kind === "new" && <span className="pill" data-testid="query-measure-badge">Query measure</span>}
                                {/* Only a measure the query defines has something to edit here. A model measure is brought in with Define first. */}
                                {definition && <IconButton icon="pencil" label={`Edit ${item.name} for this query`} testId="item-edit" onClick={() => onEdit(item.name)} />}
                                <IconButton icon="arrU" label={`Move ${label} up`} testId="item-up" disabled={!canMove(items, index, index - 1)} onClick={() => move(index, index - 1)} />
                                <IconButton icon="arrD" label={`Move ${label} down`} testId="item-down" disabled={!canMove(items, index, index + 1)} onClick={() => move(index, index + 1)} />
                                <IconButton icon="close" label={`Remove ${label}`} testId="item-remove" onClick={() => updateBuilder((current) => removeItem(current, item))} />
                            </span>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

function FiltersWell({ builder, metadata, locked }: { builder: BuilderState; metadata: ModelMetadata; locked: boolean }) {
    const updateBuilder = useApp((s) => s.updateBuilder);
    // Only a column can be filtered on, so a measure or a table is refused.
    const drop = useFieldDrop(
        !locked,
        (field) => field.kind === "column",
        (field) => {
            if (field.kind === "column") updateBuilder((current) => addFilter(current, metadata, field.table, field.name));
        },
    );
    return (
        <div className={`well${drop.over ? " xp-drop" : ""}`} data-testid="well-filters" {...drop.handlers}>
            <WellHeader title="Filters" action="Add" actionLabel="Add a filter" testId="filters-add">
                {(close) => (
                    <FieldPicker
                        tables={visibleTables(metadata)}
                        kinds="columns"
                        onPick={(item) => {
                            if (item.kind !== "column") return;
                            updateBuilder((current) => addFilter(current, metadata, item.table, item.name));
                            close();
                        }}
                        label="Add a filter on a column"
                        testId="filters-picker"
                    />
                )}
            </WellHeader>
            <ul className="xp-rows" aria-label="Filters">
                {builder.filters.map((filter, index) => (
                    <FilterRow
                        key={`${index}:${filter.table}[${filter.column}]`}
                        filter={filter}
                        dataType={columnDataType(metadata, filter.table, filter.column)}
                        onChange={(next) => updateBuilder((current) => ({ ...current, filters: current.filters.map((existing, i) => (i === index ? next : existing)) }))}
                        onRemove={() => updateBuilder((current) => ({ ...current, filters: current.filters.filter((_, i) => i !== index) }))}
                    />
                ))}
            </ul>
        </div>
    );
}

function MeasuresWell({ builder, metadata, onNew, onEdit }: { builder: BuilderState; metadata: ModelMetadata; onNew: () => void; onEdit: (measure: string) => void }) {
    const updateBuilder = useApp((s) => s.updateBuilder);
    return (
        <div className="well" data-testid="well-measures">
            <div className="well-h">
                Query measures
                <button type="button" className="add" aria-label="New measure for this query" data-testid="measures-new" onClick={onNew}><Icon name="plus" size={12} />New</button>
            </div>
            <ul className="xp-rows" aria-label="Query measures">
                {builder.measures.map((measure) => (
                    <li key={measure.name} className="row" data-testid="query-measure" data-name={measure.name} data-kind={measure.kind}>
                        <span className="fx">fx</span>
                        <span className="ell" title={`${measure.table}[${measure.name}]`}>{measure.name}</span>
                        <span className="x">
                            <IconButton icon="pencil" label={`Edit ${measure.name}`} testId="query-measure-edit" onClick={() => onEdit(measure.name)} />
                            <IconButton
                                icon="close"
                                label={findModelMeasure(metadata, measure.name) ? `Remove the definition of ${measure.name}` : `Remove ${measure.name} from the query`}
                                testId="query-measure-remove"
                                onClick={() => updateBuilder((current) => removeMeasure(current, measure.name, metadata))}
                            />
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function SortWell({ builder }: { builder: BuilderState }) {
    const updateBuilder = useApp((s) => s.updateBuilder);
    const setSort = (change: (sort: readonly SortItem[]) => readonly SortItem[]) => updateBuilder((current) => ({ ...current, sort: change(current.sort) }));
    const available = unsortedItems(builder);
    const { sort } = builder;

    return (
        <div className="well" data-testid="well-sort">
            <WellHeader title="Sort" action="Add" actionLabel="Add a sort" testId="sort-add" disabled={available.length === 0}>
                {(close) => (
                    <div className="menu open xp-pick" role="menu" aria-label="Sort by" data-testid="sort-picker">
                        <div className="mh">Sort by</div>
                        {available.map((item: OutputItem) => (
                            <button
                                key={fieldId(item)}
                                type="button"
                                role="menuitem"
                                className="mi"
                                data-testid={`sort-option-${fieldId(item)}`}
                                onClick={() => {
                                    setSort((current) => [...current, { item, direction: "asc" }]);
                                    close();
                                }}
                            >
                                <Icon name={item.kind === "measure" ? "calc" : "none"} />
                                <span className="ell">{itemLabel(item)}</span>
                            </button>
                        ))}
                    </div>
                )}
            </WellHeader>
            <ol className="xp-rows" aria-label="Sort order">
                {sort.map((entry, index) => {
                    const label = itemLabel(entry.item);
                    return (
                        <li key={fieldId(entry.item)} className="row" data-testid="sort-row" data-item={fieldId(entry.item)}>
                            <Icon name="sort" />
                            <span className="ell" title={label}>{label}</span>
                            <span className="x">
                                <select
                                    className="inp xp-select"
                                    aria-label={`Direction for ${label}`}
                                    data-testid="sort-direction"
                                    value={entry.direction}
                                    onChange={(event) => setSort((current) => setSortDirection(current, index, event.target.value === "desc" ? "desc" : "asc"))}
                                >
                                    <option value="asc">Ascending</option>
                                    <option value="desc">Descending</option>
                                </select>
                                <IconButton icon="arrU" label={`Sort by ${label} earlier`} testId="sort-up" disabled={index === 0} onClick={() => setSort((current) => moved(current, index, index - 1))} />
                                <IconButton icon="arrD" label={`Sort by ${label} later`} testId="sort-down" disabled={index === sort.length - 1} onClick={() => setSort((current) => moved(current, index, index + 1))} />
                                <IconButton icon="close" label={`Remove the sort on ${label}`} testId="sort-remove" onClick={() => setSort((current) => current.filter((_, i) => i !== index))} />
                            </span>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
