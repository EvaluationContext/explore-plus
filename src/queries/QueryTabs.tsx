import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle } from "@fluentui/react-components";
import { useCallback, useEffect, useRef, useState } from "react";
import { selectActiveTabId, selectModelTabs, useApp, useAppStore } from "@/app/store";
import { isDirty, type QueryTab } from "@/app/tab";
import { Icon } from "@/layout/Icon";
import { useReturnFocus } from "./hooks";
import { useSaveFlow } from "./useSaveFlow";
import "./queries.css";

/** The gap between the strip's parts, which the scroll arrows give back when they go. Matches `.qtabs`. */
const STRIP_GAP = 4;
/** How far inside the strip's edge a tab is put when it is brought into view. */
const EDGE = 8;

interface StripScroll {
    /** The tabs do not fit, so the scroll arrows are shown. */
    readonly overflow: boolean;
    readonly canLeft: boolean;
    readonly canRight: boolean;
}

/**
 * The open queries along the bottom: one tab each, with an unsaved marker and a close button, then New query.
 * Only the tabs scroll. New query stays where it can be seen, and arrows appear at the left when the tabs do not fit.
 */
export function QueryTabs() {
    const app = useAppStore();
    const tabs = useApp(selectModelTabs);
    const activeId = useApp(selectActiveTabId);
    const setActiveTab = useApp((s) => s.setActiveTab);
    const closeTab = useApp((s) => s.closeTab);
    const newTab = useApp((s) => s.newTab);
    const hasModel = useApp((s) => s.selectedModelId !== null);
    const { save, dialog: saveDialog } = useSaveFlow();
    const [closingId, setClosingId] = useState<string | null>(null);
    const closing = tabs.find((tab) => tab.id === closingId) ?? null;

    const scroller = useRef<HTMLDivElement>(null);
    const track = useRef<HTMLDivElement>(null);
    const arrows = useRef<HTMLSpanElement>(null);
    const [scroll, setScroll] = useState<StripScroll>({ overflow: false, canLeft: false, canRight: false });

    const measure = useCallback(() => {
        const box = scroller.current;
        if (!box) return;
        // Judged against the width the tabs would have without the arrows, so the arrows cannot keep themselves on screen.
        const arrowsWidth = arrows.current ? arrows.current.offsetWidth + STRIP_GAP : 0;
        const next: StripScroll = {
            overflow: box.scrollWidth > box.clientWidth + arrowsWidth + 1,
            canLeft: box.scrollLeft > 1,
            canRight: box.scrollLeft + box.clientWidth < box.scrollWidth - 1,
        };
        setScroll((current) => (current.overflow === next.overflow && current.canLeft === next.canLeft && current.canRight === next.canRight ? current : next));
    }, []);

    const showActive = useCallback(() => {
        const box = scroller.current;
        const tab = box?.querySelector<HTMLElement>('[data-active="true"]');
        if (!box || !tab) return;
        const view = box.getBoundingClientRect();
        const rect = tab.getBoundingClientRect();
        // An absolute target, so that it is right even while an earlier scroll is still under way.
        if (rect.left < view.left) box.scrollTo({ left: box.scrollLeft + rect.left - view.left - EDGE });
        else if (rect.right > view.right) box.scrollTo({ left: box.scrollLeft + rect.right - view.right + EDGE });
    }, []);

    // The strip is measured whenever its width or the tabs' total width changes: a tab opened, closed or renamed, the window resized.
    useEffect(() => {
        if (!scroller.current || !track.current) return;
        const observer = new ResizeObserver(() => {
            measure();
            showActive();
        });
        observer.observe(scroller.current);
        observer.observe(track.current);
        return () => observer.disconnect();
    }, [measure, showActive]);

    // The tab in front is always in view: after opening one, choosing one from the Queries list, or coming back to a model.
    // The arrows take room when they appear, so it is checked again then.
    useEffect(showActive, [showActive, activeId, tabs.length, scroll.overflow]);

    const scrollBy = (direction: -1 | 1) => {
        const box = scroller.current;
        if (box) box.scrollBy({ left: direction * Math.max(120, box.clientWidth * 0.7) });
    };

    const requestClose = (tab: QueryTab) => {
        // Read at the moment of closing: the tab in this render can be a keystroke behind.
        const current = selectModelTabs(app.getState()).find((t) => t.id === tab.id);
        if (!current) return;
        if (isDirty(current)) setClosingId(current.id);
        else closeTab(current.id);
    };

    const saveAndClose = async (tabId: string) => {
        setClosingId(null);
        // Save works on the active tab, and the viewer should see which query a name is being asked for.
        setActiveTab(tabId);
        if (await save()) closeTab(tabId);
    };

    const focusTab = (tabId: string) => document.getElementById(`xp-qt-${tabId}`)?.focus();

    const onTabKeyDown = (event: React.KeyboardEvent, tab: QueryTab, index: number) => {
        const target = event.key === "ArrowRight" ? tabs[index + 1] : event.key === "ArrowLeft" ? tabs[index - 1] : event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[tabs.length - 1] : undefined;
        if (target) {
            event.preventDefault();
            setActiveTab(target.id);
            focusTab(target.id);
        } else if (event.key === "Delete") {
            event.preventDefault();
            requestClose(tab);
        }
    };

    return (
        <div className="qtabs xp-qtabs" role="tablist" aria-label="Open queries" data-testid="region-tabs">
            {scroll.overflow && (
                // Not tab stops: from the keyboard the arrow keys move between tabs, and the tab in front scrolls into view.
                <span ref={arrows} className="xp-qt-arrows" role="presentation">
                    <button type="button" className="xp-qt-arrow" aria-label="Scroll tabs left" data-testid="tabs-scroll-left" tabIndex={-1} disabled={!scroll.canLeft} onClick={() => scrollBy(-1)}>
                        <Icon name="chevL" size={12} className="nav" />
                    </button>
                    <button type="button" className="xp-qt-arrow" aria-label="Scroll tabs right" data-testid="tabs-scroll-right" tabIndex={-1} disabled={!scroll.canRight} onClick={() => scrollBy(1)}>
                        <Icon name="chevR" size={12} className="nav" />
                    </button>
                </span>
            )}
            <div ref={scroller} className="xp-qt-scroll" role="presentation" data-testid="tabs-scroll" onScroll={measure}>
                <div ref={track} className="xp-qt-track" role="presentation">
                    {tabs.map((tab, index) => {
                        const active = tab.id === activeId;
                        const dirty = isDirty(tab);
                        const state = tab.readOnly ? "Read-only preview of an earlier version" : dirty ? "Unsaved changes" : undefined;
                        return (
                            <span
                                key={tab.id}
                                role="presentation"
                                className={`qt xp-qt${active ? " on" : ""}${tab.readOnly ? " ro" : ""}`}
                                data-testid="query-tab"
                                data-active={active}
                                data-dirty={dirty}
                                data-readonly={tab.readOnly}
                                // Middle-click closes, as in a browser. Its mousedown would otherwise start autoscroll.
                                onMouseDown={(event) => { if (event.button === 1) event.preventDefault(); }}
                                onAuxClick={(event) => {
                                    if (event.button !== 1) return;
                                    event.preventDefault();
                                    requestClose(tab);
                                }}
                            >
                                <button
                                    type="button"
                                    role="tab"
                                    id={`xp-qt-${tab.id}`}
                                    className="xp-qt-name"
                                    aria-selected={active}
                                    // The name alone is the tab's accessible name; its state is the description.
                                    aria-description={state}
                                    title={state ? `${tab.name}: ${state.toLowerCase()}` : tab.name}
                                    tabIndex={active ? 0 : -1}
                                    onClick={() => setActiveTab(tab.id)}
                                    onKeyDown={(event) => onTabKeyDown(event, tab, index)}
                                >
                                    {tab.readOnly && <Icon name="lock" size={12} />}
                                    <span className="ell">{tab.name}</span>
                                </button>
                                {dirty && <span className="xp-qt-dot" aria-hidden="true" data-testid="tab-unsaved" />}
                                <button type="button" className="xp-qt-close" data-testid="tab-close" aria-label={`Close ${tab.name}`} tabIndex={active ? 0 : -1} onClick={() => requestClose(tab)}>
                                    <Icon name="close" size={12} />
                                </button>
                            </span>
                        );
                    })}
                </div>
            </div>
            <button type="button" className="qplus" aria-label="New query" disabled={!hasModel} onClick={newTab}>
                <Icon name="plus" size={14} />
            </button>

            {closing && (
                <CloseTabDialog
                    tab={closing}
                    onSave={() => void saveAndClose(closing.id)}
                    onDiscard={() => {
                        closeTab(closing.id);
                        setClosingId(null);
                    }}
                    onCancel={() => setClosingId(null)}
                />
            )}
            {saveDialog}
        </div>
    );
}

/** Asks what to do with a tab's unsaved changes before it closes. Mount it while it is open. */
function CloseTabDialog({ tab, onSave, onDiscard, onCancel }: { tab: QueryTab; onSave: () => void; onDiscard: () => void; onCancel: () => void }) {
    useReturnFocus();
    return (
        <Dialog open onOpenChange={(_, data) => { if (!data.open) onCancel(); }}>
            <DialogSurface data-testid="close-dialog" style={{ maxWidth: 440 }}>
                <DialogBody>
                    <DialogTitle>Save changes to "{tab.name}"?</DialogTitle>
                    <DialogContent>
                        {tab.savedQueryId
                            ? "This query has changes that are not saved. Discarding closes the tab and keeps the query as it was last saved."
                            : "This query has not been saved. Discarding closes the tab and the query is lost."}
                    </DialogContent>
                    <DialogActions>
                        <Button appearance="primary" data-testid="close-save" onClick={onSave}>Save</Button>
                        <Button appearance="secondary" data-testid="close-discard" onClick={onDiscard}>Discard</Button>
                        <Button appearance="secondary" data-testid="close-cancel" onClick={onCancel}>Cancel</Button>
                    </DialogActions>
                </DialogBody>
            </DialogSurface>
        </Dialog>
    );
}
