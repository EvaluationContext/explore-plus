import { describe, expect, it } from "vitest";
import { rawCellText, toClipboardText } from "./clipboard";

describe("toClipboardText", () => {
    it("writes a header row and one line per row, tab-separated", () => {
        const text = toClipboardText(
            ["Year", "Category", "Total Sales"],
            [
                ["2026", "Electronics", "4812300"],
                ["2025", "Toys", ""],
            ],
        );
        expect(text).toBe("Year\tCategory\tTotal Sales\r\n2026\tElectronics\t4812300\r\n2025\tToys\t");
    });

    it("quotes a value or a header that holds a tab, a line break or a double quote, and nothing else", () => {
        expect(toClipboardText(["A", "B"], [["one\ttwo", "x"]])).toBe('A\tB\r\n"one\ttwo"\tx');
        expect(toClipboardText(["A"], [["one\r\ntwo"]])).toBe('A\r\n"one\r\ntwo"');
        expect(toClipboardText(["A"], [['27" monitor']])).toBe('A\r\n"27"" monitor"');
        expect(toClipboardText(['Say "hi"', "B"], [])).toBe('"Say ""hi"""\tB');
        expect(toClipboardText(["A"], [[" 1,234.50"]])).toBe("A\r\n 1,234.50");
    });
});

describe("rawCellText", () => {
    it("writes each kind of value as Excel reads it back", () => {
        // Numbers without thousands separators, dates as ISO dates with a time only when there is one.
        expect(rawCellText(4812300)).toBe("4812300");
        expect(rawCellText(0.312)).toBe("0.312");
        expect(rawCellText("2026-03-09T00:00:00")).toBe("2026-03-09");
        expect(rawCellText("2026-03-09T14:05:07")).toBe("2026-03-09 14:05:07");
        expect(rawCellText(true)).toBe("TRUE");
        expect(rawCellText("Electronics")).toBe("Electronics");
        expect(rawCellText(null)).toBe("");
        expect(rawCellText(undefined)).toBe("");
    });

    it("marks text that Excel would run as a formula", () => {
        expect(rawCellText('=HYPERLINK("https://example.com/?"&B2,"Open")')).toBe(`'=HYPERLINK("https://example.com/?"&B2,"Open")`);
        expect(rawCellText("+44 20 7946 0000")).toBe("'+44 20 7946 0000");
        expect(rawCellText("-1+cmd|' /C calc'!A0")).toBe("'-1+cmd|' /C calc'!A0");
        expect(rawCellText("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
        expect(rawCellText("\tx")).toBe("'\tx");
    });

    it("leaves negative numbers, numeric text and other text alone", () => {
        expect(rawCellText(-1234.5)).toBe("-1234.5");
        expect(rawCellText("-12.50")).toBe("-12.50");
        expect(rawCellText("+3")).toBe("+3");
        expect(rawCellText("-1e-7")).toBe("-1e-7");
        expect(rawCellText("Total = Sales")).toBe("Total = Sales");
    });
});
