import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { BuilderState } from "@/builder/types";
import { fixtureModels } from "@/model/registry";
import { linkedWorkbook, pivotWorkbook } from "./connected-workbook";
import { openFromXlsx } from "./open-from-excel";

const model = fixtureModels[0];

const builder: BuilderState = {
    items: [
        { kind: "column", table: "Product", name: "Category" },
        { kind: "measure", name: "Total Sales" },
    ],
    filters: [{ table: "Product", column: "Category", operator: "in", values: ["Électronique", "Toys & Games"] }],
    measures: [],
    sort: [],
};

/** Everything that is awkward inside a workbook: quotes, angle brackets, a tab, and text that looks like one of Excel's own escapes. */
const DAX = `EVALUATE
FILTER (
\t'Product',
    'Product'[Unit Cost] > 10 && 'Product'[Unit Cost] < 500 && 'Product'[Brand] <> "a_x000d_b"
)`;

/** The connection string exactly as Power BI's Analyze in Excel writes it, which is the form Excel is known to accept. */
const analyzeInExcelConnection = (modelId: string) =>
    "Provider=MSOLAP;Integrated Security=ClaimsToken;Identity Provider=https://login.microsoftonline.com/common, https://analysis.windows.net/powerbi/api, 929d0ec0-7a41-4b1e-bc7c-b754a28bddcc;" +
    `Persist Security Info=True;Data Source=pbiazure://api.powerbi.com;Initial Catalog=${modelId};` +
    "MDX Compatibility= 1; MDX Missing Member Mode= Error; Safety Options= 2; Update Isolation Level= 2;Locale Identifier=1033;";

function parts(workbook: Uint8Array): Record<string, string> {
    return Object.fromEntries(Object.entries(unzipSync(workbook)).map(([path, bytes]) => [path, strFromU8(bytes)]));
}

function connection(workbook: Uint8Array): Element {
    return new DOMParser().parseFromString(parts(workbook)["xl/connections.xml"], "application/xml").getElementsByTagName("dbPr")[0];
}

describe("linkedWorkbook", () => {
    it("is read back by Open from Excel with the same model, query and builder state", () => {
        expect(openFromXlsx(linkedWorkbook(model, "Margin by category", DAX, builder), fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder });
        expect(openFromXlsx(linkedWorkbook(model, "Ad hoc", DAX, null), fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder: null });
    });

    it("connects as Analyze in Excel does, with the query as a command handed to the model unchanged", () => {
        const dbPr = connection(linkedWorkbook(model, "Margin by category", DAX, null));
        expect(dbPr.getAttribute("connection")).toBe(analyzeInExcelConnection(model.modelId));
        expect(dbPr.getAttribute("commandType")).toBe("4");
    });

    it("binds a table on the sheet to that connection, with the hidden name Excel refuses the workbook without", () => {
        const files = parts(linkedWorkbook(model, "Bob's P&L: v2", DAX, null));
        expect(files["xl/tables/table1.xml"]).toContain('tableType="queryTable"');
        expect(files["xl/queryTables/queryTable1.xml"]).toContain('connectionId="1"');
        // Loads when the workbook opens, in the foreground as a table from Excel's own Power BI pane does.
        expect(files["xl/queryTables/queryTable1.xml"]).toContain('backgroundRefresh="0" refreshOnLoad="1"');
        expect(files["xl/connections.xml"]).not.toContain("background=");
        // The sheet is named after the query, and the name's range quotes it as a formula has to.
        expect(files["xl/workbook.xml"]).toContain('<sheet name="Bob\'s P&amp;L  v2"');
        expect(files["xl/workbook.xml"]).toContain("<definedName name=\"ExternalData_1\" localSheetId=\"0\" hidden=\"1\">'Bob''s P&amp;L  v2'!$A$1:$A$2</definedName>");
    });
});

describe("pivotWorkbook", () => {
    it("connects to the model's cube as Analyze in Excel does, with no query", () => {
        const workbook = pivotWorkbook(model);
        const dbPr = connection(workbook);
        expect(dbPr.getAttribute("connection")).toBe(analyzeInExcelConnection(model.modelId));
        expect(dbPr.getAttribute("command")).toBe("Model");
        expect(dbPr.getAttribute("commandType")).toBe("1");
        expect(openFromXlsx(workbook, fixtureModels)).toEqual({ status: "noQuery" });
    });
});

describe("both workbooks", () => {
    it("are well-formed XML in every part, whatever the names hold", () => {
        const awkward = { ...model, name: `Finance <P&L> "2026"` };
        for (const workbook of [linkedWorkbook(awkward, `P&L <draft> "v2"`, DAX, builder), pivotWorkbook(awkward)]) {
            for (const [path, text] of Object.entries(parts(workbook))) {
                const parsed = new DOMParser().parseFromString(text, "application/xml");
                expect(parsed.querySelector("parsererror"), path).toBeNull();
            }
        }
    });
});
