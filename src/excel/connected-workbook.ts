/**
 * Workbooks that hold a connection to a Power BI model, for the Linked table and PivotTable exports.
 *
 * The connection is written exactly as Power BI's own Analyze in Excel writes it, and the PivotTable
 * workbook has the same parts as the workbook that button downloads: a connection to the model's
 * cube and an empty PivotTable that fills when the workbook is opened. The Linked table workbook
 * holds a table bound to a connection whose command is the DAX, with command type Default, which
 * hands the text to the model unchanged.
 *
 * Connection files (`.odc`) were tried first and Excel refused them; see the design note.
 *
 * Checked in Excel: it opens both workbooks without repairing them and reads the query back
 * unchanged, and the owner has confirmed the exports against a model from the deployed app.
 * Everything Excel has to accept is in this module.
 */
import { strToU8, zipSync } from "fflate";
import type { BuilderState } from "@/builder/types";
import type { RegisteredModel } from "@/model/types";
import { encodeBuilderComment } from "./builder-comment";
import type { PaneField } from "./power-bi-pane";
import { safeSheetName } from "./sheet-name";

/**
 * The three parts Excel needs to sign in to Power BI: where to sign in, what for, and the id of the
 * application Excel signs in as. The id is the same in every tenant. With the third part missing,
 * Excel refuses the connection with "The Power BI identity provider property is not formatted properly".
 */
const IDENTITY_PROVIDER = "https://login.microsoftonline.com/common, https://analysis.windows.net/powerbi/api, 929d0ec0-7a41-4b1e-bc7c-b754a28bddcc";

/** The name a Power BI model's one cube goes by. */
const CUBE = "Model";

/** Excel's command types: the command names a cube, or is text handed to the model unchanged. */
const COMMAND_CUBE = 1;
const COMMAND_DEFAULT = 4;

/** The one column a linked table has until Excel has run the query, which replaces it with the query's own. */
export const PLACEHOLDER_COLUMN = "Enable content to load the query";

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_RELATIONSHIPS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const DECLARATION = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;

/** The connection string, property for property as Analyze in Excel writes it. The model is named by its id alone. */
function connectionString(modelId: string): string {
    return (
        `Provider=MSOLAP;Integrated Security=ClaimsToken;Identity Provider=${IDENTITY_PROVIDER};Persist Security Info=True;` +
        `Data Source=pbiazure://api.powerbi.com;Initial Catalog=${modelId};` +
        `MDX Compatibility= 1; MDX Missing Member Mode= Error; Safety Options= 2; Update Isolation Level= 2;Locale Identifier=1033;`
    );
}

/**
 * Text for an attribute, escaped the way Excel does it: a character an attribute cannot hold, such
 * as a line break, is written `_xHHHH_`, and text that already looks like that has its underscore escaped.
 */
function attribute(text: string): string {
    return (
        text
            .replace(/_(?=x[0-9a-fA-F]{4}_)/g, "_x005F_")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            // eslint-disable-next-line no-control-regex -- control characters are exactly what has to be escaped
            .replace(/[\u0000-\u001f]/g, (ch) => `_x${ch.charCodeAt(0).toString(16).padStart(4, "0")}_`)
    );
}

/** Text between tags. Control characters, which XML cannot hold, are dropped. */
function content(text: string): string {
    // eslint-disable-next-line no-control-regex -- control characters are exactly what has to go
    return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

interface Part {
    readonly path: string;
    /** The content type's last word, e.g. `worksheet`, for a part of the spreadsheet itself. */
    readonly type?: string;
    /** The whole content type, for a part that is not the spreadsheet's own. A part with neither is plain XML. */
    readonly contentType?: string;
    readonly xml: string;
    /** The XML declaration, where it is not the spreadsheet's. */
    readonly declaration?: string;
}

interface Relationship {
    readonly type: string;
    readonly target: string;
}

function relationships(entries: readonly Relationship[]): string {
    const items = entries.map((entry, index) => `<Relationship Id="rId${index + 1}" Type="${RELATIONSHIPS}/${entry.type}" Target="${entry.target}"/>`);
    return `${DECLARATION}<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">${items.join("")}</Relationships>`;
}

/** Zips the parts with the package's own files: the list of content types and the pointer to the workbook. */
function pack(parts: readonly Part[], rels: Readonly<Record<string, readonly Relationship[]>>): Uint8Array {
    const overrides = parts
        .filter((part) => part.type !== undefined || part.contentType !== undefined)
        .map((part) => `<Override PartName="/${part.path}" ContentType="${part.contentType ?? `${CONTENT}.${part.type}+xml`}"/>`);
    const files: Record<string, Uint8Array> = {
        "[Content_Types].xml": strToU8(
            `${DECLARATION}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
                `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
                `<Default Extension="xml" ContentType="application/xml"/>${overrides.join("")}</Types>`,
        ),
        "_rels/.rels": strToU8(relationships([{ type: "officeDocument", target: "xl/workbook.xml" }])),
    };
    for (const part of parts) files[part.path] = strToU8((part.declaration ?? DECLARATION) + part.xml);
    for (const [path, entries] of Object.entries(rels)) files[path] = strToU8(relationships(entries));
    return zipSync(files);
}

const STYLES =
    `<styleSheet xmlns="${MAIN}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function workbookXml(sheetName: string, extra = ""): string {
    return `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><sheets><sheet name="${attribute(sheetName)}" sheetId="1" r:id="rId1"/></sheets>${extra}</workbook>`;
}

/** The workbook's one connection. `settings` are further attributes of the connection. */
function connectionsXml(name: string, modelId: string, command: string, commandType: number, settings: string): string {
    return (
        `<connections xmlns="${MAIN}"><connection id="1" keepAlive="1" name="${attribute(name)}" type="5" refreshedVersion="6" ${settings}>` +
        `<dbPr connection="${attribute(connectionString(modelId))}" command="${attribute(command)}" commandType="${commandType}"/>` +
        `${commandType === COMMAND_CUBE ? `<olapPr rowDrillCount="1000"/>` : ""}</connection></connections>`
    );
}

const POWER_BI = "http://schemas.microsoft.com/office/powerbi";
const CUSTOM_XML = "http://schemas.openxmlformats.org/officeDocument/2006/customXml";
const REVISION = "http://schemas.microsoft.com/office/spreadsheetml/2014/revision";

const guid = () => crypto.randomUUID();
const bracedGuid = () => `{${guid().toUpperCase()}}`;

/**
 * The two custom parts Excel's Power BI pane writes for a workbook with a connected table of its own:
 * the list of connected models, which only names the workbook, and the table itself, with its model,
 * its fields and the query it last ran. Each is plain XML with a part beside it naming its schema.
 * They are as the pane wrote them in one workbook (2026-12-15); the format is not documented.
 */
function paneParts(model: RegisteredModel, tableUid: string, fields: readonly PaneField[], command: string): Part[] {
    const rehydration = JSON.stringify({ version: 1, dataSummarizationType: "Summarized", selectedFields: fields, filters: [], lastSuccessfulDax: command });
    const items = [
        { schema: `${POWER_BI}/connected-datasets`, xml: `<ConnectedDatasets xmlns="${POWER_BI}/connected-datasets" workbookGuid="${guid()}" schemaVersion="1"/>` },
        {
            schema: `${POWER_BI}/live-tables`,
            xml:
                `<LiveTables xmlns="${POWER_BI}/live-tables" schemaVersion="1"><LiveTable modelGuid="${attribute(model.modelId)}" modelDisplayName="${attribute(model.name)}" ` +
                `tableId="${tableUid}" source="ExcelAddIn"><RehydrationParameters>${content(rehydration)}</RehydrationParameters></LiveTable></LiveTables>`,
        },
    ];
    return items.flatMap(({ schema, xml }, index): Part[] => [
        { path: `customXml/item${index + 1}.xml`, declaration: "", xml },
        {
            path: `customXml/itemProps${index + 1}.xml`,
            contentType: "application/vnd.openxmlformats-officedocument.customXmlProperties+xml",
            declaration: `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n`,
            xml: `<ds:datastoreItem ds:itemID="${bracedGuid()}" xmlns:ds="${CUSTOM_XML}"><ds:schemaRefs><ds:schemaRef ds:uri="${schema}"/></ds:schemaRefs></ds:datastoreItem>`,
        },
    ]);
}

/**
 * A workbook whose one sheet holds a table that runs `dax` against the model when it is refreshed,
 * as the person using Excel. It holds no rows: Excel loads them when the workbook is opened.
 *
 * With `pane`, the query's fields as Excel's Power BI pane describes them, the workbook also carries
 * what the pane keeps for a connected table of its own, and the table an id for the pane to know it by.
 */
export function linkedWorkbook(model: RegisteredModel, name: string, dax: string, builder: BuilderState | null, pane: readonly PaneField[] | null = null): Uint8Array {
    // Excel shows and stores a command with Windows line breaks.
    const command = `${encodeBuilderComment(builder)}\n${dax}`.replace(/\r\n?|\n/g, "\r\n");
    const column = attribute(PLACEHOLDER_COLUMN);
    const sheetName = safeSheetName(name, "Query");
    // Excel refuses a workbook whose query table has no hidden name over its range.
    const range = content(`'${sheetName.replace(/'/g, "''")}'!$A$1:$A$2`);
    const tableUid = pane ? bracedGuid() : "";
    // The id is in a namespace of a later Excel, so it is marked as one an older reader may ignore, as Excel marks it.
    const tableId = pane ? ` xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="xr" xmlns:xr="${REVISION}" xr:uid="${tableUid}"` : "";
    const custom = pane ? paneParts(model, tableUid, pane, command) : [];
    return pack(
        [
            ...custom,
            {
                path: "xl/workbook.xml",
                type: "sheet.main",
                xml: workbookXml(sheetName, `<definedNames><definedName name="ExternalData_1" localSheetId="0" hidden="1">${range}</definedName></definedNames>`),
            },
            {
                path: "xl/worksheets/sheet1.xml",
                type: "worksheet",
                xml:
                    `<worksheet xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><dimension ref="A1:A2"/><cols><col min="1" max="1" width="34" customWidth="1"/></cols>` +
                    `<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"/></sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>`,
            },
            { path: "xl/styles.xml", type: "styles", xml: STYLES },
            { path: "xl/sharedStrings.xml", type: "sharedStrings", xml: `<sst xmlns="${MAIN}" count="1" uniqueCount="1"><si><t>${content(PLACEHOLDER_COLUMN)}</t></si></sst>` },
            { path: "xl/connections.xml", type: "connections", xml: connectionsXml(name, model.modelId, command, COMMAND_DEFAULT, `saveData="1"`) },
            {
                path: "xl/tables/table1.xml",
                type: "table",
                xml:
                    `<table xmlns="${MAIN}"${tableId} id="1" name="Query" displayName="Query" ref="A1:A2" tableType="queryTable" totalsRowShown="0"><autoFilter ref="A1:A2"/>` +
                    `<tableColumns count="1"><tableColumn id="1" uniqueName="1" name="${column}" queryTableFieldId="1"/></tableColumns>` +
                    `<tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`,
            },
            {
                path: "xl/queryTables/queryTable1.xml",
                type: "queryTable",
                xml:
                    // A table is told to load when the workbook opens here; a PivotTable is told on its connection.
                    // It refreshes in the foreground, as a table from Excel's own Power BI pane does, so that Excel waits for the rows.
                    `<queryTable xmlns="${MAIN}" name="ExternalData_1" backgroundRefresh="0" refreshOnLoad="1" connectionId="1" autoFormatId="16" applyNumberFormats="0" applyBorderFormats="0" applyFontFormats="0" ` +
                    `applyPatternFormats="0" applyAlignmentFormats="0" applyWidthHeightFormats="0"><queryTableRefresh nextId="2"><queryTableFields count="1">` +
                    `<queryTableField id="1" name="${column}" tableColumnId="1"/></queryTableFields></queryTableRefresh></queryTable>`,
            },
        ],
        {
            "xl/_rels/workbook.xml.rels": [
                { type: "worksheet", target: "worksheets/sheet1.xml" },
                { type: "styles", target: "styles.xml" },
                { type: "sharedStrings", target: "sharedStrings.xml" },
                { type: "connections", target: "connections.xml" },
                ...(pane ? [1, 2].map((item) => ({ type: "customXml", target: `../customXml/item${item}.xml` })) : []),
            ],
            "xl/worksheets/_rels/sheet1.xml.rels": [{ type: "table", target: "../tables/table1.xml" }],
            "xl/tables/_rels/table1.xml.rels": [{ type: "queryTable", target: "../queryTables/queryTable1.xml" }],
            ...(pane ? Object.fromEntries([1, 2].map((item) => [`customXml/_rels/item${item}.xml.rels`, [{ type: "customXmlProps", target: `itemProps${item}.xml` }]])) : {}),
        },
    );
}

/** A workbook with an empty PivotTable on the model and no query, which Excel fills with the model's tables and measures when it is opened. */
export function pivotWorkbook(model: RegisteredModel): Uint8Array {
    return pack(
        [
            {
                path: "xl/workbook.xml",
                type: "sheet.main",
                xml: workbookXml(safeSheetName(model.name, "Model"), `<pivotCaches><pivotCache cacheId="1" r:id="rId2"/></pivotCaches>`),
            },
            { path: "xl/worksheets/sheet1.xml", type: "worksheet", xml: `<worksheet xmlns="${MAIN}"><dimension ref="A1"/><sheetData/></worksheet>` },
            { path: "xl/styles.xml", type: "styles", xml: STYLES },
            { path: "xl/connections.xml", type: "connections", xml: connectionsXml(model.name, model.modelId, CUBE, COMMAND_CUBE, `background="1" refreshOnLoad="1"`) },
            {
                path: "xl/pivotCache/pivotCacheDefinition1.xml",
                type: "pivotCacheDefinition",
                // Marked as never refreshed, with no fields: Excel reads the model's when it opens the workbook.
                xml:
                    `<pivotCacheDefinition xmlns="${MAIN}" invalid="1" saveData="0" refreshOnLoad="1" refreshedDate="0" backgroundQuery="1" createdVersion="6" refreshedVersion="6" ` +
                    `minRefreshableVersion="3" recordCount="0" supportSubquery="1" supportAdvancedDrill="1"><cacheSource type="external" connectionId="1"/><cacheFields count="0"/>` +
                    `<cacheHierarchies count="1"><cacheHierarchy uniqueName="${CUBE}" caption="${CUBE}" defaultMemberUniqueName="${CUBE}" allUniqueName="${CUBE}" dimensionUniqueName="${CUBE}" ` +
                    `displayFolder="" count="0" unbalanced="0" hidden="1"/></cacheHierarchies><kpis count="0"/><extLst>` +
                    `<ext uri="{725AE2AE-9491-48be-B2B4-4EB974FC3084}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"><x14:pivotCacheDefinition/></ext>` +
                    `<ext uri="{48A13866-0669-42A6-8768-4E36796AE8C3}" xmlns:xxpim="http://schemas.microsoft.com/office/spreadsheetml/2020/pivotNov2020"><xxpim:implicitMeasureSupport>1</xxpim:implicitMeasureSupport></ext>` +
                    `<ext uri="{F4336242-56EE-4DD3-A5F7-E900642BF6E9}" xmlns:xlpdsc="http://schemas.microsoft.com/office/spreadsheetml/2026/pivotDataSourceClean"><xlpdsc:dataSourceClean>1</xlpdsc:dataSourceClean></ext>` +
                    `</extLst></pivotCacheDefinition>`,
            },
            {
                path: "xl/pivotTables/pivotTable1.xml",
                type: "pivotTable",
                xml:
                    `<pivotTableDefinition xmlns="${MAIN}" name="PivotTable1" cacheId="1" applyNumberFormats="0" applyBorderFormats="0" applyFontFormats="0" applyPatternFormats="0" ` +
                    `applyAlignmentFormats="0" applyWidthHeightFormats="1" dataCaption="Values" updatedVersion="6" minRefreshableVersion="3" useAutoFormatting="1" itemPrintTitles="1" ` +
                    `createdVersion="6" indent="0" outline="1" outlineData="1" multipleFieldFilters="0" fieldListSortAscending="1"><location ref="A1:C18" firstHeaderRow="1" firstDataRow="1" firstDataCol="0"/>` +
                    `<pivotHierarchies count="1"><pivotHierarchy/></pivotHierarchies>` +
                    `<pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/>` +
                    `<extLst><ext uri="{747A6164-185A-40DC-8AA5-F01512510D54}" xmlns:xpdl="http://schemas.microsoft.com/office/spreadsheetml/2016/pivotdefaultlayout"><xpdl:pivotTableDefinition16/></ext></extLst>` +
                    `</pivotTableDefinition>`,
            },
        ],
        {
            "xl/_rels/workbook.xml.rels": [
                { type: "worksheet", target: "worksheets/sheet1.xml" },
                { type: "pivotCacheDefinition", target: "pivotCache/pivotCacheDefinition1.xml" },
                { type: "styles", target: "styles.xml" },
                { type: "connections", target: "connections.xml" },
            ],
            "xl/worksheets/_rels/sheet1.xml.rels": [{ type: "pivotTable", target: "../pivotTables/pivotTable1.xml" }],
            "xl/pivotTables/_rels/pivotTable1.xml.rels": [{ type: "pivotCacheDefinition", target: "../pivotCache/pivotCacheDefinition1.xml" }],
        },
    );
}
