import { column, manyToOne, measure, table, type ModelFixture } from "./types";

/** A smaller second model, with an inactive relationship. */
export const financePnl: ModelFixture = {
    access: "available",
    tables: [
        table(
            "Ledger",
            [
                column("Ledger", "PostingDate", "dateTime", "dd/MM/yyyy"),
                column("Ledger", "DocumentDate", "dateTime", "dd/MM/yyyy"),
                column("Ledger", "AccountKey", "int64"),
                column("Ledger", "CostCentreKey", "int64"),
                column("Ledger", "Amount", "decimal", "#,0.00"),
            ],
            [
                measure("Ledger", "Actual", "decimal", "SUM ( Ledger[Amount] )", "#,0"),
                measure("Ledger", "Budget", "decimal", "[Actual] * 1.05", "#,0"),
                measure("Ledger", "Variance", "decimal", "[Actual] - [Budget]", "#,0"),
                measure("Ledger", "Variance %", "double", "DIVIDE ( [Variance], [Budget] )", "0.0%"),
            ],
        ),
        table("Account", [column("Account", "AccountKey", "int64"), column("Account", "Account", "string"), column("Account", "Account Group", "string")]),
        table("Cost Centre", [column("Cost Centre", "CostCentreKey", "int64"), column("Cost Centre", "Cost Centre", "string"), column("Cost Centre", "Department", "string")]),
        table("Calendar", [column("Calendar", "Date", "dateTime", "dd/MM/yyyy"), column("Calendar", "Year", "int64", "0"), column("Calendar", "Month", "string")]),
    ],
    relationships: [
        manyToOne("Ledger", "PostingDate", "Calendar", "Date"),
        manyToOne("Ledger", "DocumentDate", "Calendar", "Date", false),
        manyToOne("Ledger", "AccountKey", "Account", "AccountKey"),
        manyToOne("Ledger", "CostCentreKey", "Cost Centre", "CostCentreKey"),
    ],
    rows: {
        Account: [
            { AccountKey: 1, Account: "Product revenue", "Account Group": "Revenue" },
            { AccountKey: 2, Account: "Service revenue", "Account Group": "Revenue" },
            { AccountKey: 3, Account: "Salaries", "Account Group": "Operating costs" },
            { AccountKey: 4, Account: "Rent", "Account Group": "Operating costs" },
        ],
        "Cost Centre": [
            { CostCentreKey: 1, "Cost Centre": "UK Sales", Department: "Sales" },
            { CostCentreKey: 2, "Cost Centre": "EU Sales", Department: "Sales" },
            { CostCentreKey: 3, "Cost Centre": "Platform", Department: "Engineering" },
        ],
        Calendar: [
            { Date: "2025-01-01", Year: 2025, Month: "Jan" },
            { Date: "2025-07-01", Year: 2025, Month: "Jul" },
            { Date: "2026-01-01", Year: 2026, Month: "Jan" },
            { Date: "2026-07-01", Year: 2026, Month: "Jul" },
        ],
        Ledger: [
            { PostingDate: "2026-01-01", DocumentDate: "2025-12-28", AccountKey: 1, CostCentreKey: 1, Amount: 12500 },
            { PostingDate: "2026-07-01", DocumentDate: "2026-06-30", AccountKey: 3, CostCentreKey: 3, Amount: -8200 },
        ],
    },
    recordings: [],
};

/** A two-table model, so a third model is available to switch to. */
export const inventory: ModelFixture = {
    access: "available",
    tables: [
        table(
            "Stock",
            [column("Stock", "WarehouseKey", "int64"), column("Stock", "SnapshotDate", "dateTime", "dd/MM/yyyy"), column("Stock", "Units", "int64", "#,0")],
            [measure("Stock", "Units On Hand", "int64", "SUM ( Stock[Units] )", "#,0")],
        ),
        table("Warehouse", [column("Warehouse", "WarehouseKey", "int64"), column("Warehouse", "Warehouse", "string"), column("Warehouse", "Country", "string")]),
    ],
    relationships: [manyToOne("Stock", "WarehouseKey", "Warehouse", "WarehouseKey")],
    rows: {
        Warehouse: [
            { WarehouseKey: 1, Warehouse: "Leeds DC", Country: "United Kingdom" },
            { WarehouseKey: 2, Warehouse: "Rotterdam DC", Country: "Netherlands" },
        ],
        Stock: [
            { WarehouseKey: 1, SnapshotDate: "2026-12-01", Units: 4200 },
            { WarehouseKey: 2, SnapshotDate: "2026-12-01", Units: 3100 },
        ],
    },
    recordings: [],
};

/** A model the viewer has no Build permission on. It never returns metadata or rows. */
export const supplierScorecard: ModelFixture = {
    access: "noPermission",
    tables: [],
    relationships: [],
    rows: {},
    recordings: [],
};
