import { useEffect, useRef, useState } from "react";
import { useServices } from "@/app/services";
import { selectModelTabs, useAppStore } from "@/app/store";
import { isDirty } from "@/app/tab";
import { capitalize, countWord, formatSavedTime, queryTypeLabel } from "./format";
import { useEarlierVersions, useNow } from "./hooks";
import type { FlyoutPlacement } from "./placement";
import { restoreChecked, sentence } from "./save-flow";
import { MAX_VERSIONS, type QueryVersion, type SavedQuery } from "./types";

interface VersionHistoryProps {
    readonly query: SavedQuery;
    readonly placement: FlyoutPlacement;
    /** A preview opened in its own tab, so the menu has nothing more to show. */
    readonly onPreviewed: () => void;
}

/** The flyout beside the row menu: the current state and the earlier versions, each with Preview and Restore. */
export function VersionHistory({ query, placement, onPreviewed }: VersionHistoryProps) {
    const app = useAppStore();
    const { store } = useServices();
    const versions = useEarlierVersions(query);
    const now = useNow();
    const root = useRef<HTMLDivElement>(null);
    const [confirming, setConfirming] = useState<{ versionId: string; replacesEdits: boolean } | null>(null);
    const [busy, setBusy] = useState(false);
    const [outcome, setOutcome] = useState<{ kind: "done" | "error"; text: string } | null>(null);

    // Focus moves into the flyout when it opens, so the keyboard continues from here and a screen reader announces it.
    useEffect(() => root.current?.focus(), []);

    const when = (iso: string) => capitalize(formatSavedTime(iso, now));

    const askRestore = (version: QueryVersion) => {
        // Restoring replaces the content of the query's open tab, so say so when that would discard edits.
        const replacesEdits = selectModelTabs(app.getState()).some((tab) => tab.savedQueryId === query.id && isDirty(tab));
        setConfirming({ versionId: version.id, replacesEdits });
        setOutcome(null);
    };

    const restore = async (version: QueryVersion) => {
        setBusy(true);
        const result = await restoreChecked(app, store, version);
        setBusy(false);
        setConfirming(null);
        // The button that had focus is gone; keep focus inside the flyout rather than losing it to the page.
        root.current?.focus();
        const restored = `Restored the version saved ${formatSavedTime(version.savedAt, now)}. What it replaced is now in the list.`;
        if (result.status === "saved") setOutcome({ kind: "done", text: restored });
        else if (result.status === "saved-with-error") setOutcome({ kind: "error", text: `${restored} The store then reported a problem: ${sentence(result.message)}` });
        else setOutcome({ kind: "error", text: `The version was not restored: ${sentence(result.message)}` });
    };

    return (
        <div
            ref={root}
            className="menu open xp-versions"
            role="group"
            aria-label={`Version history of ${query.name}`}
            tabIndex={-1}
            data-testid="version-history"
            style={{ top: placement.top, ...(placement.side === "right" ? { left: "100%", marginLeft: 2 } : { right: "100%", marginRight: 2 }) }}
        >
            <div className="mh">Version history</div>
            <div className="mi" data-testid="version" data-current="true">
                <span>{when(query.savedAt)}<span className="ms">{queryTypeLabel(query.content)}</span></span>
                <span className="sp" />
                <span className="pill brand">Current</span>
            </div>
            {versions.status === "loading" && <div className="xp-versions-note">Loading earlier versions…</div>}
            {versions.status === "error" && <div className="xp-versions-note err" role="alert">The earlier versions could not be loaded: {sentence(versions.message)}</div>}
            {versions.status === "ready" && versions.versions.length === 0 && <div className="xp-versions-note" data-testid="versions-empty">No earlier versions yet. Saving over this query creates the first.</div>}
            {versions.status === "ready" && versions.versions.map((version) => {
                const asking = confirming?.versionId === version.id;
                return (
                    <div key={version.id} className={`mi${asking ? " on" : ""}`} data-testid="version" data-current="false">
                        <span>
                            {when(version.savedAt)}
                            <span className="ms">{asking ? `Make this the current version?${confirming.replacesEdits ? " Unsaved changes in its open tab will be replaced." : ""}` : queryTypeLabel(version.content)}</span>
                        </span>
                        <span className="sp" />
                        {asking ? (
                            <>
                                <button type="button" className="lnk sb" data-testid="version-restore-confirm" disabled={busy} autoFocus onClick={() => void restore(version)}>Restore</button>
                                <button type="button" className="lnk" data-testid="version-restore-cancel" disabled={busy} onClick={() => setConfirming(null)}>Cancel</button>
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className="lnk"
                                    data-testid="version-preview"
                                    aria-label={`Preview the version saved ${formatSavedTime(version.savedAt, now)}`}
                                    onClick={() => {
                                        app.getState().previewVersion(query, version);
                                        onPreviewed();
                                    }}
                                >
                                    Preview
                                </button>
                                <button type="button" className="lnk sb" data-testid="version-restore" aria-label={`Restore the version saved ${formatSavedTime(version.savedAt, now)}`} disabled={busy} onClick={() => askRestore(version)}>
                                    Restore
                                </button>
                            </>
                        )}
                    </div>
                );
            })}
            {outcome && <div className={`xp-versions-note${outcome.kind === "error" ? " err" : ""}`} role={outcome.kind === "error" ? "alert" : "status"} data-testid="version-outcome">{outcome.text}</div>}
            <div className="mf">Saving over a query keeps the {countWord(MAX_VERSIONS)} before it. Restoring one makes it current and keeps what it replaced.</div>
        </div>
    );
}
