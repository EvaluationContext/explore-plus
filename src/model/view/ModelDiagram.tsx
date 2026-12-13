import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServices } from "@/app/services";
import { selectActiveTab, useApp, type DiagramPick } from "@/app/store";
import { usedFields, type UsedFields } from "@/builder/used-fields";
import { Icon } from "@/layout/Icon";
import { usePopup } from "@/layout/usePopup";
import { useFieldMenu } from "@/model/useFieldMenu";
import { useInfoCard } from "@/model/useInfoCard";
import type { ModelMetadata } from "@/model/types";
import { RelationshipLine, TableCard } from "./DiagramParts";
import { boundsOf, layoutModel, placeCards, relationshipColumns, type Box, type Point, type Size } from "./layout";
import { diagramSettingKey, readCollapsed, readPositions, toSetting } from "./positions";
import { routeRelationships } from "./routing";
import { fitTransform, zoomAt, type ViewTransform } from "./viewport";

const NOTHING_USED: UsedFields = { tables: new Set(), columns: new Set(), measures: new Set() };
const NO_POSITIONS: ReadonlyMap<string, Point> = new Map();
const NONE_COLLAPSED: ReadonlySet<string> = new Set();
const ZOOM_BUTTON_STEP = 1.25;
/** A press that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD = 3;
/** The size of a card's menu, so it can be kept inside the window. The height is three items and the menu's padding. */
const MENU = { width: 190, height: 96 };

/** What the pointer is doing between press and release. */
type Gesture =
    | { readonly kind: "pan"; readonly pointer: Point; readonly view: ViewTransform; moved: boolean }
    | { readonly kind: "card"; readonly table: string; readonly pointer: Point; readonly origin: Point; readonly view: ViewTransform; moved: Point | null };

/** A card's open "···" menu: whose it is, the button that opened it, and where it is drawn in the window. */
interface CardMenu {
    readonly table: string;
    readonly button: HTMLElement;
    readonly left: number;
    readonly top: number;
}

/**
 * The diagram of one model: cards, relationship lines, and the controls over them.
 * Mounted per model (keyed by the caller), so the view and the arrangement of one model are never applied to another.
 */
export function ModelDiagram({ modelId, metadata }: { modelId: string; metadata: ModelMetadata }) {
    const { store: settings } = useServices();
    const content = useApp(selectActiveTab)?.content;
    const used = useMemo(() => (content ? usedFields(content, metadata) : NOTHING_USED), [content, metadata]);

    // Where the viewer has put cards, and which they have collapsed. `remembered` is null until the stored
    // arrangement has been read, so cards never jump into place.
    const settingKey = diagramSettingKey(modelId);
    const [remembered, setRemembered] = useState<ReadonlyMap<string, Point> | null>(null);
    // A model starts with every table collapsed: a card is then its relationship fields, and the diagram reads as
    // the shape of the model. `chosen` is null until the viewer expands or collapses something themselves.
    const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
    const everyTable = useMemo((): ReadonlySet<string> => new Set(metadata.tables.map((table) => table.name)), [metadata]);
    const collapsed = chosen ?? everyTable;
    useEffect(() => {
        let current = true;
        settings.getSetting<unknown>(settingKey).then(
            (stored) => {
                if (!current) return;
                setChosen(readCollapsed(stored));
                setRemembered(readPositions(stored));
            },
            // An arrangement that cannot be read is no reason not to draw the model.
            () => current && setRemembered(NO_POSITIONS),
        );
        return () => {
            current = false;
        };
    }, [settings, settingKey]);
    const store = useCallback(
        (positions: ReadonlyMap<string, Point>, collapsedTables: ReadonlySet<string>) => {
            // Remembering the arrangement is a convenience; failing to store it must not get in the viewer's way.
            settings.setSetting(settingKey, toSetting(positions, collapsedTables)).catch(() => undefined);
        },
        [settings, settingKey],
    );
    const remember = (positions: ReadonlyMap<string, Point>) => {
        setRemembered(positions);
        store(positions, collapsed);
    };
    /** Back to how a model is first shown. Nothing is left stored, so the model is as one the viewer never arranged. */
    const forget = () => {
        setRemembered(NO_POSITIONS);
        setChosen(null);
        settings.setSetting(settingKey, null).catch(() => undefined);
    };
    const allCollapsed = metadata.tables.every((table) => collapsed.has(table.name));
    const asFirstShown = !remembered?.size && allCollapsed;

    const [onlyUsed, setOnlyUsed] = useState(false);
    const related = useMemo(() => relationshipColumns(metadata.relationships), [metadata]);
    const auto = useMemo(() => layoutModel(metadata, { collapsed }), [metadata, collapsed]);
    const tables = useMemo(() => (onlyUsed ? metadata.tables.filter((table) => used.tables.has(table.name)) : metadata.tables), [metadata, onlyUsed, used]);
    const boxes = useMemo(() => {
        const placed = placeCards(auto, remembered ?? NO_POSITIONS);
        return new Map(tables.map((table): [string, Box] => [table.name, placed.get(table.name)!]));
    }, [auto, remembered, tables]);
    const routes = useMemo(() => routeRelationships(metadata.relationships, boxes), [metadata, boxes]);

    // The diagram is kept fitted to the pane until the viewer pans, zooms, moves a card or collapses or expands one. Fit hands it back.
    const [size, setSize] = useState<Size | null>(null);
    const [ownView, setOwnView] = useState<ViewTransform | null>(null);
    const view = ownView ?? fitTransform(boundsOf(boxes.values()), size);

    // The "···" menu of one card. It is drawn over the diagram, not in it, so it stays the same size at any zoom.
    const { open: menuOpen, toggle: toggleMenuOpen, close: closeMenu, ref: menuRef } = usePopup();
    const [menu, setMenu] = useState<CardMenu | null>(null);
    const menuTable = menuOpen && menu ? menu.table : null;
    // The selected table or field. One that was clicked is also handed to the Data pane, which marks it there.
    const [selected, setSelected] = useState<DiagramPick | null>(null);
    const pickInDiagram = useApp((s) => s.pickInDiagram);
    const pick = useCallback(
        (picked: DiagramPick | null) => {
            setSelected(picked);
            pickInDiagram(picked);
        },
        [pickInDiagram],
    );
    // The pick goes when the diagram does: with the model view closed there would be nothing left to let go of it with.
    useEffect(() => () => pickInDiagram(null), [pickInDiagram]);
    const info = useInfoCard(metadata.tables);
    const fieldMenu = useFieldMenu();

    const svgRef = useRef<SVGSVGElement>(null);
    // What the listeners below need of the latest render. They are attached once, or kept stable so cards are not redrawn on every pan.
    const latest = useRef({ view, boxes, remembered, collapsed, menuTable });
    useEffect(() => {
        latest.current = { view, boxes, remembered, collapsed, menuTable };
    });
    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return;
        const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
        observer.observe(svg);

        // React listens for wheel passively, and the browser's own Ctrl+wheel zoom can only be stopped by a listener that is not.
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            // The menu is placed by its card, which is about to move.
            closeMenu();
            const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
            const [dx, dy] = [event.deltaX * lines, event.deltaY * lines];
            const rect = svg.getBoundingClientRect();
            const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
            setOwnView((own) => {
                const from = own ?? latest.current.view;
                return event.ctrlKey || event.metaKey ? zoomAt(from, Math.exp(-dy * 0.002), anchor) : { ...from, x: from.x - dx, y: from.y - dy };
            });
        };
        svg.addEventListener("wheel", onWheel, { passive: false });
        return () => {
            observer.disconnect();
            svg.removeEventListener("wheel", onWheel);
        };
    }, [closeMenu]);

    const zoomBy = (factor: number) => setOwnView(zoomAt(view, factor, { x: (size?.width ?? 0) / 2, y: (size?.height ?? 0) / 2 }));

    const gesture = useRef<Gesture | null>(null);
    /** The press a gesture was last started for. A press on a header reaches `startGesture` twice: from the header, then from the diagram. */
    const claimed = useRef<Event | null>(null);
    const [panning, setPanning] = useState(false);
    /** A press starts a gesture: on a card's header it moves the card, anywhere else it pans. */
    const startGesture = useCallback((event: React.PointerEvent<SVGElement>, table?: string) => {
        if (event.button !== 0 || claimed.current === event.nativeEvent) return;
        // A card's buttons and field rows are its HTML parts and have their own use for a press: a field is dragged out of the diagram by it.
        if ((event.target as Element).closest("foreignObject")) return;
        claimed.current = event.nativeEvent;
        event.currentTarget.setPointerCapture(event.pointerId);
        const pointer = { x: event.clientX, y: event.clientY };
        const { view, boxes } = latest.current;
        const box = table === undefined ? undefined : boxes.get(table);
        gesture.current = table !== undefined && box ? { kind: "card", table, pointer, origin: { x: box.x, y: box.y }, view, moved: null } : { kind: "pan", pointer, view, moved: false };
    }, []);
    const onPointerMove = (event: React.PointerEvent) => {
        const current = gesture.current;
        if (!current) return;
        const [dx, dy] = [event.clientX - current.pointer.x, event.clientY - current.pointer.y];
        if (!current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        if (current.kind === "pan") {
            current.moved = true;
            setPanning(true);
            setOwnView({ ...current.view, x: current.view.x + dx, y: current.view.y + dy });
        } else {
            current.moved = { x: Math.round(current.origin.x + dx / current.view.scale), y: Math.round(current.origin.y + dy / current.view.scale) };
            // Moving a card changes what "fitted" means; hold the view still so the card does not slide under the pointer.
            setOwnView((own) => own ?? current.view);
            setRemembered(new Map(remembered).set(current.table, current.moved));
        }
    };
    const endGesture = (event: React.PointerEvent) => {
        const current = gesture.current;
        gesture.current = null;
        setPanning(false);
        if (current?.kind === "card" && current.moved) remember(new Map(remembered).set(current.table, current.moved));
        // A click on a header, as opposed to a move of its card or a press that was cancelled, picks the table.
        else if (current?.kind === "card" && event.type === "pointerup") pick({ table: current.table, field: null });
        // A click on the background, as opposed to a pan, lets go of what is selected.
        if (current?.kind === "pan" && !current.moved) pick(null);
    };

    const collapseTables = useCallback(
        (change: (collapsed: ReadonlySet<string>) => ReadonlySet<string>, all = false) => {
            const { view, remembered, collapsed } = latest.current;
            const next = change(collapsed);
            setChosen(next);
            // One table, as when a card is moved: hold the view still, so the card stays where the viewer is looking.
            // Every table at once resizes the whole diagram, so one that is fitted stays fitted, or cards would be left off the pane.
            if (!all) setOwnView((own) => own ?? view);
            store(remembered ?? NO_POSITIONS, next);
        },
        [store],
    );    const toggleCollapsed = useCallback(
        (table: string) =>
            collapseTables((collapsed) => {
                const next = new Set(collapsed);
                if (!next.delete(table)) next.add(table);
                return next;
            }),
        [collapseTables],
    );
    const pickField = useCallback((table: string, field: string) => pick({ table, field }), [pick]);
    // A field that is dragged out is selected here, but it was not clicked: the Data pane is left as it is.
    const selectField = useCallback((table: string, field: string) => setSelected({ table, field }), []);
    const toggleMenu = useCallback(
        (table: string, button: HTMLElement) => {
            const { menuTable } = latest.current;
            if (menuTable === table) return closeMenu();
            // Under the button, or over it when there is no room below, and never off the window.
            const rect = button.getBoundingClientRect();
            const below = rect.bottom + 2;
            setMenu({
                table,
                button,
                left: Math.max(0, Math.min(rect.left, window.innerWidth - MENU.width - 8)),
                top: below + MENU.height <= window.innerHeight ? below : Math.max(0, rect.top - 2 - MENU.height),
            });
            if (menuTable === null) toggleMenuOpen();
        },
        [closeMenu, toggleMenuOpen],
    );
    // Opened from the keyboard, the menu is a long way from its button in the tab order; start in it.
    useEffect(() => {
        if (menuTable !== null) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    }, [menuTable, menuRef]);
    const menuItem = (testId: string, icon: "chevU" | "chevD" | "chevUU" | "chevDD", label: string, change: (collapsed: ReadonlySet<string>) => ReadonlySet<string>, all = false, disabled = false) => (
        <button
            type="button"
            role="menuitem"
            className={`mi${disabled ? " off" : ""}`}
            data-testid={testId}
            disabled={disabled}
            onClick={() => {
                collapseTables(change, all);
                closeMenu();
                menu?.button.focus();
            }}
        >
            <Icon name={icon} />{label}
        </button>
    );

    // A relationship is part of the query when both of its tables are.
    const lines = routes
        .map((route, index) => ({ route, index, inQuery: used.tables.has(route.relationship.fromTable) && used.tables.has(route.relationship.toTable) }))
        .sort((a, b) => Number(a.inQuery) - Number(b.inQuery));
    const hint = remembered === null ? null : metadata.tables.length === 0 ? "This model has no tables." : tables.length === 0 ? "The query does not use any tables yet." : null;

    return (
        <>
            <div className="xp-model-tools" role="toolbar" aria-label="Model view">
                <button type="button" aria-pressed={onlyUsed} title="Show only the tables the query uses" data-testid="model-tables-in-query" onClick={() => setOnlyUsed(!onlyUsed)}>Tables in query</button>
                <button type="button" title="Fit the diagram to the pane" data-testid="model-fit" onClick={() => setOwnView(null)}>Fit</button>
                <button
                    type="button"
                    title="Put every card back where the automatic layout places it, and collapse every table"
                    data-testid="model-reset-layout"
                    disabled={remembered === null || asFirstShown}
                    onClick={() => {
                        forget();
                        setOwnView(null);
                    }}
                >
                    Reset layout
                </button>
                {/* One button for both, named for what a press does. It is the last of its group, so its changing label moves no other button,
                    and it waits for the stored arrangement as the cards do: a press before then would store over it. */}
                <button
                    type="button"
                    aria-label={allCollapsed ? "Expand all tables" : "Collapse all tables"}
                    title={allCollapsed ? "List every table's fields" : "Collapse every table to the fields its relationships use"}
                    data-testid="model-collapse-all"
                    disabled={remembered === null || metadata.tables.length === 0}
                    onClick={() => collapseTables(() => (allCollapsed ? NONE_COLLAPSED : everyTable), true)}
                >
                    {allCollapsed ? "Expand all" : "Collapse all"}
                </button>
                <span className="sp" />
                {/* Zooms the diagram only. The editor's text size is separate, and is changed from the editor's own keys. */}
                <span className="xp-model-zoom" role="group" aria-label="Diagram zoom">
                    <button type="button" aria-label="Zoom the diagram out" title="Zoom out (Ctrl + wheel)" data-testid="model-zoom-out" onClick={() => zoomBy(1 / ZOOM_BUTTON_STEP)}>−</button>
                    <output data-testid="model-zoom-level">{Math.round(view.scale * 100)}%</output>
                    <button type="button" aria-label="Zoom the diagram in" title="Zoom in (Ctrl + wheel)" data-testid="model-zoom-in" onClick={() => zoomBy(ZOOM_BUTTON_STEP)}>+</button>
                </span>
            </div>
            <div className="xp-model-canvas" {...info.surface}>
                <svg
                    ref={svgRef}
                    className={panning ? "panning" : undefined}
                    role="group"
                    aria-label={`Model diagram: ${tables.length} tables, ${routes.length} relationships`}
                    data-testid="model-diagram"
                    data-fitted={ownView === null}
                    onPointerDown={startGesture}
                    onPointerMove={onPointerMove}
                    onPointerUp={endGesture}
                    onPointerCancel={endGesture}
                >
                    {remembered !== null && size !== null && (
                        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
                            {/* Lines go under the cards, and the query's lines over the others, so a teal line is never hidden by a grey one. */}
                            {lines.map(({ route, index, inQuery }) => <RelationshipLine key={index} route={route} inQuery={inQuery} />)}
                            {tables.map((table) => (
                                <TableCard
                                    key={table.name}
                                    table={table}
                                    box={boxes.get(table.name)!}
                                    used={used}
                                    inRelationship={related.get(table.name)}
                                    collapsed={collapsed.has(table.name)}
                                    selected={selected?.table === table.name ? selected.field : null}
                                    tableSelected={selected?.table === table.name && selected.field === null}
                                    menuOpen={menuTable === table.name}
                                    onHeaderPointerDown={startGesture}
                                    onToggleCollapsed={toggleCollapsed}
                                    onMenu={toggleMenu}
                                    onPickField={pickField}
                                    onSelectField={selectField}
                                    onFieldMenu={fieldMenu.openAt}
                                />
                            ))}
                        </g>
                    )}
                </svg>
                {hint && <div className="xp-model-hint" data-testid="model-empty">{hint}</div>}
                {menuOpen && menu && (
                    <div
                        ref={menuRef}
                        className="menu open xp-card-menu"
                        role="menu"
                        aria-label={`Options for ${menu.table}`}
                        data-testid="model-card-menu"
                        style={{ left: menu.left, top: menu.top, width: MENU.width }}
                        onKeyDown={(event) => {
                            const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')];
                            const at = items.indexOf(document.activeElement as HTMLElement);
                            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                                event.preventDefault();
                                items[(at + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
                            } else if (event.key === "Escape") menu.button.focus();
                        }}
                    >
                        {collapsed.has(menu.table)
                            ? menuItem("model-card-menu-expand", "chevD", "Expand this table", (current) => new Set([...current].filter((table) => table !== menu.table)))
                            : menuItem("model-card-menu-collapse", "chevU", "Collapse this table", (current) => new Set(current).add(menu.table))}
                        {menuItem("model-card-menu-collapse-all", "chevUU", "Collapse all tables", () => everyTable, true, allCollapsed)}
                        {menuItem("model-card-menu-expand-all", "chevDD", "Expand all tables", () => NONE_COLLAPSED, true, !metadata.tables.some((table) => collapsed.has(table.name)))}
                    </div>
                )}
                {fieldMenu.menu}
                {info.card}
            </div>
        </>
    );
}
