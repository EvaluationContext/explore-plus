import { afterEach, describe, expect, it, vi } from "vitest";
import { detectDownloads, downloadFile, safeFileName } from "./download";

describe("safeFileName", () => {
    it("strips the characters Windows forbids and keeps the rest", () => {
        expect(safeFileName("Finance P&L")).toBe("Finance P&L");
        expect(safeFileName('Sales: "2025/2026" <draft> a\\b|c?*')).toBe("Sales 20252026 draft abc");
    });

    it("strips control characters and collapses the white space left behind", () => {
        expect(safeFileName("one\ttwo\r\nthree\u0001  four")).toBe("one two three four");
    });

    it("drops trailing dots and spaces, which Windows does not keep", () => {
        expect(safeFileName("  Query 1. . ")).toBe("Query 1");
    });

    it("falls back when nothing is left", () => {
        expect(safeFileName("")).toBe("query");
        expect(safeFileName(' ?*/. ')).toBe("query");
        expect(safeFileName(":::", "model")).toBe("model");
    });

    it("does not return a device name", () => {
        expect(safeFileName("CON")).toBe("CON_");
        expect(safeFileName("lpt1")).toBe("lpt1_");
        expect(safeFileName("Console")).toBe("Console");
    });

    it("limits the length", () => {
        expect(safeFileName("x".repeat(300))).toHaveLength(100);
    });
});

describe("detectDownloads", () => {
    const frame = (attributes: Record<string, string>) => {
        const element = document.createElement("iframe");
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        return element;
    };

    it("assumes downloads work at the top level, in a frame it cannot see and in a frame that is not sandboxed", () => {
        expect(detectDownloads({ location: { search: "" }, frameElement: null })).toBe(true);
        expect(detectDownloads({ location: { search: "?fixture.latency=0" }, frameElement: null })).toBe(true);
        expect(detectDownloads({ location: { search: "" }, frameElement: frame({}) })).toBe(true);
    });

    it("withholds downloads in a sandboxed frame unless it grants allow-downloads", () => {
        expect(detectDownloads({ location: { search: "" }, frameElement: frame({ sandbox: "allow-scripts allow-same-origin" }) })).toBe(false);
        expect(detectDownloads({ location: { search: "" }, frameElement: frame({ sandbox: "" }) })).toBe(false);
        expect(detectDownloads({ location: { search: "" }, frameElement: frame({ sandbox: "allow-scripts allow-same-origin Allow-Downloads" }) })).toBe(true);
    });

    it("assumes downloads work when the frame cannot be read", () => {
        const env = {
            location: { search: "" },
            get frameElement(): Element | null {
                throw new Error("Blocked a frame from accessing a cross-origin frame.");
            },
        };
        expect(detectDownloads(env)).toBe(true);
    });

    it("is switched off by ?downloads=off", () => {
        expect(detectDownloads({ location: { search: "?fixture.latency=0&downloads=off" }, frameElement: null })).toBe(false);
        expect(detectDownloads({ location: { search: "?downloads=on" }, frameElement: null })).toBe(true);
    });
});

describe("downloadFile", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("clicks a temporary download link to a blob of the content, then revokes the URL", async () => {
        vi.useFakeTimers();
        const blobs: Blob[] = [];
        const createObjectURL = vi.fn((blob: Blob) => {
            blobs.push(blob);
            return "blob:test";
        });
        const revokeObjectURL = vi.fn();
        // jsdom has no object URLs.
        vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
        const clicked: { href: string; download: string; attached: boolean }[] = [];
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            clicked.push({ href: this.href, download: this.download, attached: this.isConnected });
        });

        downloadFile("Query 1.txt", "<html></html>", "text/plain");

        expect(clicked).toEqual([{ href: "blob:test", download: "Query 1.txt", attached: true }]);
        expect(blobs[0].type).toBe("text/plain");
        expect(blobs[0].size).toBe(13);
        expect(document.querySelector("a[download]")).toBeNull();

        expect(revokeObjectURL).not.toHaveBeenCalled();
        vi.runAllTimers();
        expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");
    });
});
