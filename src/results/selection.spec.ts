import { describe, expect, it } from "vitest";
import type { QueryResult } from "@/model/types";
import { selectEverything, selectionClipboardText, selectTo } from "./selection";
import { describeColumns } from "./view-model";

const result: QueryResult = {
    // No model is given, so each header is the result column's own name.
    columns: [{ name: "Category", dataType: "string" }, { name: "Note", dataType: "string" }, { name: "Total Sales", dataType: "decimal" }, { name: "=Margin", dataType: "double" }],
    rows: [
        ["Electronics", "=SUM(1,2)", 4812300, 0.312],
        ["Furniture", "two\tcells", 3104870, null],
        ["Toys", "-12", 962150, 0.351],
    ],
};
const columns = describeColumns(result.columns, null);

describe("selectionClipboardText", () => {
    it("writes a range as one line per row and one cell per value, raw, with no header row", () => {
        // Dragged from the bottom right to the top left: the range is the same rectangle either way.
        const range = selectTo(selectTo(null, { row: 1, column: 2 }, false), { row: 0, column: 1 }, true);
        expect(selectionClipboardText(range, columns, result.rows)).toBe("'=SUM(1,2)\t4812300\r\n\"two\tcells\"\t3104870");
        expect(selectionClipboardText(selectTo(null, { row: 2, column: 3 }, false), columns, result.rows)).toBe("0.351");
    });

    it("marks text that Excel would run as a formula, in values and in headers, and leaves a number alone", () => {
        const everything = selectEverything(result.rows.length, columns.length)!;
        expect(selectionClipboardText(everything, columns, result.rows).split("\r\n")).toEqual([
            "Category\tNote\tTotal Sales\t'=Margin",
            "Electronics\t'=SUM(1,2)\t4812300\t0.312",
            "Furniture\t\"two\tcells\"\t3104870\t",
            "Toys\t-12\t962150\t0.351",
        ]);
    });
});
