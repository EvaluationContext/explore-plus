import { describe, expect, it } from "vitest";
import { formatRunTime, formatSavedTime, runSummary } from "./format";

/** Local time, so the expectations hold in any time zone the tests run in. */
function local(year: number, month: number, day: number, hour = 0, minute = 0): Date {
    return new Date(year, month - 1, day, hour, minute);
}

const now = local(2026, 12, 9, 10, 45);

describe("formatSavedTime", () => {
    it("says today for the same calendar day, however early", () => {
        expect(formatSavedTime(local(2026, 12, 9, 10, 42).toISOString(), now)).toBe("today 10:42");
        expect(formatSavedTime(local(2026, 12, 9, 0, 5).toISOString(), now)).toBe("today 00:05");
    });

    it("says yesterday for the calendar day before, even when less than a day ago", () => {
        expect(formatSavedTime(local(2026, 12, 8, 23, 59).toISOString(), now)).toBe("yesterday 23:59");
        expect(formatSavedTime(local(2026, 12, 8, 0, 0).toISOString(), now)).toBe("yesterday 00:00");
    });

    it("gives the day and month for anything older", () => {
        expect(formatSavedTime(local(2026, 12, 3, 15, 20).toISOString(), now)).toBe("3 Dec 15:20");
        expect(formatSavedTime(local(2026, 11, 28, 9, 5).toISOString(), now)).toBe("28 Nov 09:05");
    });

    it("adds the year when it is not this year", () => {
        expect(formatSavedTime(local(2025, 12, 9, 10, 42).toISOString(), now)).toBe("9 Dec 2025 10:42");
    });

    it("counts yesterday across a month and a year boundary", () => {
        expect(formatSavedTime(local(2026, 12, 31, 16, 40).toISOString(), local(2027, 1, 1, 8, 0))).toBe("yesterday 16:40");
    });

    it("gives the date for a time after now's day, such as a clock that is ahead", () => {
        expect(formatSavedTime(local(2026, 12, 10, 0, 1).toISOString(), now)).toBe("10 Dec 00:01");
    });

    it("reads as a sentence after 'Saved' when the stored time is unreadable", () => {
        expect(formatSavedTime("not a time", now)).toBe("at an unknown time");
    });
});

describe("formatRunTime", () => {
    it("gives the time alone for today and adds the date for earlier days", () => {
        expect(formatRunTime(local(2026, 12, 9, 10, 38).toISOString(), now)).toBe("10:38");
        expect(formatRunTime(local(2026, 12, 8, 17, 2).toISOString(), now)).toBe("8 Dec 17:02");
        expect(formatRunTime(local(2025, 3, 1, 7, 0).toISOString(), now)).toBe("1 Mar 2025 07:00");
        expect(formatRunTime("", now)).toBe("");
    });
});

describe("runSummary", () => {
    it("gives rows and duration for a success, with thousands separated, and the message for a failure", () => {
        expect(runSummary({ status: "success", rowCount: 10, durationMs: 412 })).toBe("10 rows, 412 ms");
        expect(runSummary({ status: "success", rowCount: 1, durationMs: 1902 })).toBe("1 row, 1,902 ms");
        expect(runSummary({ status: "success", rowCount: 0, durationMs: 3 })).toBe("0 rows, 3 ms");
        expect(runSummary({ status: "success", rowCount: 25000, durationMs: 80 })).toBe("25,000 rows, 80 ms");
        expect(runSummary({ status: "error", kind: "dax", message: "Cannot find table 'Prodcut'" })).toBe("Cannot find table 'Prodcut'");
    });
});
