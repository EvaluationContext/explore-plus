import { describe, expect, it } from "vitest";
import type { BuilderState } from "@/builder/types";
import { decodeBuilderComment, encodeBuilderComment } from "./builder-comment";

const builder: BuilderState = {
    items: [
        { kind: "column", table: "Date", name: "Year" },
        { kind: "measure", name: "Total Sales" },
    ],
    filters: [{ table: "Product", column: "Category", operator: "in", values: ["Électronique", "Toys & Games"] }],
    measures: [{ table: "Sales", name: "Margin £", expression: "[Total Sales] - [Total Cost]", kind: "new" }],
    sort: [{ item: { kind: "measure", name: "Total Sales" }, direction: "desc" }],
};

describe("builder comment", () => {
    it("round-trips builder state, including non-ASCII text", () => {
        const comment = encodeBuilderComment(builder);
        expect(comment).toMatch(/^\/\* explore\+: [A-Za-z0-9+/]+=* \*\/$/);
        expect(decodeBuilderComment(`${comment}\nEVALUATE 'Product'`)).toEqual({ dax: "EVALUATE 'Product'", builder, hadComment: true });
    });

    it("records a DAX-only query as none", () => {
        expect(encodeBuilderComment(null)).toBe("/* explore+: none */");
        expect(decodeBuilderComment("/* explore+: none */\nEVALUATE 'Product'")).toEqual({ dax: "EVALUATE 'Product'", builder: null, hadComment: true });
    });

    it("is still a comment, and still read, once Excel has put the command on one line", () => {
        // Edited from the table, Excel writes a space for each half of a line break.
        const flattened = `${encodeBuilderComment(builder)}  EVALUATE  SUMMARIZECOLUMNS (      'Product'[Category]  )`;
        expect(decodeBuilderComment(flattened)).toEqual({ dax: "EVALUATE  SUMMARIZECOLUMNS (      'Product'[Category]  )", builder, hadComment: true });
    });

    it("reads the line comment that versions up to 0.2.0 wrote, on its own line or put on one line by Excel", () => {
        const payload = encodeBuilderComment(builder).slice("/* explore+: ".length, -" */".length);
        expect(decodeBuilderComment(`// explore+: ${payload}\nEVALUATE 'Product'`)).toEqual({ dax: "EVALUATE 'Product'", builder, hadComment: true });
        expect(decodeBuilderComment("// explore+: none\r\nEVALUATE 'Product'")).toEqual({ dax: "EVALUATE 'Product'", builder: null, hadComment: true });
        expect(decodeBuilderComment(`// explore+: ${payload}  EVALUATE  'Product'`)).toEqual({ dax: "EVALUATE  'Product'", builder, hadComment: true });
        expect(decodeBuilderComment("// explore+: none  define  MEASURE Sales[M] = 1  EVALUATE  'Product'")).toMatchObject({ dax: "define  MEASURE Sales[M] = 1  EVALUATE  'Product'", hadComment: true });
    });

    it("returns the text unchanged when there is no comment", () => {
        const dax = "// my own note\nEVALUATE 'Product'";
        expect(decodeBuilderComment(dax)).toEqual({ dax, builder: null, hadComment: false });
        expect(decodeBuilderComment("")).toEqual({ dax: "", builder: null, hadComment: false });
    });

    it("strips a comment that ends with a Windows line break", () => {
        const decoded = decodeBuilderComment(`${encodeBuilderComment(builder)}\r\nEVALUATE 'Product'\r\nORDER BY 1`);
        expect(decoded.dax).toBe("EVALUATE 'Product'\r\nORDER BY 1");
        expect(decoded.builder).toEqual(builder);
    });

    it("only reads the comment on the first line", () => {
        const dax = `EVALUATE 'Product'\n${encodeBuilderComment(builder)}`;
        expect(decodeBuilderComment(dax)).toEqual({ dax, builder: null, hadComment: false });
    });

    it("strips a malformed payload without throwing, and restores no builder", () => {
        const payloads = [
            "not base64 !!!",
            btoa("{ not json"),
            btoa(JSON.stringify({ items: [] })),
            btoa(JSON.stringify({ items: [null], filters: [], measures: [], sort: [] })),
            btoa(JSON.stringify({ ...builder, filters: [{ table: "Product", column: "Category", operator: "matches", values: [] }] })),
            btoa(JSON.stringify("text")),
            btoa("\xff\xfe"),
            "",
        ];
        for (const payload of payloads) {
            expect(decodeBuilderComment(`/* explore+: ${payload} */\nEVALUATE 'Product'`)).toEqual({ dax: "EVALUATE 'Product'", builder: null, hadComment: true });
            expect(decodeBuilderComment(`// explore+: ${payload}\nEVALUATE 'Product'`)).toEqual({ dax: "EVALUATE 'Product'", builder: null, hadComment: true });
        }
    });
});
