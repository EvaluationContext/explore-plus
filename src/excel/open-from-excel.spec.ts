import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { BuilderState } from "@/builder/types";
import { fixtureModels } from "@/model/registry";
import { encodeBuilderComment } from "./builder-comment";
import { MAX_OPEN_FILE_BYTES, openFromFile, openFromOdc, openFromXlsx } from "./open-from-excel";

const model = fixtureModels[0];
const UNREGISTERED_ID = "bbbbbbbb-9999-4000-8000-000000000009";

const builder: BuilderState = {
    items: [
        { kind: "column", table: "Product", name: "Category" },
        { kind: "measure", name: "Total Sales" },
    ],
    filters: [{ table: "Date", column: "Year", operator: "in", values: [2025, 2026] }],
    measures: [],
    sort: [{ item: { kind: "measure", name: "Total Sales" }, direction: "desc" }],
};

const DAX = `EVALUATE
SUMMARIZECOLUMNS (
    'Product'[Category],
    FILTER ( ALL ( 'Product'[Unit Cost] ), 'Product'[Unit Cost] > 10 && 'Product'[Unit Cost] < 500 ),
    "Total Sales", [Total Sales]
)
ORDER BY [Total Sales] DESC`;

const connectionString = (modelId: string) =>
    `Provider=MSOLAP.8;Integrated Security=ClaimsToken;Persist Security Info=True;Initial Catalog=sobe_wowvirtualserver-${modelId};Data Source=pbiazure://api.powerbi.com;MDX Compatibility=1`;

/** Escapes text the way Excel writes it into an attribute of `xl/connections.xml`. */
function excelAttribute(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/\r/g, "_x000d_")
        .replace(/\n/g, "_x000a_")
        .replace(/\t/g, "_x0009_");
}

interface Connection {
    readonly modelId: string;
    readonly command: string;
}

function connectionsXml(connections: readonly Connection[]): string {
    const entries = connections.map(
        (c, i) =>
            `<connection id="${i + 1}" odcFile="C:\\Users\\me\\q.odc" keepAlive="1" name="Query ${i + 1}" type="5" refreshedVersion="8" background="1">` +
            `<dbPr connection="${excelAttribute(connectionString(c.modelId))}" command="${excelAttribute(c.command)}" commandType="4"/></connection>`,
    );
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<connections xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${entries.join("")}</connections>`;
}

function xlsx(files: Record<string, string>): Uint8Array {
    return zipSync({
        "[Content_Types].xml": strToU8("<Types/>"),
        "xl/workbook.xml": strToU8("<workbook/>"),
        ...Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])),
    });
}

const workbookWith = (...connections: Connection[]) => xlsx({ "xl/connections.xml": connectionsXml(connections) });

const odcText = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A connection file in the shape Excel writes when a workbook's connection is exported. */
function odc(modelId: string, command: string, commandType = "Default"): string {
    return (
        `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns="http://www.w3.org/TR/REC-html40"><head><meta name=ProgId content=ODC.Database>` +
        `<xml id=msodc><odc:OfficeDataConnection xmlns:odc="urn:schemas-microsoft-com:office:odc"><odc:Connection odc:Type="OLEDB">` +
        `<odc:ConnectionString>${odcText(connectionString(modelId))}</odc:ConnectionString><odc:CommandType>${commandType}</odc:CommandType>` +
        `<odc:CommandText>${odcText(command)}</odc:CommandText></odc:Connection></odc:OfficeDataConnection></xml></head></html>`
    );
}

/** The app's query as it sits in a connection: the builder comment, then the DAX. */
const linkedCommand = (state: BuilderState | null) => `${encodeBuilderComment(state)}\n${DAX}`;

describe("openFromOdc", () => {
    it("opens the app's query from a connection file with its DAX and builder state, or as DAX only for a hand-written query", () => {
        expect(openFromOdc(odc(model.modelId, linkedCommand(builder)), fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder });
        expect(openFromOdc(odc(model.modelId, linkedCommand(null)), fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder: null });
    });

    it("matches the model ID whatever its case", () => {
        expect(openFromOdc(odc(model.modelId.toUpperCase(), DAX), fixtureModels)).toMatchObject({ status: "ok", model });
    });

    it("reports a model that is not registered", () => {
        expect(openFromOdc(odc(UNREGISTERED_ID, DAX), fixtureModels)).toEqual({ status: "unregisteredModel", modelId: UNREGISTERED_ID });
        expect(openFromOdc(odc(model.modelId, DAX), [])).toEqual({ status: "unregisteredModel", modelId: model.modelId });
    });

    it("finds no query in a connection file to the model's cube", () => {
        expect(openFromOdc(odc(model.modelId, "Model", "Cube"), fixtureModels)).toEqual({ status: "noQuery" });
    });

    it("finds no query when the command is not DAX, or the text is not a connection file", () => {
        expect(openFromOdc(odc(model.modelId, "SELECT * FROM Sales"), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromOdc("<html><body>hello</body></html>", fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromOdc("", fixtureModels)).toEqual({ status: "noQuery" });
    });
});

describe("openFromXlsx", () => {
    it("opens a DAX query the app did not write, decoding Excel's line breaks", () => {
        const command = "DEFINE\r\n\tMEASURE Sales[Big] = IF ( [Total Sales] > 1000 && [Total Sales] < 5000, \"mid\", \"other\" )\r\nEVALUATE\r\n\tROW ( \"Big\", [Big] )";
        const bytes = workbookWith({ modelId: model.modelId, command });
        // The fixture really does hold the escapes Excel writes.
        expect(connectionsXml([{ modelId: model.modelId, command }])).toContain("DEFINE_x000d__x000a__x0009_MEASURE Sales[Big] = IF ( [Total Sales] &gt; 1000 &amp;&amp; [Total Sales] &lt; 5000, &quot;mid&quot;");

        expect(openFromXlsx(bytes, fixtureModels)).toEqual({
            status: "ok",
            model,
            dax: 'DEFINE\n\tMEASURE Sales[Big] = IF ( [Total Sales] > 1000 && [Total Sales] < 5000, "mid", "other" )\nEVALUATE\n\tROW ( "Big", [Big] )',
            builder: null,
        });
    });

    it("restores the builder from the app's query as Excel saves it", () => {
        const command = `${encodeBuilderComment(builder)}\r\n${DAX.replace(/\n/g, "\r\n")}`;
        expect(openFromXlsx(workbookWith({ modelId: model.modelId, command }), fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder });
    });

    it("accepts a query that starts with comments, in any case", () => {
        const command = "-- sales check\n/* by\n   category */\n// v2\nevaluate 'Product'";
        expect(openFromXlsx(workbookWith({ modelId: model.modelId, command }), fixtureModels)).toMatchObject({ status: "ok", dax: command, builder: null });
    });

    it("skips connections that are not DAX queries and takes the first that is", () => {
        const bytes = workbookWith(
            { modelId: UNREGISTERED_ID, command: "Model" },
            { modelId: UNREGISTERED_ID, command: "SELECT * FROM [Sheet1$]" },
            { modelId: fixtureModels[2].modelId, command: "EVALUATE 'Stock'" },
            { modelId: model.modelId, command: "EVALUATE 'Product'" },
        );
        expect(openFromXlsx(bytes, fixtureModels)).toEqual({ status: "ok", model: fixtureModels[2], dax: "EVALUATE 'Stock'", builder: null });
    });

    it("keeps text that only looks like an escape when Excel has escaped its underscore", () => {
        const bytes = workbookWith({ modelId: model.modelId, command: 'EVALUATE ROW ( "a", "_x005F_x000d_" )' });
        expect(openFromXlsx(bytes, fixtureModels)).toMatchObject({ dax: 'EVALUATE ROW ( "a", "_x000d_" )' });
    });

    it("reports a model that is not registered", () => {
        const bytes = workbookWith({ modelId: UNREGISTERED_ID, command: "EVALUATE 'Product'" });
        expect(openFromXlsx(bytes, fixtureModels)).toEqual({ status: "unregisteredModel", modelId: UNREGISTERED_ID });
    });

    it("finds no query in a workbook without connections, with only a PivotTable source, or in bytes that are not a workbook", () => {
        expect(openFromXlsx(xlsx({}), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromXlsx(workbookWith({ modelId: model.modelId, command: "Model" }), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromXlsx(strToU8("this is not a zip file"), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromXlsx(new Uint8Array(), fixtureModels)).toEqual({ status: "noQuery" });
    });
});

describe("openFromFile", () => {
    const odcBytes = strToU8(odc(model.modelId, linkedCommand(builder)));
    const xlsxBytes = workbookWith({ modelId: model.modelId, command: "EVALUATE 'Product'" });

    it("reads an .odc file as text and an .xlsx file as a workbook, whatever the case of the extension", () => {
        expect(openFromFile("Sales by category.odc", odcBytes, fixtureModels)).toEqual({ status: "ok", model, dax: DAX, builder });
        expect(openFromFile("PIVOT.ODC", strToU8(odc(model.modelId, "Model", "Cube")), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromFile("Book1.XLSX", xlsxBytes, fixtureModels)).toEqual({ status: "ok", model, dax: "EVALUATE 'Product'", builder: null });
    });

    it("finds no query in any other kind of file", () => {
        expect(openFromFile("query.dax", strToU8(DAX), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromFile("Book1.xls", xlsxBytes, fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromFile("connection.odc.txt", odcBytes, fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromFile("odc", odcBytes, fixtureModels)).toEqual({ status: "noQuery" });
    });

    it("does not unpack or search a file far larger than a real one", () => {
        const padding = " ".repeat(1024 * 1024);
        // A connection file padded past the limit, as text and as a file.
        expect(openFromOdc(odc(model.modelId, DAX) + padding, fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromFile("big.odc", strToU8(odc(model.modelId, DAX) + padding), fixtureModels)).toEqual({ status: "noQuery" });
        // A workbook whose list of connections declares more than the limit.
        const connections = connectionsXml([{ modelId: model.modelId, command: "EVALUATE 'Product'" }]) + padding;
        expect(openFromXlsx(xlsx({ "xl/connections.xml": connections }), fixtureModels)).toEqual({ status: "noQuery" });
        expect(openFromFile("huge.xlsx", new Uint8Array(MAX_OPEN_FILE_BYTES + 1), fixtureModels)).toEqual({ status: "noQuery" });
    });
});
