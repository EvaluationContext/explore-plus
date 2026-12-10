import { describe, expect, it } from "vitest";
import type { ModelColumn, ModelMeasure, ModelMetadata } from "@/model/types";
import { completionContext, describeMeasure, measureAt, suggest } from "./completion";

function column(table: string, name: string): ModelColumn {
    return { table, name, dataType: "string", isHidden: false };
}

function measure(table: string, name: string, expression?: string, formatString?: string): ModelMeasure {
    return { table, name, dataType: "decimal", expression, formatString, isHidden: false };
}

const metadata: ModelMetadata = {
    definitionsReadable: true,
    relationships: [],
    tables: [
        {
            name: "Sales",
            isHidden: false,
            columns: [column("Sales", "Quantity")],
            measures: [measure("Sales", "Total Sales", "SUMX ( Sales, Sales[Quantity] )", "#,0"), measure("Sales", "Total Cost"), measure("Sales", "Net [adj]")],
        },
        { name: "Product", isHidden: false, columns: [column("Product", "Category"), column("Product", "Unit Cost"), column("Product", "Total Sales")], measures: [] },
        { name: "Mike's Stores", isHidden: false, columns: [column("Mike's Stores", "Region")], measures: [] },
    ],
};

function labels(textBefore: string, textAfter = "", model: ModelMetadata | null = metadata): string[] {
    return suggest(textBefore, textAfter, model).items.map((item) => item.label);
}

function item(textBefore: string, label: string, kind?: string) {
    const found = suggest(textBefore, "", metadata).items.find((candidate) => candidate.label === label && (!kind || candidate.kind === kind));
    if (!found) throw new Error(`No suggestion '${label}' after '${textBefore}'.`);
    return found;
}

describe("completionContext", () => {
    it("recognises a quoted or plain table before an open bracket", () => {
        expect(completionContext("EVALUATE VALUES ( 'Product'[Cat")).toEqual({ kind: "members", table: "Product", from: 27 });
        expect(completionContext("SUM ( Sales[")).toEqual({ kind: "members", table: "Sales", from: 11 });
        expect(completionContext("'Mike''s Stores'[")).toEqual({ kind: "members", table: "Mike's Stores", from: 16 });
        expect(completionContext("Sales [Qu")).toMatchObject({ kind: "members", table: "Sales" });
    });

    it("treats a bracket with nothing before it as a measure or column reference", () => {
        expect(completionContext("[Tot")).toEqual({ kind: "bracket", from: 0 });
        expect(completionContext('"Sales", [Total S')).toEqual({ kind: "bracket", from: 9 });
        expect(completionContext("DIVIDE ( [")).toEqual({ kind: "bracket", from: 9 });
    });

    it("starts a new reference after a closed one", () => {
        expect(completionContext("[Total Sales]")).toEqual({ kind: "general", from: 13 });
        expect(completionContext("[Total Sales] - [")).toEqual({ kind: "bracket", from: 16 });
    });

    it("gives the start of the word being typed", () => {
        expect(completionContext("EVALUATE SUMM")).toEqual({ kind: "general", from: 9 });
        expect(completionContext("STDEV.")).toEqual({ kind: "general", from: 0 });
        expect(completionContext("EVALUATE ")).toEqual({ kind: "general", from: 9 });
        expect(completionContext("")).toEqual({ kind: "general", from: 0 });
    });

    it("recognises an unclosed quoted table name", () => {
        expect(completionContext("EVALUATE 'Pro")).toEqual({ kind: "tableName", from: 9 });
    });

    it("offers nothing inside strings and comments", () => {
        expect(completionContext('"Total [')).toEqual({ kind: "none" });
        expect(completionContext("EVALUATE // [Tot")).toEqual({ kind: "none" });
        expect(completionContext("-- SUM")).toEqual({ kind: "none" });
        expect(completionContext("/* [Tot")).toEqual({ kind: "none" });
        expect(completionContext("/*/")).toEqual({ kind: "none" });
        expect(completionContext("/* done */ SU")).toEqual({ kind: "general", from: 11 });
        expect(completionContext("// done\nSU")).toEqual({ kind: "general", from: 8 });
    });

    it("does not read an unclosed bracket on an earlier line as a name still being typed", () => {
        expect(completionContext("x = [oops\nEVAL")).toMatchObject({ kind: "general" });
    });
});

describe("suggest", () => {
    it("offers only the table's columns and measures after 'Table'[", () => {
        expect(labels("'Product'[")).toEqual(["Category", "Unit Cost", "Total Sales"]);
        expect(labels("Sales[")).toEqual(["Total Sales", "Total Cost", "Net [adj]", "Quantity"]);
        expect(labels("sales[")).toEqual(labels("Sales["));
    });

    it("inserts a bracketed name after a table, replacing the bracket already typed", () => {
        const result = suggest("'Product'[Un", "]", metadata);
        expect(result.from).toBe(9);
        expect(result.consumeAfter).toBe(1);
        expect(result.items.find((candidate) => candidate.label === "Unit Cost")).toMatchObject({ kind: "column", insertText: "[Unit Cost]", filterText: "[Unit Cost]" });
    });

    it("offers measures and columns after a bare bracket, with columns fully qualified", () => {
        expect(labels("[")).toEqual(["Total Sales", "Total Cost", "Net [adj]", "Quantity", "Category", "Unit Cost", "Total Sales", "Region"]);
        expect(item("[Tot", "Total Sales", "measure")).toMatchObject({ insertText: "[Total Sales]", filterText: "[Total Sales]" });
        expect(item("[Uni", "Unit Cost")).toMatchObject({ insertText: "'Product'[Unit Cost]", filterText: "[Unit Cost]" });
        expect(item("[Reg", "Region")).toMatchObject({ insertText: "'Mike''s Stores'[Region]" });
    });

    it("escapes a closing bracket in a name", () => {
        expect(item("[Net", "Net [adj]")).toMatchObject({ insertText: "[Net [adj]]]" });
    });

    it("only swallows a closing bracket or quote that is directly after the cursor", () => {
        expect(suggest("[Tot", "", metadata).consumeAfter).toBe(0);
        expect(suggest("[Tot", " ]", metadata).consumeAfter).toBe(0);
        expect(suggest("'Pro", "'", metadata)).toMatchObject({ from: 0, consumeAfter: 1 });
    });

    it("falls back to every measure and column when the word before the bracket is not a table", () => {
        expect(labels("RETURN [")).toEqual(labels("["));
    });

    it("offers tables, measures, functions and keywords elsewhere, and no columns", () => {
        const all = suggest("EVALUATE ", "", metadata).items;
        expect(all.filter((candidate) => candidate.kind === "table").map((candidate) => candidate.insertText)).toEqual(["'Sales'", "'Product'", "'Mike''s Stores'"]);
        expect(all.filter((candidate) => candidate.kind === "measure").map((candidate) => candidate.insertText)).toEqual(["[Total Sales]", "[Total Cost]", "[Net [adj]]]"]);
        expect(all.some((candidate) => candidate.kind === "column")).toBe(false);
        expect(all.find((candidate) => candidate.label === "SUMMARIZECOLUMNS")).toMatchObject({ kind: "function", snippet: true, insertText: "SUMMARIZECOLUMNS ( $0 )" });
        expect(all.find((candidate) => candidate.label === "TODAY")).toMatchObject({ insertText: "TODAY ()" });
        expect(all.find((candidate) => candidate.label === "ORDER BY")).toMatchObject({ kind: "keyword", insertText: "ORDER BY" });
    });

    it("matches a measure by its name where no bracket has been typed", () => {
        expect(item("EVALUATE Tot", "Total Sales", "measure")).toMatchObject({ filterText: "Total Sales", insertText: "[Total Sales]" });
        expect(suggest("EVALUATE Tot", "", metadata).from).toBe(9);
    });

    it("shows a measure's table, and its expression when it is readable", () => {
        const withExpression = item("[", "Total Sales", "measure");
        expect(withExpression.description).toBe("Sales");
        expect(withExpression.detail).toBe("Measure in Sales");
        expect(withExpression.documentation).toContain("SUMX ( Sales, Sales[Quantity] )");
        expect(withExpression.documentation).toContain("#,0");
        expect(item("[", "Total Cost").documentation).toBeUndefined();
    });

    it("offers quoted table names inside an open quote", () => {
        const result = suggest("EVALUATE 'Pro", "'", metadata);
        expect(result.items.map((candidate) => candidate.insertText)).toEqual(["'Sales'", "'Product'", "'Mike''s Stores'"]);
        expect(result.items[1].filterText).toBe("'Product'");
    });

    it("still offers functions and keywords when metadata is unavailable", () => {
        const kinds = new Set(suggest("EVALUATE ", "", null).items.map((candidate) => candidate.kind));
        expect([...kinds].sort()).toEqual(["function", "keyword"]);
        expect(labels("EVALUATE SUM", "", null)).toContain("SUMX");
        expect(labels("[", "", null)).toEqual([]);
        expect(labels("'Product'[", "", null)).toEqual([]);
    });

    it("never suggests a hidden table, column or measure", () => {
        const withHidden: ModelMetadata = {
            ...metadata,
            tables: [
                { name: "Sales", isHidden: false, columns: [column("Sales", "Quantity"), { ...column("Sales", "RateKey"), isHidden: true }], measures: [measure("Sales", "Total Sales"), { ...measure("Sales", "Helper"), isHidden: true }] },
                { name: "Rates", isHidden: true, columns: [column("Rates", "Rate")], measures: [measure("Rates", "Average Rate")] },
            ],
        };
        expect(labels("Sales[", "", withHidden)).toEqual(["Total Sales", "Quantity"]);
        expect(labels("[", "", withHidden)).toEqual(["Total Sales", "Quantity"]);
        expect(suggest("EVALUATE '", "", withHidden).items.map((candidate) => candidate.label)).toEqual(["Sales"]);
        const general = suggest("EVALUATE ", "", withHidden).items.filter((candidate) => candidate.kind === "table" || candidate.kind === "measure");
        expect(general.map((candidate) => candidate.label)).toEqual(["Total Sales", "Sales"]);
    });
});

describe("measureAt", () => {
    const text = "EVALUATE ROW ( \"x\", [Total Sales] + 'Product'[Total Sales], \"[Total Cost]\", [Unknown] ) // [Total Cost]";

    it("finds the measure under the cursor and where its reference is", () => {
        const at = text.indexOf("[Total Sales]");
        expect(measureAt(text, at + 3, metadata)).toMatchObject({ start: at, end: at + 13, measure: { name: "Total Sales", table: "Sales" } });
        expect(measureAt(text, at, metadata)).not.toBeNull();
        expect(measureAt(text, at + 13, metadata)).toBeNull();
    });

    it("ignores columns, unknown names, strings and comments", () => {
        expect(measureAt(text, text.indexOf("'Product'[Total Sales]") + 12, metadata)).toBeNull();
        expect(measureAt(text, text.indexOf("[Unknown]") + 2, metadata)).toBeNull();
        expect(measureAt(text, text.indexOf('"[Total Cost]"') + 3, metadata)).toBeNull();
        expect(measureAt(text, text.lastIndexOf("[Total Cost]") + 3, metadata)).toBeNull();
        expect(measureAt(text, text.indexOf("[Total Sales]") + 3, null)).toBeNull();
    });

    it("finds a measure written with its table", () => {
        expect(measureAt("Sales[Total Cost]", 8, metadata)).toMatchObject({ measure: { name: "Total Cost" } });
    });

    it("keeps text from the model as plain text and code, whatever Markdown it holds", () => {
        const described = describeMeasure({
            name: "Sales_[x](https://example.com)",
            table: "_Measures",
            dataType: "double",
            description: "![](https://example.com/p.png) <b>and</b> a [link](https://example.com)",
            formatString: "0.0`%",
            expression: "1 // ```\n![](https://example.com/q.png)",
            isHidden: false,
        });
        expect(described[0]).toBe("**Sales\\_\\[x\\]\\(https://example\\.com\\)**, measure in \\_Measures");
        expect(described[1]).toBe("\\!\\[\\]\\(https://example\\.com/p\\.png\\) \\<b\\>and\\</b\\> a \\[link\\]\\(https://example\\.com\\)");
        expect(described[2]).toBe("Format: `` 0.0`% ``");
        // The fence is longer than the backticks inside the expression, so the expression cannot close it.
        expect(described[3]).toBe("````msdax\n1 // ```\n![](https://example.com/q.png)\n````");
    });

    it("does the same for a column's and a table's description in the suggestions", () => {
        const described: ModelMetadata = {
            definitionsReadable: true,
            relationships: [],
            tables: [{ name: "Sales", description: "See [here](https://example.com)", isHidden: false, measures: [], columns: [{ ...column("Sales", "Quantity"), description: "**Units** <b>sold</b>" }] }],
        };
        const documentation = (textBefore: string, label: string) => suggest(textBefore, "", described).items.find((candidate) => candidate.label === label)?.documentation;
        expect(documentation("EVALUATE Sal", "Sales")).toBe("See \\[here\\]\\(https://example\\.com\\)");
        expect(documentation("EVALUATE Sales[", "Quantity")).toBe("\\*\\*Units\\*\\* \\<b\\>sold\\</b\\>");
    });
});
