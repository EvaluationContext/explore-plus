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

describe("linkedWorkbook for Excel's Power BI pane", () => {
    const fields = [
        { EntityName: "Product", PropertyName: "Category", Aggregate: "None" },
        { EntityName: "Sales", PropertyName: "Total <Sales> & Co", Aggregate: "None", HideTotal: false },
    ] as const;
    const GUID = "[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}";

    it("carries the two parts the pane writes, each with its schema, and ties the table to them by its id", () => {
        const workbook = linkedWorkbook(model, "By category", DAX, builder, fields);
        const files = parts(workbook);

        const tableUid = new RegExp(`<table [^>]*mc:Ignorable="xr"[^>]* xr:uid="(\\{${GUID}\\})"`).exec(files["xl/tables/table1.xml"])?.[1];
        expect(tableUid).toBeDefined();

        expect(files["customXml/item1.xml"]).toMatch(new RegExp(`^<ConnectedDatasets xmlns="http://schemas.microsoft.com/office/powerbi/connected-datasets" workbookGuid="${GUID}" schemaVersion="1"/>$`));
        const liveTable = new DOMParser().parseFromString(files["customXml/item2.xml"], "application/xml").getElementsByTagName("LiveTable")[0];
        expect(liveTable.getAttribute("modelGuid")).toBe(model.modelId);
        expect(liveTable.getAttribute("modelDisplayName")).toBe(model.name);
        expect(liveTable.getAttribute("tableId")).toBe(tableUid);
        // The fields as given, and the command the connection holds.
        const command = connection(workbook).getAttribute("command")!.replace(/_x000d__x000a_/g, "\r\n").replace(/_x0009_/g, "\t").replace(/_x005F_/g, "_");
        expect(JSON.parse(liveTable.textContent ?? "")).toEqual({ version: 1, dataSummarizationType: "Summarized", selectedFields: fields, filters: [], lastSuccessfulDax: command });

        expect(files["customXml/itemProps1.xml"]).toContain('<ds:schemaRef ds:uri="http://schemas.microsoft.com/office/powerbi/connected-datasets"/>');
        expect(files["customXml/itemProps2.xml"]).toContain('<ds:schemaRef ds:uri="http://schemas.microsoft.com/office/powerbi/live-tables"/>');
        expect(files["[Content_Types].xml"]).toContain('<Override PartName="/customXml/itemProps2.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>');
        expect(files["[Content_Types].xml"]).not.toContain('PartName="/customXml/item2.xml"');
        expect(files["xl/_rels/workbook.xml.rels"]).toContain('relationships/customXml" Target="../customXml/item2.xml"');
        expect(files["customXml/_rels/item2.xml.rels"]).toContain('relationships/customXmlProps" Target="itemProps2.xml"');

        // The query still opens in the app as it did.
        expect(openFromXlsx(workbook, fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder });
    });

    it("carries none of them for a query the pane is not told about", () => {
        const files = parts(linkedWorkbook(model, "By category", DAX, builder));
        expect(Object.keys(files).filter((path) => path.startsWith("customXml/"))).toEqual([]);
        expect(files["xl/tables/table1.xml"]).not.toContain("xr:uid");
        expect(files["xl/_rels/workbook.xml.rels"]).not.toContain("customXml");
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
        const fields = [{ EntityName: `P&L "<draft>"`, PropertyName: "Budget <£>", Aggregate: "None" }] as const;
        for (const workbook of [linkedWorkbook(awkward, `P&L <draft> "v2"`, DAX, builder), linkedWorkbook(awkward, `P&L <draft> "v2"`, DAX, builder, fields), pivotWorkbook(awkward)]) {
            for (const [path, text] of Object.entries(parts(workbook))) {
                const parsed = new DOMParser().parseFromString(text, "application/xml");
                expect(parsed.querySelector("parsererror"), path).toBeNull();
            }
        }
    });
});
