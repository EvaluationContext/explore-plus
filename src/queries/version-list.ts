import { MAX_VERSIONS, type QueryVersion, type SavedQuery } from "./types";

function identity(savedAt: string, content: unknown): string {
    return `${savedAt}\n${JSON.stringify(content)}`;
}

/**
 * The earlier versions to show for a query, most recent first, given the store's list in that order.
 *
 * The store writes a version before it replaces the query and prunes afterwards, with no transaction
 * (docs/saved-queries.md). A save that stopped part-way and was retried therefore leaves the same
 * state in the history twice, or leaves a copy of the current state, or leaves a sixth version.
 * Those leftovers are not earlier versions the viewer made, so they are not listed or counted.
 * Two rows are the same state only when both the content and the time it was saved match.
 */
export function earlierVersions(query: Pick<SavedQuery, "content" | "savedAt">, versions: readonly QueryVersion[]): QueryVersion[] {
    const seen = new Set([identity(query.savedAt, query.content)]);
    const distinct: QueryVersion[] = [];
    for (const version of versions) {
        const key = identity(version.savedAt, version.content);
        if (seen.has(key)) continue;
        seen.add(key);
        distinct.push(version);
    }
    return distinct.slice(0, MAX_VERSIONS);
}
