import type { Point } from "./layout";

/** The setting that holds a viewer's arrangement of one model's diagram. */
export function diagramSettingKey(modelId: string): string {
    return `diagram:${modelId}`;
}

/** The stored shape: `{ positions: { [table]: { x, y } }, collapsed: [table] }`. */
export interface DiagramSetting {
    readonly positions: Readonly<Record<string, Point>>;
    readonly collapsed: readonly string[];
}

/** Reads a stored arrangement, dropping anything that is not a position. Settings are whatever was last written, by any version of the app. */
export function readPositions(setting: unknown): Map<string, Point> {
    const positions = new Map<string, Point>();
    const stored = (setting as { positions?: unknown } | null)?.positions;
    if (typeof stored !== "object" || stored === null) return positions;
    for (const [table, value] of Object.entries(stored)) {
        const { x, y } = (value ?? {}) as { x?: unknown; y?: unknown };
        if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)) positions.set(table, { x, y });
    }
    return positions;
}

/**
 * Reads the collapsed tables of a stored arrangement. Null when nothing is stored for the model: the viewer has
 * made no choice yet, and the diagram starts with every table collapsed. Anything that is stored is the viewer's
 * own arrangement and is kept as it is, so one written before tables could be collapsed has none collapsed.
 */
export function readCollapsed(setting: unknown): Set<string> | null {
    if (typeof setting !== "object" || setting === null) return null;
    const stored = (setting as { collapsed?: unknown }).collapsed;
    return new Set(Array.isArray(stored) ? stored.filter((table): table is string => typeof table === "string") : []);
}

export function toSetting(positions: ReadonlyMap<string, Point>, collapsed: ReadonlySet<string>): DiagramSetting {
    return { positions: Object.fromEntries(positions), collapsed: [...collapsed] };
}
