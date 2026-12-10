# Saved queries: data and write order

For contributors working on `src/queries`. This describes what is stored for saved queries, versions, recent runs and settings, and the order in which the store writes them.

The contract is the `QueryStore` interface in `src/queries/types.ts`. If this page and that file disagree, the file is right and this page needs fixing.

## Stores

`QueryStore` has two planned implementations:

- `LocalQueryStore` (`src/queries/local-store.ts`) keeps everything in `localStorage`. It exists today.
- A store over Rayfin data entities, for the deployed app. It is not written yet.

The deployed backend has no transactions. An operation that changes two entities is a sequence of separate writes, and any of them can fail after the earlier ones have succeeded. `LocalQueryStore` is built the same way on purpose, so the write order is exercised by the unit tests before the deployed store exists.

## Entities

There are four entities. None of them has an owner field: a store only ever returns the current viewer's rows (see [Privacy](#privacy)).

### SavedQuery

| Field | Type | Meaning |
|---|---|---|
| `id` | `string` | Identifier of the query. |
| `modelId` | `string` | `RegisteredModel.id` of the model the query was written on. |
| `name` | `string` | Name shown in the list and on the tab. Required, stored trimmed. |
| `description` | `string` | Optional text shown on the hover card. Empty when there is none. |
| `content` | `QueryContent` | The query itself. See below. |
| `savedAt` | `string` | ISO timestamp of the last save of `content`. Renaming and editing the description do not change it. |

`QueryContent` is everything that makes up a query at one point in time. It is what a version stores.

| Field | Type | Meaning |
|---|---|---|
| `dax` | `string` | The DAX text. |
| `builder` | `BuilderState \| null` | The builder's last state, or `null` for a query that never had one. |
| `attached` | `boolean` | True while the DAX is the builder's own output. |
| `rowLimit` | `number` | The row limit the query runs with. |
| `visual` | `VisualSettings \| null` | The visual settings, or `null` when there are none. A type the app does not have, such as the matrix it once had, opens as the column chart a result starts with. |

### QueryVersion

The state a query had before a save or a restore replaced it.

| Field | Type | Meaning |
|---|---|---|
| `id` | `string` | Identifier of the version. |
| `queryId` | `string` | `SavedQuery.id` of the query it belongs to. |
| `content` | `QueryContent` | The content the query had. |
| `savedAt` | `string` | ISO timestamp of when this content was saved as the current state. It is copied from the query's `savedAt`, so it is the time the content was written, not the time it was replaced. |

### QueryRun

One execution of a query, successful or not.

| Field | Type | Meaning |
|---|---|---|
| `id` | `string` | Identifier of the run. |
| `modelId` | `string` | `RegisteredModel.id` of the model the query ran on. |
| `queryName` | `string` | Name of the query at the time it ran. |
| `dax` | `string` | The DAX exactly as it ran. |
| `ranAt` | `string` | ISO timestamp of the run. |
| `outcome` | `RunRecordOutcome` | The result. See below. |

`RunRecordOutcome` is one of two shapes, told apart by `status`.

| `status` | Field | Type | Meaning |
|---|---|---|---|
| `"success"` | `rowCount` | `number` | Rows returned. |
| `"success"` | `durationMs` | `number` | How long the run took, in milliseconds. |
| `"error"` | `kind` | `FailureKind` | The kind of failure, from `src/model/types.ts`. |
| `"error"` | `message` | `string` | The error message shown to the viewer. |

### Setting

A per-viewer value stored under a key. `types.ts` declares no type for it. It is reached only through `getSetting<T>(key)` and `setSetting<T>(key, value)`.

| Field | Type | Meaning |
|---|---|---|
| key | `string` | Name of the setting. |
| value | any JSON value | The setting. `getSetting` returns `null` for a key that was never set. |

## What creates a version

A version is created by exactly two operations:

- `saveOver`: the content being replaced becomes a version.
- `restoreVersion`: the content being replaced by the restored version becomes a version.

Nothing else creates one:

- `saveNew` creates a query with no versions.
- `rename` and `setDescription` change the query row only. They do not create a version and do not change `savedAt`.
- `duplicate` creates a new query with the same model, description and content, and no versions. The original keeps its history.
- Recording a run and changing a setting do not touch queries or versions.

## Limits

| Limit | Constant | Value | Applied |
|---|---|---|---|
| Versions kept per query | `MAX_VERSIONS` | 5 | At the end of every save-over and restore. |
| Runs kept per model | `MAX_RUNS_PER_MODEL` | 50 | When a run is recorded, in the same write. |

When a limit is exceeded the oldest rows go first: by `savedAt` for versions, by `ranAt` for runs. Pruning one query's versions never removes another query's, and pruning one model's runs never removes another model's.

## Write order

Each step below is one write. The rule behind every order is the same: if the sequence stops between two steps, the viewer must not lose anything they saved. Leftover rows are acceptable. Missing rows are not.

### Save over

1. Insert the query's current content as a `QueryVersion`, with the query's current `savedAt`.
2. Update the query with the new content and `savedAt` set to now.
3. Delete the query's versions beyond the five most recent.

Why this order: step 2 overwrites the only copy of the current content, so that content has to exist as a version before step 2 runs.

- Stopping after step 1 leaves the query unchanged and one version that holds a copy of the current content. Nothing is lost.
- Stopping after step 2 leaves the save complete with six versions instead of five. Nothing is lost.

Updating first and inserting the version second would lose the previous content for good if the insert failed. Pruning first would discard the oldest version to make room for one that might never be written.

Either way the extra version is removed by step 3 of the next successful save. Two things follow that a caller should know:

- A save that fails at step 3 rejects even though the query was updated. Saving again is safe.
- Saving again after a failure at step 2 repeats step 1, so the same content can sit in the history twice until it ages out.

### Restore

The same three steps, with the chosen version's content as the new content:

1. Insert the query's current content as a `QueryVersion`.
2. Update the query to the chosen version's content, with `savedAt` set to now.
3. Delete the query's versions beyond the five most recent.

The reasoning is the same as for save-over: restoring replaces the current content, so it is kept as a version first. The chosen version's row is not deleted as part of the restore. It stays in the history until pruning removes it by age, which avoids a fourth write that could fail.

### Delete

1. Delete the query's versions.
2. Delete the query.

Why this order: versions can only be reached through their query. Stopping after step 1 leaves a query with no history, which the viewer can still see, open and delete again. The opposite order could leave versions with no query, which nothing in the app would ever list or remove. Deleting was the viewer's intent, so losing the history of a query they asked to delete is the acceptable half of the failure.

### Single-write operations

`saveNew`, `rename`, `setDescription`, `duplicate`, `recordRun` and `setSetting` are one write each, so they either happen or they do not.

## Privacy

Queries, versions, runs and settings are private to the viewer who created them. One viewer never sees another viewer's rows, including on the same model.

- In the deployed store, each entity has a row policy that restricts rows to their owner.
- In `LocalQueryStore`, the data lives in the browser's `localStorage` for the app's origin and is never sent anywhere. In the deployed app its keys carry a short name worked out from the signed-in viewer's id (`ownerKey`), so two people who share one browser profile do not see each other's data in the app. That keeps viewers apart and is not protection: anyone who can open the profile can read its storage. What was saved before the keys had an owner goes to the first viewer who signs in.

## How `LocalQueryStore` lays out storage

Four keys, one per entity, each rewritten whole on every change to that entity:

| Key | Holds |
|---|---|
| `explore+/queries` | JSON array of `SavedQuery` |
| `explore+/versions` | JSON array of `QueryVersion` |
| `explore+/runs` | JSON array of `QueryRun` |
| `explore+/settings` | JSON object of setting key to value |

The `explore+/` prefix can be changed through the constructor. A key that is missing or does not hold readable JSON of the expected shape is treated as an empty table, and is replaced on the next write to it.

The tests in `src/queries/local-store.spec.ts` use `MemoryStorage` (`src/queries/memory-storage.ts`), whose `failOnWrite(n)` makes the nth following write throw, to stop each sequence part-way and check what is left.
