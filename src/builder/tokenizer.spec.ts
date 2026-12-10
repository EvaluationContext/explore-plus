import { describe, expect, it } from "vitest";
import { columnRef, measureRef, normalizeDax, quoteTable, stringLiteral, tokenize, unquote } from "./tokenizer";

function kinds(text: string): string[] {
    return tokenize(text).map((token) => `${token.kind}:${token.text}`);
}

describe("tokenize", () => {
    it("splits an expression into tokens that carry their text and offset", () => {
        expect(tokenize("SUM ( Sales[Quantity] )")).toEqual([
            { kind: "identifier", text: "SUM", start: 0 },
            { kind: "whitespace", text: " ", start: 3 },
            { kind: "punctuation", text: "(", start: 4 },
            { kind: "whitespace", text: " ", start: 5 },
            { kind: "identifier", text: "Sales", start: 6 },
            { kind: "bracketed", text: "[Quantity]", start: 11 },
            { kind: "whitespace", text: " ", start: 21 },
            { kind: "punctuation", text: ")", start: 22 },
        ]);
    });

    it("loses nothing: the tokens joined are the text", () => {
        const text = `DEFINE /* a */ MEASURE 'Cost Centre'[Net "Plan"] = 1.5e3 -- done\r\nEVALUATE { "it's" & "x""y" } // end`;
        expect(
            tokenize(text)
                .map((token) => token.text)
                .join(""),
        ).toBe(text);
    });

    it("reads both kinds of line comment up to the end of the line", () => {
        expect(kinds("1 // one\n2 -- two\r\n3")).toEqual([
            "number:1",
            "whitespace: ",
            "lineComment:// one",
            "whitespace:\n",
            "number:2",
            "whitespace: ",
            "lineComment:-- two",
            "whitespace:\r\n",
            "number:3",
        ]);
    });

    it("reads a block comment across lines", () => {
        expect(kinds("/* [A]\n \"x\" */[B]")).toEqual(['blockComment:/* [A]\n "x" */', "bracketed:[B]"]);
    });

    it("keeps escaped delimiters inside strings, quoted names and bracketed names", () => {
        expect(kinds(`"say ""hi"" // no" 'Buyer''s [Notes]'[Budget [GBP]]]`)).toEqual([
            `string:"say ""hi"" // no"`,
            "whitespace: ",
            "quotedName:'Buyer''s [Notes]'",
            "bracketed:[Budget [GBP]]]",
        ]);
    });

    it("reads numbers, names with dots and multi-character operators", () => {
        expect(kinds("STDEV.P(x1)>=.5&&y<>1e-3||z<=2.")).toEqual([
            "identifier:STDEV.P",
            "punctuation:(",
            "identifier:x1",
            "punctuation:)",
            "punctuation:>=",
            "number:.5",
            "punctuation:&&",
            "identifier:y",
            "punctuation:<>",
            "number:1e-3",
            "punctuation:||",
            "identifier:z",
            "punctuation:<=",
            "number:2.",
        ]);
    });

    it("runs an unterminated string, name or comment to the end of the text", () => {
        expect(kinds(`1 + "abc [X]`)).toEqual(["number:1", "whitespace: ", "punctuation:+", "whitespace: ", 'string:"abc [X]']);
        expect(kinds("[abc")).toEqual(["bracketed:[abc"]);
        expect(kinds("/* abc")).toEqual(["blockComment:/* abc"]);
    });
});

describe("unquote", () => {
    it("gives the content of strings and names with escapes undone", () => {
        const [text, , table, column] = tokenize(`"x""y" 'Buyer''s Notes'[Budget [GBP]]]`);
        expect(unquote(text)).toBe('x"y');
        expect(unquote(table)).toBe("Buyer's Notes");
        expect(unquote(column)).toBe("Budget [GBP]");
    });

    it("gives null for unterminated tokens and for other kinds", () => {
        expect(unquote(tokenize(`"abc""`)[0])).toBeNull();
        expect(unquote(tokenize("[abc")[0])).toBeNull();
        expect(unquote(tokenize("Sales")[0])).toBeNull();
    });
});

describe("normalizeDax", () => {
    it("ignores whitespace and comments", () => {
        const formatted = "EVALUATE\n    SUMMARIZECOLUMNS (\n        'Date'[Year], -- the year\n        \"Total Sales\", [Total Sales]\n    )";
        const compact = "/* q1 */ EVALUATE SUMMARIZECOLUMNS('Date'[Year],\"Total Sales\",[Total Sales]) // end";
        expect(normalizeDax(formatted)).toBe(normalizeDax(compact));
        expect(normalizeDax(compact)).toBe(`EVALUATE SUMMARIZECOLUMNS ( 'Date' [Year] , "Total Sales" , [Total Sales] )`);
    });

    it("keeps the exact content of strings, quoted names and bracketed names", () => {
        expect(normalizeDax(`"a  b"`)).not.toBe(normalizeDax(`"a b"`));
        expect(normalizeDax("'Cost  Centre'[Name]")).not.toBe(normalizeDax("'Cost Centre'[Name]"));
        expect(normalizeDax("[Total  Sales]")).not.toBe(normalizeDax("[Total Sales]"));
        expect(normalizeDax(`"a // b"   &   "c"`)).toBe(`"a // b" & "c"`);
    });
});

describe("quoting", () => {
    it("always quotes the table, and doubles the closing delimiter inside each kind of name and literal", () => {
        expect(quoteTable("Buyer's Notes")).toBe("'Buyer''s Notes'");
        // Date is a reserved word, so a table is quoted whether or not its name needs it.
        expect(columnRef("Date", "Year")).toBe("'Date'[Year]");
        expect(columnRef("Cost Centre", "Budget [GBP]")).toBe("'Cost Centre'[Budget [GBP]]]");
        expect(measureRef("Net [GBP]")).toBe("[Net [GBP]]]");
        expect(stringLiteral('14" screen')).toBe('"14"" screen"');
    });

    it("writes references the tokenizer reads back", () => {
        const [table, column] = tokenize(columnRef("Buyer's Notes", "Budget [GBP]"));
        expect([unquote(table), unquote(column)]).toEqual(["Buyer's Notes", "Budget [GBP]"]);
    });
});
