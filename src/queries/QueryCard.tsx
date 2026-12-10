import { formatSavedTime, queryTypeLabel, versionCountText } from "./format";
import { useEarlierVersions, useNow } from "./hooks";
import type { Placement } from "./placement";
import type { SavedQuery } from "./types";

/** The card shown while a saved query is pointed at or focused. Mounting it loads the query's version count. */
export function QueryCard({ id, query, placement }: { id: string; query: SavedQuery; placement: Placement }) {
    const versions = useEarlierVersions(query);
    const now = useNow();
    const description = query.description.trim();
    const count = versions.status === "ready" ? versionCountText(versions.versions.length) : versions.status === "error" ? "Its earlier versions could not be counted." : "";

    return (
        <span id={id} className="hov show xp-qcard" role="tooltip" data-testid="query-card" style={{ left: placement.left, top: placement.top, bottom: placement.bottom }}>
            <b>{query.name}</b>
            <span className={description ? "xp-qcard-text" : "xp-qcard-text none"} data-testid="query-card-description">{description || "No description."}</span>
            <small data-testid="query-card-details">{queryTypeLabel(query.content)}. Saved {formatSavedTime(query.savedAt, now)}. {count}</small>
        </span>
    );
}
