import { describe, expect, it } from "vitest";
import { FIELD_DRAG_TYPE, fieldReference, readFieldDrag } from "./field-drag";

const drop = (payload: string) => ({ getData: (type: string) => (type === FIELD_DRAG_TYPE ? payload : "") });

describe("a dragged field", () => {
    it("is referred to with the app's own quoting, whatever its name holds", () => {
        expect(fieldReference({ kind: "column", table: "Mike's Stores", name: "Net [adj]" })).toBe("'Mike''s Stores'[Net [adj]]]");
        expect(fieldReference({ kind: "measure", table: "Sales", name: "Total Sales" })).toBe("[Total Sales]");
        expect(fieldReference({ kind: "table", name: "Mike's Stores" })).toBe("'Mike''s Stores'");
    });

    it("is read back from a drop, and anything else is refused", () => {
        expect(readFieldDrag(drop(JSON.stringify({ kind: "column", table: "Product", name: "Unit Cost", extra: 1 })))).toEqual({ kind: "column", table: "Product", name: "Unit Cost" });
        for (const payload of ["", "not json", JSON.stringify({ kind: "hierarchy", name: "Calendar" }), JSON.stringify({ kind: "column", name: "Unit Cost" }), JSON.stringify({ kind: "measure", table: "Sales", name: 5 })]) {
            expect(readFieldDrag(drop(payload))).toBeNull();
        }
    });
});
