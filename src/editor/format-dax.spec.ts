import { describe, expect, it, vi } from "vitest";
import { changedSpan } from "./changed-span";
import { DAX_FUNCTIONS } from "./dax-functions";
import { FORMAT_ENDPOINT, FORMAT_TIMEOUT_MS, formatDax } from "./format-dax";

function respondWith(body: unknown, init: ResponseInit = {}) {
    return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" }, ...init }));
}

describe("formatDax", () => {
    it("posts the query to DAX Formatter and returns the formatted text", async () => {
        const fetchImpl = respondWith({ formatted: "EVALUATE\r\n    Sales\r\n", errors: [] });
        const result = await formatDax("evaluate sales", fetchImpl);

        expect(result).toEqual({ status: "ok", text: "EVALUATE\n    Sales" });
        expect(fetchImpl).toHaveBeenCalledOnce();
        const [url, init] = fetchImpl.mock.calls[0];
        expect(url).toBe(FORMAT_ENDPOINT);
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ Dax: "evaluate sales", ListSeparator: ",", DecimalSeparator: ".", MaxLineLength: 0, SkipSpaceAfterFunctionName: 0 });
    });

    it("reports the service's syntax errors and returns no text", async () => {
        const result = await formatDax("EVALUATE (", respondWith({ formatted: "", errors: [{ line: 0, column: 10, message: "Syntax error, expected: )" }] }));
        expect(result).toEqual({ status: "error", message: "DAX Formatter could not read the query: Syntax error, expected: ) (line 1, column 11)." });
    });

    it("treats errors as a failure even when formatted text came back with them", async () => {
        const result = await formatDax("EVALUATE x", respondWith({ formatted: "EVALUATE x", errors: [{ message: "Unknown" }] }));
        expect(result.status).toBe("error");
    });

    it("treats a response without formatted text as a failure", async () => {
        expect(await formatDax("EVALUATE x", respondWith({ errors: [] }))).toEqual({ status: "error", message: "DAX Formatter did not return a formatted query." });
        expect(await formatDax("EVALUATE x", respondWith(null))).toMatchObject({ status: "error" });
        expect(await formatDax("EVALUATE x", respondWith({ formatted: 42 }))).toMatchObject({ status: "error" });
    });

    it("reports an HTTP error", async () => {
        expect(await formatDax("EVALUATE x", respondWith({}, { status: 503 }))).toEqual({ status: "error", message: "DAX Formatter answered with an error (HTTP 503)." });
    });

    it("never throws: an unreachable service or an unreadable answer is a failure", async () => {
        const offline = vi.fn<typeof fetch>(async () => { throw new TypeError("Failed to fetch"); });
        expect(await formatDax("EVALUATE x", offline)).toEqual({ status: "error", message: "DAX Formatter could not be reached (Failed to fetch)." });

        const notJson = vi.fn<typeof fetch>(async () => new Response("<html>", { status: 200 }));
        expect(await formatDax("EVALUATE x", notJson)).toMatchObject({ status: "error" });
    });

    it("gives up on a service that does not answer", async () => {
        vi.useFakeTimers();
        try {
            const silent = vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => {
                init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError")));
            }));
            const pending = formatDax("EVALUATE x", silent);
            await vi.advanceTimersByTimeAsync(FORMAT_TIMEOUT_MS);
            expect(await pending).toEqual({ status: "error", message: "DAX Formatter did not answer in time." });
        } finally {
            vi.useRealTimers();
        }
    });

    it("does not send an empty query", async () => {
        const fetchImpl = respondWith({ formatted: "" });
        expect(await formatDax("  \n", fetchImpl)).toMatchObject({ status: "error" });
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});

describe("changedSpan", () => {
    const apply = (current: string, next: string) => {
        const span = changedSpan(current, next);
        return current.slice(0, span.start) + span.text + current.slice(span.end);
    };

    it("covers only the text that differs", () => {
        expect(changedSpan("EVALUATE Sales", "EVALUATE Product")).toEqual({ start: 9, end: 14, text: "Product" });
        expect(changedSpan("a, b", "a, x, b")).toEqual({ start: 3, end: 3, text: "x, " });
        expect(changedSpan("a, x, b", "a, b")).toEqual({ start: 3, end: 6, text: "" });
        expect(changedSpan("same", "same")).toEqual({ start: 4, end: 4, text: "" });
    });

    it("turns one text into the other, including repeats and empty text", () => {
        for (const [current, next] of [["", "abc"], ["abc", ""], ["aaa", "aa"], ["aa", "aaa"], ["abcabc", "abc"], ["x\ny\nz", "x\nz"], ["abc", "xyz"]]) {
            expect(apply(current, next)).toBe(next);
        }
    });
});

describe("the bundled function list", () => {
    it("lists each function once, with the signature its suggestion is built from", () => {
        const names = DAX_FUNCTIONS.map((fn) => fn.name);
        expect(new Set(names).size).toBe(names.length);
        for (const fn of DAX_FUNCTIONS) expect(fn.signature.startsWith(`${fn.name} (`)).toBe(true);
    });
});
