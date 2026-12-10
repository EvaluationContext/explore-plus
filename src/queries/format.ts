import type { QueryContent, RunRecordOutcome } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Times are written out by hand rather than with toLocaleString, so the same text appears whatever the browser's locale.
function clock(date: Date): string {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function dayMonth(date: Date, now: Date): string {
    const year = date.getFullYear() === now.getFullYear() ? "" : ` ${date.getFullYear()}`;
    return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`;
}

/** Whole calendar days from `date` to `now` in local time: 0 is today, 1 is yesterday. */
function daysAgo(date: Date, now: Date): number {
    const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.round((midnight(now) - midnight(date)) / 86_400_000);
}

/**
 * When something was saved, to follow the word "Saved": "today 10:42", "yesterday 16:40",
 * "3 Dec 15:20", or "3 Dec 2025 15:20" for another year.
 */
export function formatSavedTime(iso: string, now: Date): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "at an unknown time";
    const days = daysAgo(date, now);
    if (days === 0) return `today ${clock(date)}`;
    if (days === 1) return `yesterday ${clock(date)}`;
    return `${dayMonth(date, now)} ${clock(date)}`;
}

/** When a query ran: the time alone for today, with the date in front for earlier days. */
export function formatRunTime(iso: string, now: Date): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return daysAgo(date, now) === 0 ? clock(date) : `${dayMonth(date, now)} ${clock(date)}`;
}

export function capitalize(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** A small count as a word, for running text: "five". Larger counts stay as digits. */
export function countWord(count: number): string {
    return COUNT_WORDS[count] ?? String(count);
}

/** A query is a builder query while its DAX is the builder's own output. */
export function queryTypeLabel(content: Pick<QueryContent, "attached">): "Builder query" | "DAX only" {
    return content.attached ? "Builder query" : "DAX only";
}

export function versionCountText(count: number): string {
    if (count === 0) return "No earlier versions.";
    return count === 1 ? "1 earlier version." : `${count} earlier versions.`;
}

/** The second line of a recent run: "10 rows, 412 ms", or the error message for a failure. */
export function runSummary(outcome: RunRecordOutcome): string {
    if (outcome.status === "error") return outcome.message;
    const rows = outcome.rowCount;
    return `${rows.toLocaleString("en")} row${rows === 1 ? "" : "s"}, ${outcome.durationMs.toLocaleString("en")} ms`;
}
