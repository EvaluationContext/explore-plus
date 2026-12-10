import { generateDax } from "@/builder/generate";
import { resultColumnToItem, sameItem, type BuilderState, type OutputItem, type SortItem } from "@/builder/types";
import type { ModelMetadata, RunOutcome } from "@/model/types";
import type { VisualSettings } from "./types";

/**
 * The query as it was when the result on screen was run. The visual's own query is written from this and not
 * from the builder as it is now, so the visual and the table always answer the same question.
 */
export interface RanQuery {
    readonly dax: string;
    readonly builder: BuilderState | null;
    readonly attached: boolean;
    readonly rowLimit: number;
}

/** What a set of rows was asked for: its group-by columns and its values, as result column names. */
export interface VisualFields {
    readonly columns: readonly string[];
    readonly values: readonly string[];
}

/** The query a visual sends for rows of its own. */
export interface VisualQuery {
    readonly dax: string;
    readonly fields: VisualFields;
}

/** The visual's own run: the query it sent and how that ended. `outcome` is null until the first answer is in. */
export interface VisualRun extends VisualQuery {
    readonly outcome: RunOutcome | null;
    readonly running: boolean;
}

const resultName = (item: OutputItem) => (item.kind === "column" ? `${item.table}[${item.name}]` : `[${item.name}]`);

/**
 * The query a visual with these fields has to send, or null when it needs none of its own.
 *
 * It needs none when the query that ran was written by hand, since there is no state to write another from,
 * when the visual has no value, and when the visual uses every column of the query, since the rows on screen
 * are then already at the visual's grain. Otherwise it is the query that ran with fewer columns: every filter
 * and every query measure, grouped by the visual's columns only. Only the model can say what a measure is at
 * that grain.
 *
 * The rows keep the query's sort for the fields the visual still has, then follow the axis and the legend, so
 * a query sorted by sales is charted in that order and a row limit keeps the first rows of that order.
 */
export function visualQuery(settings: VisualSettings, ran: RanQuery | null, metadata: ModelMetadata | null): VisualQuery | null {
    if (!ran?.attached || !ran.builder || !metadata) return null;
    const { builder } = ran;

    const itemOf = (name: string | null) => {
        const named = name === null ? null : resultColumnToItem(name);
        return (named && builder.items.find((item) => sameItem(item, named))) ?? null;
    };
    const values = settings.values.map(itemOf).filter((item) => item !== null);
    if (values.length === 0) return null;
    const groups = [itemOf(settings.axis), itemOf(settings.legend)].filter((item) => item !== null);

    // In the query's own order, whatever order the fields were picked in.
    const used = builder.items.filter((item) => [...groups, ...values].some((chosen) => sameItem(chosen, item)));
    const columns = used.filter((item) => item.kind === "column");
    if (columns.length === builder.items.filter((item) => item.kind === "column").length) return null;

    const kept = builder.sort.filter((sort) => used.some((item) => sameItem(item, sort.item)));
    const added: SortItem[] = groups.filter((item) => item.kind === "column" && !kept.some((sort) => sameItem(sort.item, item))).map((item) => ({ item, direction: "asc" }));
    const state: BuilderState = { items: used, filters: builder.filters, measures: builder.measures, sort: [...kept, ...added] };

    return {
        dax: generateDax(state, metadata),
        fields: { columns: columns.map(resultName), values: used.filter((item) => item.kind === "measure").map(resultName) },
    };
}

/** Whether rows asked for `have` can draw a visual that needs `need`: the same grain, and every value it plots. */
export function covers(have: VisualFields, need: VisualFields): boolean {
    return have.columns.length === need.columns.length && need.columns.every((name) => have.columns.includes(name)) && need.values.every((name) => have.values.includes(name));
}

/**
 * Where a visual's rows come from, given what has been asked of the model so far:
 * `result`: the rows on screen. `own`: rows of its own that it already has. `running`: rows of its own that
 * are on their way. `failed`: its last request for these fields failed. `stale`: it needs rows it has not asked for.
 */
export type VisualSource = "result" | "own" | "running" | "failed" | "stale";

export function visualSource(query: VisualQuery | null, run: VisualRun | null): VisualSource {
    if (!query) return "result";
    if (run?.running) return "running";
    if (run?.outcome?.status === "success" && covers(run.fields, query.fields)) return "own";
    if (run?.outcome?.status === "error" && run.dax === query.dax) return "failed";
    return "stale";
}
