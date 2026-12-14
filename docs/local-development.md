---
description: Fixture mode in Explore+, the made-up models it comes with, the switches that simulate failures, and how the tests run
tags:
  - fixture mode
  - tests
---

# Local Development

Explore+ runs on a laptop with no Fabric tenant. This is called fixture mode, and it is what `npm run dev` starts on a fresh clone.

```bash
npm install
npm run dev
```

The browser console logs `[Explore+] starting in fixture mode`. Nothing done in fixture mode reaches a real semantic model.

## Fixture Mode

Every call the app makes to a semantic model goes through the `ModelClient` interface in `src/model/types.ts`. In fixture mode it is implemented by `FixtureModelClient` (`src/model/fixture/client.ts`), which answers from the files in `src/model/fixture/`. The deployed app uses `RayfinModelClient` (`src/model/rayfin/client.ts`), which calls the Rayfin connector.

![The app calls a semantic model through ModelClient. The deployed app uses RayfinModelClient, and npm run dev uses FixtureModelClient, which answers with recorded rows, made-up rows or an error](assets/diagrams/fixture-mode.svg)

Fixture mode does not evaluate DAX. When you run a query, the client does one of three things, in this order:

1. **Recorded.** If the query text matches a recording in the model's fixture, the recorded rows are returned. Retail Sales has one recording: the margin by year and category query shown in `design/mockup.html`.
2. **Synthesised.** If the query is in the form the builder generates, rows are made up for it. Group-by columns take their values from the fixture's sample rows, and each measure gets a number derived from a hash of its name and the row's group values. The same query always returns the same numbers.
3. **Rejected.** Any other hand-written DAX fails with `Fixture mode cannot evaluate hand-written DAX. Use the builder, or run this against a real model.`

Synthesised results have the right columns, types and row counts, but the numbers mean nothing:

- Measures are not calculated from their expressions. Editing a query measure's expression does not change its values.
- Relationships are not followed. Columns from different tables are cross-joined, and a filter only removes rows of the table it is on.
- Percentage measures (a `%` in the format string) are between 0 and 1, whole-number measures are between 1 and 10,000, and everything else is between 1,000 and 5,000,000.

Latency is simulated (300 ms by default), and the row limit is applied to whatever the query returns.

## Fixture Models

| Model | Workspace | What it is for |
|---|---|---|
| Retail Sales | Sales Analytics | The model in the mockup. Six tables, one of them hidden (`Currency`), five relationships, seven measures, two hidden columns (`Sales[UnitPrice]` and the key `Sales[CurrencyKey]`) and one recorded query. |
| Finance P&L | Sales Analytics | A smaller model with an inactive relationship (`Ledger[DocumentDate]` to `Calendar[Date]`). |
| Inventory | Supply Chain | Two tables and one measure, so there is a third model to switch to. |
| Supplier Scorecard | Supply Chain | A model the viewer has no Build permission on. It shows as unavailable in the picker and never returns metadata or rows. |

The models are listed in `src/model/registry.ts` and their tables, sample rows and recordings are in `src/model/fixture/`. To add a recording, add an entry to a fixture's `recordings` with the DAX and the rows it should return.

## Simulating Failures

Add any of these parameters to the page URL. They can be combined, for example `http://localhost:5173/?fixture.latency=2000&fixture.failNext=network`. A value that is not listed is ignored.

| URL parameter | What it does |
|---|---|
| `fixture.latency=<ms>` | Sets how long metadata loads and queries take. The default is 300. Use `0` for no delay. |
| `fixture.fail=dax` | Every query fails as a DAX error, as if the model rejected the query. |
| `fixture.fail=service` | Every query fails as a permission or service error. |
| `fixture.fail=tooLarge` | Every query fails because the result is too large to return. |
| `fixture.fail=network` | Every query fails because the service could not be reached. |
| `fixture.failNext=<kind>` | The next query fails with that kind (`dax`, `service`, `tooLarge` or `network`), and the ones after it succeed. |
| `fixture.hang=1` | Queries never return. Use it to try Cancel, or to see the timeout after five minutes. |
| `fixture.definitions=hidden` | Metadata comes back without measure expressions, as it does for a viewer without write permission on the model. The Define commands are disabled. |
| `fixture.metadata=unavailable` | Loading metadata fails. The Data pane, builder and model view are unavailable. The editor still runs queries. |
| `fixture.probe=error` | The access check fails for every model with an error that is not about permission. |
| `fixture.models=none` | No model is registered, as in a deployment whose `rayfin/models.yml` lists none. |

There is no switch for a model without Build permission, because Supplier Scorecard is always in that state. There is no switch for a timeout or a cancel either: use `fixture.hang=1` and then wait or press Cancel.

The same switches can be changed while the app is running. They are on `window.__exploreFixture`, with the names used in `src/model/fixture/controls.ts`:

```js
window.__exploreFixture.failNext = "tooLarge"; // the next run fails, then the switch clears itself
window.__exploreFixture.hang = true;
window.__exploreFixture.latencyMs = 0;
```

Switches set this way are lost on reload. Metadata is cached per model for the session, so after changing `definitionsUnreadable` or `metadataUnavailable` at run time, refresh the metadata to see the effect.

## Unit Tests

Construct the client with its own switches and no delay:

```ts
const client = new FixtureModelClient({ controls: { ...defaultControls(), latencyMs: 0 } });
client.controls.failNext = "network";
```

`src/model/fixture/client.spec.ts` has an example of each switch.

## After a Deployment

A deployment leaves `.env.local` behind. `npm run dev` ignores it and stays in fixture mode: the dev server cannot be run against a deployed app, which accepts sign-in from its own address only.

To check a real semantic model from the command line as yourself:

```bash
node scripts/run-dax.mjs sales "EVALUATE INFO.VIEW.TABLES()"
npm run test:live     # runs every DAX shape the builder generates against the model
```

`run-dax.mjs` takes a connector name, the `id` of an entry in `rayfin/models.yml`. `test:live` uses the first entry, or the connector `LIVE_CONNECTOR` names.
