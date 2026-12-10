import { MAX_RUNS_PER_MODEL, MAX_VERSIONS } from "./types";
import type { QueryContent, QueryRun, QueryStore, QueryVersion, SavedQuery } from "./types";

/** The part of `Storage` the store needs, so `localStorage` and `MemoryStorage` both fit. */
export interface KeyValueStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export interface LocalQueryStoreOptions {
    now?: () => Date;
    newId?: () => string;
    /**
     * Whose data this is, where one browser profile can hold more than one viewer's: the deployed app passes
     * `ownerKey` of the signed-in viewer. Each owner's tables have keys of their own. Without it the tables
     * belong to nobody in particular, as in fixture mode.
     */
    owner?: string;
}

type Table = "queries" | "versions" | "runs" | "settings";
const TABLES: readonly Table[] = ["queries", "versions", "runs", "settings"];

/** Every key the store writes starts with this. */
const PREFIX = "explore+/";

/**
 * A short name for a viewer, for `owner`. It is worked out from the viewer's id so that the id itself is not
 * written into the browser's storage. It keeps viewers apart; it is not a secret.
 */
export function ownerKey(viewerId: string): string {
    let high = 0xdeadbeef;
    let low = 0x41c6ce57;
    for (let index = 0; index < viewerId.length; index++) {
        const code = viewerId.charCodeAt(index);
        high = Math.imul(high ^ code, 2654435761);
        low = Math.imul(low ^ code, 1597334677);
    }
    high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
    low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);
    return `viewer-${(4294967296 * (2097151 & low) + (high >>> 0)).toString(36)}`;
}

/**
 * `QueryStore` over a key-value storage, laid out as four tables with one key each.
 *
 * The deployed store has no transactions, so this one does not pretend to have them either:
 * every change to a table is its own `setItem`, and an operation that touches two tables is
 * ordered so that stopping between any two writes never loses the viewer's work.
 * docs/saved-queries.md explains each order.
 */
export class LocalQueryStore implements QueryStore {
    private readonly storage: KeyValueStorage;
    private readonly prefix: string;
    private readonly now: () => Date;
    private readonly newId: () => string;

    constructor(storage: KeyValueStorage, options: LocalQueryStoreOptions = {}) {
        this.storage = storage;
        this.prefix = options.owner ? `${PREFIX}${options.owner}/` : PREFIX;
        this.now = options.now ?? (() => new Date());
        this.newId = options.newId ?? (() => crypto.randomUUID());
        if (options.owner) this.adoptUnowned();
    }

    /**
     * What was saved before viewers were kept apart has no owner. The first viewer to open the app afterwards
     * takes it, and it is then removed so that the next viewer does not get it too. The owner's copy is written
     * before the unowned one goes, so stopping part-way loses nothing.
     */
    private adoptUnowned(): void {
        for (const table of TABLES) {
            try {
                const unowned = this.storage.getItem(PREFIX + table);
                if (unowned === null) continue;
                if (this.storage.getItem(this.prefix + table) === null) this.storage.setItem(this.prefix + table, unowned);
                this.storage.removeItem(PREFIX + table);
            } catch {
                // No room for the copy, or storage is refusing writes: the table stays where it was and is offered again next time.
            }
        }
    }

    async listQueries(modelId: string): Promise<SavedQuery[]> {
        return this.readRows<SavedQuery>("queries")
            .filter((query) => query.modelId === modelId)
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "accent" }));
    }

    async getQuery(id: string): Promise<SavedQuery | null> {
        return this.readRows<SavedQuery>("queries").find((query) => query.id === id) ?? null;
    }

    async saveNew(input: { modelId: string; name: string; description: string; content: QueryContent }): Promise<SavedQuery> {
        return this.insertQuery(input.modelId, input.name, input.description, input.content);
    }

    async saveOver(id: string, content: QueryContent): Promise<SavedQuery> {
        return this.replaceContent(this.requireQuery(id), content);
    }

    async rename(id: string, name: string): Promise<SavedQuery> {
        return this.updateQuery({ ...this.requireQuery(id), name: requireName(name) });
    }

    async setDescription(id: string, description: string): Promise<SavedQuery> {
        return this.updateQuery({ ...this.requireQuery(id), description });
    }

    async duplicate(id: string, name: string): Promise<SavedQuery> {
        const source = this.requireQuery(id);
        return this.insertQuery(source.modelId, name, source.description, source.content);
    }

    async deleteQuery(id: string): Promise<void> {
        this.requireQuery(id);
        // Versions first: stopping after this write leaves a query with no history, which the
        // viewer can still see and delete again. The other order would leave versions nobody can reach.
        const versions = this.readRows<QueryVersion>("versions");
        const others = versions.filter((version) => version.queryId !== id);
        if (others.length < versions.length) this.write("versions", others);
        this.write("queries", this.readRows<SavedQuery>("queries").filter((query) => query.id !== id));
    }

    async listVersions(queryId: string): Promise<QueryVersion[]> {
        return newestFirst(
            this.readRows<QueryVersion>("versions").filter((version) => version.queryId === queryId),
            (version) => version.savedAt,
        );
    }

    async restoreVersion(queryId: string, versionId: string): Promise<SavedQuery> {
        const query = this.requireQuery(queryId);
        const version = this.readRows<QueryVersion>("versions").find((v) => v.id === versionId && v.queryId === queryId);
        if (!version) throw new Error(`No version with id "${versionId}" for saved query "${queryId}".`);
        return this.replaceContent(query, version.content);
    }

    async recordRun(run: Omit<QueryRun, "id">): Promise<QueryRun> {
        const recorded: QueryRun = { ...run, id: this.newId() };
        const runs = [...this.readRows<QueryRun>("runs"), recorded];
        this.write("runs", keepNewest(runs, (r) => r.modelId === run.modelId, (r) => r.ranAt, MAX_RUNS_PER_MODEL));
        return recorded;
    }

    async listRuns(modelId: string, limit: number): Promise<QueryRun[]> {
        return newestFirst(
            this.readRows<QueryRun>("runs").filter((run) => run.modelId === modelId),
            (run) => run.ranAt,
        ).slice(0, Math.max(0, limit));
    }

    async getSetting<T>(key: string): Promise<T | null> {
        const settings = this.readSettings();
        return Object.hasOwn(settings, key) ? (settings[key] as T) : null;
    }

    async setSetting<T>(key: string, value: T): Promise<void> {
        this.write("settings", { ...this.readSettings(), [key]: value });
    }

    private insertQuery(modelId: string, name: string, description: string, content: QueryContent): SavedQuery {
        const query: SavedQuery = {
            id: this.newId(),
            modelId,
            name: requireName(name),
            description,
            content,
            savedAt: this.now().toISOString(),
        };
        this.write("queries", [...this.readRows<SavedQuery>("queries"), query]);
        return query;
    }

    private updateQuery(updated: SavedQuery): SavedQuery {
        this.write("queries", this.readRows<SavedQuery>("queries").map((query) => (query.id === updated.id ? updated : query)));
        return updated;
    }

    /**
     * Save-over and restore. The outgoing content is written as a version before the query is
     * touched, so stopping after any step leaves at worst one version too many. Pruning comes
     * last for the same reason; whatever it misses, the next save removes.
     */
    private replaceContent(current: SavedQuery, content: QueryContent): SavedQuery {
        const outgoing: QueryVersion = { id: this.newId(), queryId: current.id, content: current.content, savedAt: current.savedAt };
        this.write("versions", [...this.readRows<QueryVersion>("versions"), outgoing]);

        const updated = this.updateQuery({ ...current, content, savedAt: this.now().toISOString() });

        const versions = this.readRows<QueryVersion>("versions");
        const kept = keepNewest(versions, (version) => version.queryId === current.id, (version) => version.savedAt, MAX_VERSIONS);
        if (kept.length < versions.length) this.write("versions", kept);
        return updated;
    }

    private requireQuery(id: string): SavedQuery {
        const query = this.readRows<SavedQuery>("queries").find((q) => q.id === id);
        if (!query) throw new Error(`No saved query with id "${id}".`);
        return query;
    }

    private readRows<T>(table: Exclude<Table, "settings">): T[] {
        const parsed = this.read(table);
        return Array.isArray(parsed) ? (parsed as T[]) : [];
    }

    private readSettings(): Record<string, unknown> {
        const parsed = this.read("settings");
        return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    }

    /** Unreadable JSON counts as an empty table: one damaged key should not stop the app from opening. */
    private read(table: Table): unknown {
        const raw = this.storage.getItem(this.prefix + table);
        if (raw === null) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    private write(table: Table, value: unknown): void {
        this.storage.setItem(this.prefix + table, JSON.stringify(value));
    }
}

function requireName(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("A name is required.");
    return trimmed;
}

function newestFirst<T>(rows: readonly T[], at: (row: T) => string): T[] {
    // Reversed before the stable sort so rows with the same timestamp come out last written first.
    return [...rows].reverse().sort((a, b) => Date.parse(at(b)) - Date.parse(at(a)) || 0);
}

/** Drops all but the `max` newest of the rows picked by `owned`, leaving every other row in place. */
function keepNewest<T extends { readonly id: string }>(
    rows: readonly T[],
    owned: (row: T) => boolean,
    at: (row: T) => string,
    max: number,
): T[] {
    const keep = new Set(newestFirst(rows.filter(owned), at).slice(0, max).map((row) => row.id));
    return rows.filter((row) => !owned(row) || keep.has(row.id));
}
