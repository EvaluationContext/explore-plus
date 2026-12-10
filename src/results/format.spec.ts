import { describe, expect, it } from "vitest";
import { fixtures } from "@/model/fixture";
import type { ModelMetadata } from "@/model/types";
import { columnFormatter, formatValue, matchModelObject } from "./format";

const retail: ModelMetadata = { tables: fixtures.retailSales.tables, relationships: fixtures.retailSales.relationships, definitionsReadable: true };
const finance: ModelMetadata = { tables: fixtures.financePnl.tables, relationships: fixtures.financePnl.relationships, definitionsReadable: true };

describe("matchModelObject", () => {
    it("matches a measure by its bracketed name", () => {
        expect(matchModelObject("[Margin %]", retail)).toEqual({ label: "Margin %", formatString: "0.0%", kind: "measure" });
    });

    it("matches a column, including one whose table name has a space", () => {
        expect(matchModelObject("Date[Year]", retail)).toEqual({ label: "Year", formatString: "0", kind: "column" });

        expect(matchModelObject("Cost Centre[Department]", finance)).toEqual({ label: "Department", kind: "column" });
        expect(matchModelObject("Cost Centre[Cost Centre]", finance)).toEqual({ label: "Cost Centre", kind: "column" });
    });

    it("ignores case and quotes around the table name", () => {
        expect(matchModelObject("'date'[year]", retail).label).toBe("Year");
        expect(matchModelObject("[total sales]", retail).label).toBe("Total Sales");
    });

    it("keeps the raw name when nothing matches", () => {
        expect(matchModelObject("[Not A Measure]", retail)).toEqual({ label: "[Not A Measure]", kind: "none" });
        expect(matchModelObject("Date[Nope]", retail)).toEqual({ label: "Date[Nope]", kind: "none" });
        expect(matchModelObject("Value", retail)).toEqual({ label: "Value", kind: "none" });
        expect(matchModelObject("[Total Sales]", null)).toEqual({ label: "[Total Sales]", kind: "none" });
    });
});

describe("formatValue with a format string", () => {
    it("formats percentages", () => {
        expect(formatValue(0.312, "double", "0.0%")).toBe("31.2%");
        expect(formatValue(0.285, "double", "0%")).toBe("29%");
        expect(formatValue(-0.05, "double", "0.0%")).toBe("-5.0%");
        expect(formatValue(1.2345, "double", "0.00 %")).toBe("123.45 %");
    });

    it("formats currency with a leading symbol", () => {
        expect(formatValue(1234.5, "decimal", "£#,0.00")).toBe("£1,234.50");
        expect(formatValue(1234.5, "decimal", "$#,0")).toBe("$1,235");
        expect(formatValue(-1234.5, "decimal", "£#,0.00")).toBe("-£1,234.50");
    });

    it("reads escaped and quoted symbols, and the negative and zero sections", () => {
        const currency = "\\$#,0.00;(\\$#,0.00);\\$#,0.00";
        expect(formatValue(1234.5, "decimal", currency)).toBe("$1,234.50");
        expect(formatValue(-1234.5, "decimal", currency)).toBe("($1,234.50)");
        expect(formatValue(0, "decimal", '0.0;-0.0;"nil"0')).toBe("nil0");
        expect(formatValue(12, "int64", '0 "units"')).toBe("12 units");
    });

    it("groups thousands", () => {
        expect(formatValue(4812300, "decimal", "#,0")).toBe("4,812,300");
        expect(formatValue(999, "int64", "#,0")).toBe("999");
        expect(formatValue(-1234567.891, "double", "#,0")).toBe("-1,234,568");
        expect(formatValue(1234567.891, "double", "#,##0.00")).toBe("1,234,567.89");
    });

    it("fixes the number of decimals", () => {
        expect(formatValue(3.14159, "double", "0.00")).toBe("3.14");
        expect(formatValue(2, "double", "0.00")).toBe("2.00");
        expect(formatValue(1234.5, "double", "#,0.00")).toBe("1,234.50");
        expect(formatValue(2026, "int64", "0")).toBe("2026");
        expect(formatValue(2.5, "double", "0.0##")).toBe("2.5");
    });

    it("rounds halves away from zero rather than by their binary value", () => {
        expect(formatValue(1.005, "double", "0.00")).toBe("1.01");
        expect(formatValue(-1.005, "double", "0.00")).toBe("-1.01");
        expect(formatValue(2.5, "double", "0")).toBe("3");
        expect(formatValue(-0.001, "double", "0.00")).toBe("0.00");
    });

    it("formats each date pattern", () => {
        const value = "2026-03-09T14:05:07";
        expect(formatValue(value, "dateTime", "dd")).toBe("09");
        expect(formatValue(value, "dateTime", "MM")).toBe("03");
        expect(formatValue(value, "dateTime", "MMM")).toBe("Mar");
        expect(formatValue(value, "dateTime", "yyyy")).toBe("2026");
        expect(formatValue(value, "dateTime", "yy")).toBe("26");
        expect(formatValue(value, "dateTime", "HH")).toBe("14");
        expect(formatValue(value, "dateTime", "HH:mm")).toBe("14:05");
        expect(formatValue(value, "dateTime", "mm:ss")).toBe("05:07");
        expect(formatValue(value, "dateTime", "ss")).toBe("07");
        expect(formatValue(value, "dateTime", "dd/MM/yyyy")).toBe("09/03/2026");
        expect(formatValue(value, "dateTime", "dd MMM yyyy HH:mm:ss")).toBe("09 Mar 2026 14:05:07");
    });

    it("reads lower-case mm as the month unless it sits beside the hour or seconds", () => {
        expect(formatValue("2026-03-09T14:05:07", "dateTime", "dd/mm/yyyy hh:mm:ss")).toBe("09/03/2026 14:05:07");
        expect(formatValue("2026-03-09", "dateTime", "d mmmm yyyy")).toBe("9 March 2026");
        expect(formatValue("2026-03-09T14:05:07", "dateTime", "ddd h:nn tt")).toBe("Mon 2:05 PM");
    });

    it("formats a date-only value with a date pattern", () => {
        expect(formatValue("2026-01-01", "dateTime", "dd/MM/yyyy")).toBe("01/01/2026");
        expect(formatValue("2026-01-01T00:00:00Z", "dateTime", "dd/MM/yyyy")).toBe("01/01/2026");
    });

    it("gives an empty string for a blank, whatever the format", () => {
        expect(formatValue(null, "double", "0.0%")).toBe("");
        expect(formatValue(undefined, "dateTime", "dd/MM/yyyy")).toBe("");
        expect(formatValue(null, "string")).toBe("");
    });

    it("falls back to the type's default for a format string it does not recognise", () => {
        expect(formatValue(1234.5678, "double", "General Number")).toBe("1,234.57");
        expect(formatValue(1234, "int64", "Scientific")).toBe("1,234");
        expect(formatValue("2026-03-09", "dateTime", "Long Date")).toBe("2026-03-09");
        expect(formatValue(5, "double", "0.0.0")).toBe("5");
        expect(formatValue(5, "double", '"unclosed')).toBe("5");
        // A date pattern on a number, and a number pattern on a date, are not usable either.
        expect(formatValue(1234, "int64", "dd/MM/yyyy")).toBe("1,234");
        expect(formatValue("2026-03-09", "dateTime", "#,0")).toBe("2026-03-09");
    });

    it("falls back to the default for a format with more decimals than a number can have, without failing", () => {
        expect(formatValue(1.5, "double", `0.${"0".repeat(20)}`)).toBe(`1.5${"0".repeat(19)}`);
        expect(formatValue(1.5, "double", `0.${"0".repeat(21)}`)).toBe("1.5");
        expect(formatValue(1.5, "double", `0.${"0".repeat(101)}`)).toBe("1.5");
        expect(formatValue(1.5, "double", `0.${"#".repeat(500)}%`)).toBe("1.5");
    });
});

describe("formatValue without a format string", () => {
    it("groups whole numbers", () => {
        expect(formatValue(4812300, "int64")).toBe("4,812,300");
        expect(formatValue(-42, "int64")).toBe("-42");
    });

    it("shows up to two decimals for double and decimal", () => {
        expect(formatValue(1234.5678, "double")).toBe("1,234.57");
        expect(formatValue(0.5, "decimal")).toBe("0.5");
        expect(formatValue(1500, "decimal")).toBe("1,500");
    });

    it("shows dates as ISO dates, with the time only when it is not midnight", () => {
        expect(formatValue("2026-03-09", "dateTime")).toBe("2026-03-09");
        expect(formatValue("2026-03-09T00:00:00", "dateTime")).toBe("2026-03-09");
        expect(formatValue("2026-03-09T14:05:07.123", "dateTime")).toBe("2026-03-09 14:05:07");
        expect(formatValue("not a date", "dateTime")).toBe("not a date");
    });

    it("shows booleans and strings", () => {
        expect(formatValue(true, "boolean")).toBe("True");
        expect(formatValue(false, "boolean")).toBe("False");
        expect(formatValue("Electronics", "string")).toBe("Electronics");
        expect(formatValue("1234", "string", "#,0")).toBe("1234");
    });

    it("goes by the value when the data type is unknown", () => {
        expect(formatValue(1234.5, "unknown")).toBe("1,234.5");
        expect(formatValue(0.25, "unknown", "0%")).toBe("25%");
        expect(formatValue(true, "unknown")).toBe("True");
        expect(formatValue("text", "unknown")).toBe("text");
    });

    it("does not depend on the machine's locale", () => {
        expect(formatValue(1234567.5, "double")).toBe("1,234,567.5");
        expect(formatValue(Number.NaN, "double")).toBe("NaN");
    });
});

describe("columnFormatter", () => {
    const result = fixtures.retailSales.recordings[0].result;
    const format = result.columns.map((c) => columnFormatter(c, retail));

    it("uses the format string of the matching measure or column", () => {
        expect(result.rows[0].map((value, i) => format[i](value))).toEqual(["2026", "Electronics", "4,812,300", "31.2%"]);
    });

    it("uses the type's default when the column matches nothing", () => {
        expect(columnFormatter({ name: "[Ad Hoc]", dataType: "double" }, retail)(0.312)).toBe("0.31");
        expect(columnFormatter({ name: "Date[Year]", dataType: "int64" }, null)(2026)).toBe("2,026");
    });
});
