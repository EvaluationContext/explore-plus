import { financePnl, inventory, supplierScorecard } from "./other-models";
import { retailSales } from "./retail-sales";
import type { ModelFixture } from "./types";

/** Fixture data by `RegisteredModel.id`. Every model in `fixtureModels` has an entry. */
export const fixtures: Readonly<Record<string, ModelFixture>> = {
    retailSales,
    financePnl,
    inventory,
    supplierScorecard,
};

export type { ModelFixture } from "./types";
