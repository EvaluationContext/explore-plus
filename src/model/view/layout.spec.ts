import { describe, expect, it } from "vitest";
import { boundsOf, CARD, cardFields, cardSize, layoutModel, placeCards, relationshipColumns, type Box } from "./layout";
import { FIXTURE_MODEL_IDS, fixtureMetadata, model, relationship, table } from "./spec-models";

function overlaps(a: Box, b: Box): boolean {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function overlappingPairs(boxes: ReadonlyMap<string, Box>): string[] {
    const entries = [...boxes];
    return entries.flatMap(([a, boxA], index) => entries.slice(index + 1).flatMap(([b, boxB]) => (overlaps(boxA, boxB) ? [`${a}/${b}`] : [])));
}

describe("a card's fields", () => {
    it("lists the columns its relationships use first, in the table's own order, then the other columns, then the measures", () => {
        const orders = { ...table("Orders", ["Amount", "CustomerKey", "Note", "DateKey"]), measures: [{ table: "Orders", name: "Total", dataType: "double" as const, isHidden: false }] };
        // The relationship on the later column is listed first, which must not change the order on the card.
        const related = relationshipColumns([relationship("Orders", "Date", { column: "DateKey" }), relationship("Orders", "Customer", { column: "CustomerKey" })]);
        expect(related.get("Date")).toEqual(new Set(["Key"]));

        const fields = cardFields(orders, related.get("Orders"));
        expect(fields.map((field) => field.name)).toEqual(["CustomerKey", "DateKey", "Amount", "Note", "Total"]);
        expect(fields.map((field) => field.inRelationship)).toEqual([true, true, false, false, false]);
        expect(fields.map((field) => field.kind)).toEqual(["column", "column", "column", "column", "measure"]);
        // Collapsed, the card keeps the relationship columns and nothing else.
        expect(cardFields(orders, related.get("Orders"), true).map((field) => field.name)).toEqual(["CustomerKey", "DateKey"]);
    });

    it("marks a hidden field, and every field of a hidden table, as hidden", async () => {
        const metadata = await fixtureMetadata("retailSales");
        const hidden = (name: string) => cardFields(metadata.tables.find((t) => t.name === name)!).filter((field) => field.isHidden).map((field) => field.name);
        expect(hidden("Sales")).toEqual(["CurrencyKey", "UnitPrice"]);
        expect(hidden("Currency")).toEqual(["CurrencyKey", "Currency", "Rate to GBP"]);
        expect(hidden("Product")).toEqual([]);
    });
});

describe("card size", () => {
    it("has a header, one row per field and a footer, or one row per relationship field when collapsed", async () => {
        const metadata = await fixtureMetadata("retailSales");
        const sales = metadata.tables.find((t) => t.name === "Sales")!;
        const related = relationshipColumns(metadata.relationships).get("Sales");
        expect(cardSize(sales, related)).toEqual({ width: CARD.minWidth, height: CARD.header + 14 * CARD.row + CARD.footer });
        expect(cardSize(sales, related, true)).toEqual({ width: CARD.minWidth, height: CARD.header + 5 * CARD.row + CARD.footer });
        // A table with no relationship collapses to its header and its foot.
        expect(cardSize(table("Notes"), undefined, true).height).toBe(CARD.header + CARD.footer);
    });

    it("widens for long names up to a limit", () => {
        expect(cardSize(table("T", ["A fairly long column name"])).width).toBeGreaterThan(CARD.minWidth);
        expect(cardSize(table("T", ["x".repeat(200)])).width).toBe(CARD.maxWidth);
    });
});

describe("layoutModel", () => {
    it.each(FIXTURE_MODEL_IDS)("places every table of %s without overlap", async (modelId) => {
        const metadata = await fixtureMetadata(modelId);
        const boxes = layoutModel(metadata);
        expect([...boxes.keys()].sort()).toEqual(metadata.tables.map((t) => t.name).sort());
        expect(overlappingPairs(boxes)).toEqual([]);
        const related = relationshipColumns(metadata.relationships);
        for (const t of metadata.tables) expect(boxes.get(t.name)).toMatchObject(cardSize(t, related.get(t.name)));
    });

    it("puts the dimensions in a row along the top and the fact table centred below, as in the mockup", async () => {
        const boxes = layoutModel(await fixtureMetadata("retailSales"));
        const dimensions = ["Date", "Product", "Customer", "Store", "Currency"].map((name) => boxes.get(name)!);
        const sales = boxes.get("Sales")!;

        expect(new Set(dimensions.map((box) => box.y)).size).toBe(1);
        expect(dimensions.map((box) => box.x)).toEqual([...dimensions.map((box) => box.x)].sort((a, b) => a - b));
        expect(sales.y).toBeGreaterThan(Math.max(...dimensions.map((box) => box.y + box.height)));
        const row = boundsOf(dimensions)!;
        expect(sales.x + sales.width / 2).toBeCloseTo(row.x + row.width / 2, 0);
    });

    it("puts each step of a snowflake on its own row", () => {
        const boxes = layoutModel(model([table("Sales"), table("Product"), table("Category")], [relationship("Sales", "Product"), relationship("Product", "Category")]));
        expect(boxes.get("Category")!.y).toBeLessThan(boxes.get("Product")!.y);
        expect(boxes.get("Product")!.y).toBeLessThan(boxes.get("Sales")!.y);
    });

    it("draws a model with no relationships, and puts unrelated tables after the related ones", () => {
        const none = layoutModel(model([table("A"), table("B"), table("C")]));
        expect(none.size).toBe(3);
        expect(overlappingPairs(none)).toEqual([]);

        const some = layoutModel(model([table("Notes"), table("Sales"), table("Date")], [relationship("Sales", "Date")]));
        expect(some.get("Notes")!.y).toBeGreaterThan(some.get("Sales")!.y + some.get("Sales")!.height);
    });

    it("wraps rows when there are many tables", () => {
        const dimensions = Array.from({ length: 30 }, (_, index) => table(`Dim ${index}`, ["Key", "Name", "Group"]));
        const facts = Array.from({ length: 3 }, (_, index) => table(`Fact ${index}`, dimensions.map((d) => `${d.name} Key`)));
        const lonely = Array.from({ length: 12 }, (_, index) => table(`Other ${index}`));
        const relationships = facts.flatMap((fact) => dimensions.map((d) => relationship(fact.name, d.name)));
        const metadata = model([...facts, ...lonely, ...dimensions], relationships);

        const boxes = layoutModel(metadata, { wrapWidth: 700 });
        expect(boxes.size).toBe(45);
        expect(overlappingPairs(boxes)).toEqual([]);
        expect(boundsOf(boxes.values())!.width).toBeLessThanOrEqual(700);
        expect(new Set(dimensions.map((d) => boxes.get(d.name)!.y)).size).toBeGreaterThan(1);
        expect([...layoutModel(metadata, { wrapWidth: 700 })]).toEqual([...boxes]);
    });

    it("gives a collapsed table a card of its header, its relationship fields and its foot, and moves the row below up to it", async () => {
        const metadata = await fixtureMetadata("retailSales");
        const expanded = layoutModel(metadata);
        const dimensions = ["Date", "Product", "Customer", "Store", "Currency"];
        const boxes = layoutModel(metadata, { collapsed: new Set(dimensions) });

        // Each dimension has one column in a relationship: its key.
        const collapsedHeight = CARD.header + CARD.row + CARD.footer;
        for (const name of dimensions) expect(boxes.get(name)).toEqual({ ...expanded.get(name)!, height: collapsedHeight });
        // Sales is as it was, nearer the dimensions by what the tallest of them lost.
        const lost = Math.max(...dimensions.map((name) => expanded.get(name)!.height)) - collapsedHeight;
        expect(boxes.get("Sales")).toEqual({ ...expanded.get("Sales")!, y: expanded.get("Sales")!.y - lost });
    });

    it("lays out relationships that cannot be layered", () => {
        const tables = [table("A"), table("B"), table("C")];
        const cyclic = [relationship("A", "B"), relationship("B", "C"), relationship("C", "A"), relationship("A", "A")];
        const manyToMany = [relationship("A", "B", { to: "many" }), relationship("B", "C", { from: "one" })];
        for (const relationships of [cyclic, manyToMany]) {
            const boxes = layoutModel(model(tables, relationships));
            expect(boxes.size).toBe(3);
            expect(overlappingPairs(boxes)).toEqual([]);
        }
    });
});

describe("placeCards", () => {
    it("uses a remembered position where there is one and the automatic layout elsewhere", async () => {
        const auto = layoutModel(await fixtureMetadata("inventory"));
        const placed = placeCards(auto, new Map([["Stock", { x: 400, y: 300 }], ["Gone", { x: 1, y: 2 }]]));
        expect(placed.get("Stock")).toEqual({ ...auto.get("Stock")!, x: 400, y: 300 });
        expect(placed.get("Warehouse")).toEqual(auto.get("Warehouse"));
        expect(placed.has("Gone")).toBe(false);
    });
});
