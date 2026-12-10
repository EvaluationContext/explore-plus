import { useEffect, useRef, useState } from "react";
import { selectActiveTab, selectModelTabs, useApp } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { DeleteQueryDialog } from "./DeleteQueryDialog";
import { formatRunTime, runSummary } from "./format";
import { useNow } from "./hooks";
import { CARD_SIZE, MENU_SIZE, placeBelow, type Placement } from "./placement";
import { QueryCard } from "./QueryCard";
import { QueryFormDialog } from "./QueryFormDialog";
import { QueryMenu, type QueryAction } from "./QueryMenu";
import { errorText, sentence } from "./save-flow";
import type { QueryRun, SavedQuery } from "./types";
import "./queries.css";

/** How long the pointer rests on a row before its card opens, so the card does not flicker while crossing the list. */
const CARD_DELAY_MS = 350;
const CARD_ID = "xp-query-card";

function viewport() {
    return { width: window.innerWidth, height: window.innerHeight };
}

/** The Queries pane below the model picker: the selected model's saved queries and its recent runs. */
export function QueriesList() {
    const hasModel = useApp((s) => s.selectedModelId !== null);
    const savedQueries = useApp((s) => s.savedQueries);
    const recentRuns = useApp((s) => s.recentRuns);
    // Strings rather than tabs: a tab changes on every keystroke, and the list only cares which queries are open.
    const selectedId = useApp((s) => {
        const tab = selectActiveTab(s);
        return tab && !tab.readOnly ? tab.savedQueryId : null;
    });
    const openIds = useApp((s) => selectModelTabs(s).filter((tab) => tab.savedQueryId && !tab.readOnly).map((tab) => tab.savedQueryId).join("\n")).split("\n");
    const openSaved = useApp((s) => s.openSaved);
    const openRun = useApp((s) => s.openRun);
    const renameSaved = useApp((s) => s.renameSaved);
    const describeSaved = useApp((s) => s.describeSaved);
    const duplicateSaved = useApp((s) => s.duplicateSaved);
    const setNotice = useApp((s) => s.setNotice);
    const now = useNow();

    const list = useRef<HTMLDivElement>(null);
    const cardTimer = useRef<number | undefined>(undefined);
    const [collapsed, setCollapsed] = useState({ saved: false, runs: false });
    const [card, setCard] = useState<{ queryId: string; placement: Placement } | null>(null);
    const [menu, setMenu] = useState<{ queryId: string; placement: Placement } | null>(null);
    const [dialog, setDialog] = useState<{ kind: "rename" | "describe" | "delete"; query: SavedQuery } | null>(null);

    useEffect(() => () => window.clearTimeout(cardTimer.current), []);

    const find = (queryId: string | undefined) => savedQueries.find((query) => query.id === queryId) ?? null;
    const cardQuery = menu || dialog ? null : find(card?.queryId);
    const menuQuery = find(menu?.queryId);

    const focusRow = (queryId: string) => list.current?.querySelector<HTMLElement>(`[data-open-query="${CSS.escape(queryId)}"]`)?.focus();

    const hideCard = () => {
        window.clearTimeout(cardTimer.current);
        setCard(null);
    };

    const showCard = (queryId: string, row: Element, delay: number) => {
        window.clearTimeout(cardTimer.current);
        cardTimer.current = window.setTimeout(() => {
            const rect = row.getBoundingClientRect();
            setCard({ queryId, placement: placeBelow({ x: rect.left + 34, top: rect.top, bottom: rect.bottom }, CARD_SIZE, viewport()) });
        }, delay);
    };

    const closeMenu = (refocus: boolean) => {
        if (menu && refocus) list.current?.querySelector<HTMLElement>(`[data-menu-button="${CSS.escape(menu.queryId)}"]`)?.focus();
        setMenu(null);
    };

    const openMenuAt = (queryId: string, anchor: { x: number; top: number; bottom: number }) => {
        hideCard();
        setMenu({ queryId, placement: placeBelow(anchor, MENU_SIZE, viewport()) });
    };

    const openMenuFromButton = (queryId: string, button: Element) => {
        const rect = button.getBoundingClientRect();
        // The menu hangs under the button and reaches left of it, as in the design.
        openMenuAt(queryId, { x: rect.right - 90, top: rect.top, bottom: rect.bottom + 2 });
    };

    const act = (query: SavedQuery, action: QueryAction) => {
        setMenu(null);
        if (action === "open") {
            openSaved(query.id);
        } else if (action === "duplicate") {
            duplicateSaved(query.id).catch((error: unknown) => setNotice({ kind: "error", text: `"${query.name}" was not duplicated: ${sentence(errorText(error))}` }));
        } else {
            // Focus goes back to the row first, so that is where it returns when the dialog closes.
            focusRow(query.id);
            setDialog({ kind: action, query });
        }
    };

    const closeDialog = () => setDialog(null);

    if (!hasModel) {
        return <div className="scroll tree xp-queries" data-testid="queries-list"><div className="xp-q-empty">Select a model to see its saved queries and recent runs.</div></div>;
    }

    return (
        <div
            ref={list}
            className="scroll tree xp-queries"
            data-testid="queries-list"
            // The card and the menu are placed against the viewport, so they would be left behind by a scroll.
            onScroll={() => {
                hideCard();
                setMenu(null);
            }}
        >
            <button type="button" className="tr xp-group" aria-expanded={!collapsed.saved} onClick={() => setCollapsed((c) => ({ ...c, saved: !c.saved }))}>
                <Icon name={collapsed.saved ? "chevR" : "chevD"} size={12} /><Icon name="folder" />Saved queries
            </button>
            {!collapsed.saved && (savedQueries.length === 0 ? (
                <div className="xp-q-empty" data-testid="saved-empty">No saved queries for this model yet. Save a query to keep it here.</div>
            ) : (
                <ul className="xp-q-list" aria-label="Saved queries" data-testid="saved-queries">
                    {savedQueries.map((query) => {
                        const selected = query.id === selectedId;
                        const builder = query.content.attached;
                        const menuOpen = menu?.queryId === query.id;
                        return (
                            <li
                                key={query.id}
                                className={`tr c xp-q${selected ? " sel" : ""}${menuOpen ? " open" : ""}`}
                                data-testid="saved-query"
                                data-kind={builder ? "builder" : "dax"}
                                data-selected={selected}
                                onMouseEnter={(event) => showCard(query.id, event.currentTarget, CARD_DELAY_MS)}
                                onMouseLeave={hideCard}
                                onContextMenu={(event) => {
                                    event.preventDefault();
                                    // A right-click opens the menu at the pointer; the keyboard's menu key has no pointer, so it opens at the button.
                                    if (event.button === 2) openMenuAt(query.id, { x: event.clientX, top: event.clientY, bottom: event.clientY });
                                    else openMenuFromButton(query.id, event.currentTarget.querySelector("[data-menu-button]") ?? event.currentTarget);
                                }}
                            >
                                <button
                                    type="button"
                                    className="xp-q-open"
                                    data-testid="saved-query-open"
                                    data-open-query={query.id}
                                    aria-current={selected ? "true" : undefined}
                                    aria-describedby={cardQuery?.id === query.id ? CARD_ID : undefined}
                                    onClick={() => {
                                        hideCard();
                                        openSaved(query.id);
                                    }}
                                    onFocus={(event) => {
                                        // Only for keyboard focus: a click also focuses the row, and it should open the query, not a card.
                                        if (event.currentTarget.matches(":focus-visible")) showCard(query.id, event.currentTarget.parentElement ?? event.currentTarget, 0);
                                    }}
                                    onBlur={hideCard}
                                    onKeyDown={(event) => {
                                        if (event.key === "F2") {
                                            event.preventDefault();
                                            act(query, "rename");
                                        } else if (event.key === "Escape") {
                                            hideCard();
                                        }
                                    }}
                                >
                                    <Icon name={builder ? "builder" : "code"} />
                                    <span className="ell">{query.name}</span>
                                    <span className="sp" />
                                    {!builder && <span className="dim">DAX only</span>}
                                </button>
                                <button
                                    type="button"
                                    className="xp-q-more"
                                    data-testid="saved-query-more"
                                    data-menu-button={query.id}
                                    aria-label={`More actions for ${query.name}`}
                                    aria-haspopup="menu"
                                    aria-expanded={menuOpen}
                                    onClick={(event) => {
                                        if (menuOpen) setMenu(null);
                                        else openMenuFromButton(query.id, event.currentTarget);
                                    }}
                                >
                                    <Icon name="more" size={14} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ))}

            <button type="button" className="tr xp-group xp-group-runs" aria-expanded={!collapsed.runs} onClick={() => setCollapsed((c) => ({ ...c, runs: !c.runs }))}>
                <Icon name={collapsed.runs ? "chevR" : "chevD"} size={12} /><Icon name="history" />Recent runs
            </button>
            {!collapsed.runs && (recentRuns.length === 0 ? (
                <div className="xp-q-empty" data-testid="runs-empty">Queries you run on this model are listed here.</div>
            ) : (
                <ul className="xp-q-list" aria-label="Recent runs" data-testid="recent-runs">
                    {recentRuns.map((run) => <RunRow key={run.id} run={run} now={now} onOpen={openRun} />)}
                </ul>
            ))}

            {cardQuery && card && <QueryCard key={cardQuery.id} id={CARD_ID} query={cardQuery} placement={card.placement} />}
            {menuQuery && menu && (
                <QueryMenu
                    key={menuQuery.id}
                    query={menuQuery}
                    placement={menu.placement}
                    openInTab={openIds.includes(menuQuery.id)}
                    onAction={(action) => act(menuQuery, action)}
                    onClose={closeMenu}
                />
            )}

            {dialog?.kind === "rename" && (
                <QueryFormDialog
                    testId="rename"
                    title="Rename query"
                    intro="Renaming does not create a version."
                    submitLabel="Rename"
                    name={dialog.query.name}
                    onSubmit={async ({ name }) => {
                        try {
                            if (name !== dialog.query.name) await renameSaved(dialog.query.id, name);
                        } catch (error) {
                            return `The query was not renamed: ${sentence(errorText(error))}`;
                        }
                        closeDialog();
                        return null;
                    }}
                    onCancel={closeDialog}
                />
            )}
            {dialog?.kind === "describe" && (
                <QueryFormDialog
                    testId="describe"
                    title={`Description of "${dialog.query.name}"`}
                    intro="Editing the description does not create a version."
                    submitLabel="Save description"
                    description={dialog.query.description}
                    onSubmit={async ({ description }) => {
                        try {
                            if (description !== dialog.query.description) await describeSaved(dialog.query.id, description);
                        } catch (error) {
                            return `The description was not saved: ${sentence(errorText(error))}`;
                        }
                        closeDialog();
                        return null;
                    }}
                    onCancel={closeDialog}
                />
            )}
            {dialog?.kind === "delete" && <DeleteQueryDialog query={dialog.query} onClose={closeDialog} />}
        </div>
    );
}

function RunRow({ run, now, onOpen }: { run: QueryRun; now: Date; onOpen: (run: QueryRun) => void }) {
    const failed = run.outcome.status === "error";
    const summary = runSummary(run.outcome);
    return (
        <li>
            <button
                type="button"
                className={`qi${failed ? " err" : ""}`}
                data-testid="recent-run"
                data-status={failed ? "failed" : "success"}
                title={failed ? `Failed: ${sentence(summary)} Opens the DAX that ran in a new tab.` : "Opens the DAX that ran in a new tab."}
                onClick={() => onOpen(run)}
            >
                <Icon name={failed ? "warn" : "check"} />
                <span className="ell">
                    <span data-testid="recent-run-title">{formatRunTime(run.ranAt, now)} {run.queryName}</span>
                    <small data-testid="recent-run-summary">{failed && <span className="xp-vh">Failed: </span>}{summary}</small>
                </span>
            </button>
        </li>
    );
}
