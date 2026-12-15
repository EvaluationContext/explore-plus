/**
 * Writes the Linked table and PivotTable workbooks to a folder, so they can be opened in Excel by hand
 * or by `scripts/excel-open-check.ps1`. The model id is made up unless one is given: Excel opens the
 * workbooks either way, and only a refresh needs a real model.
 *
 *   npx tsx scripts/excel-workbooks.mts <folder> [model id]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { linkedWorkbook, pivotWorkbook } from "../src/excel/connected-workbook";

const [folder, modelId = "00000000-0000-4000-8000-000000000000"] = process.argv.slice(2);
if (!folder) throw new Error("Give the folder to write the workbooks to.");

const model = { id: "check", name: "Excel check", workspaceName: "Check", workspaceId: "", modelId };
/** A query with the characters that are awkward in a workbook: quotes, angle brackets, a tab and text that looks like one of Excel's escapes. */
const CHECK_DAX = `EVALUATE\nROW (\n\t"ok", IF ( 1 < 2 && 2 > 1, "a_x000d_b", "<none>" ),\n    "two", 2\n)`;
/** Fields for Excel's Power BI pane. They need not be the query's for Excel to open the workbook. */
const PANE_FIELDS = [
    { EntityName: "Product", PropertyName: "Category", Aggregate: "None" },
    { EntityName: "Sales", PropertyName: "Total <Sales> & Co", Aggregate: "None", HideTotal: false },
] as const;

mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, "linked.xlsx"), linkedWorkbook(model, "Excel check", CHECK_DAX, null));
writeFileSync(join(folder, "linked-pane.xlsx"), linkedWorkbook(model, "Excel check", CHECK_DAX, null, PANE_FIELDS));
writeFileSync(join(folder, "pivot.xlsx"), pivotWorkbook(model));
writeFileSync(join(folder, "expected-command.txt"), `/* explore+: none */\n${CHECK_DAX}`.replace(/\n/g, "\r\n"));
console.log(`Wrote linked.xlsx, linked-pane.xlsx and pivot.xlsx to ${folder}`);
