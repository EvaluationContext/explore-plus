# Proposal

## Why

Registering a semantic model takes four hand edits: a connector in `rayfin/rayfin.yml` whose ids are then swapped for placeholders, files the Rayfin CLI generates, two ids in `rayfin/.env`, and an entry in `RAYFIN_PUBLIC_MODELS` that repeats the same ids. A mistake in any of them is hard to find. Some are caught only when the app runs, and the picker then reports them badly: a list with no models says no models match an empty search, and any refusal from the service reads as a missing Build permission, with the service's own message thrown away. Issue #2 asks for this to be simpler and for its errors to be clear.

## What Changes

- The person deploying lists the models in one file, `rayfin/models.yml`, which version control ignores. Each entry is a connector name, a workspace id and a model id, with the names the picker shows. A name left out is looked up from Fabric and written back to the file.
- One command, `npm run models`, writes everything else from that file: the connectors in `rayfin/rayfin.yml`, with placeholders in place of ids, and the ids and the model list in `rayfin/.env`. It stops on a malformed entry, naming it, and writes nothing.
- The first run on a machine that already has a deployment makes the file from the model list in `rayfin/.env`.
- The app builds its connector wiring from the model list, so the per-model files the Rayfin CLI generated are no longer needed.
- `npm run models check` runs before every deployment build. It stops the build when the file is missing or malformed, or when what it would write differs from what is there. It is never skipped.
- The repository ships no connector and no model. It ships an example file.
- The unit tests fail when a file in the repository, or one about to be added, holds a GUID that is not made up or a published Microsoft constant.
- The picker says when no model is registered. A model the service refuses keeps the service's message beside the Build permission hint, and can be checked again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `model-connection`: the picker's empty state, how a refused model is shown, how models are registered, the check before a deployment build, and the guard against ids in the repository.

## Impact

- **New files**: `rayfin/models.example.yml`, `scripts/models.mjs`, `scripts/models-lib.mjs` and its tests, `scripts/no-tenant-ids.spec.mjs`.
- **Changed files**: `rayfin/rayfin.yml` (no connectors), `src/lib/connectors.ts` (built from the model list), `src/model/rayfin/client.ts`, `src/model/ModelPicker.tsx`, `src/model/types.ts`, `package.json` (scripts), `.gitignore`, `docs/get-started/models.md`.
- **Removed files**: `rayfin/connectors/model1/`, and the comparison in `src/model/registry-consistency.spec.ts`.
- **Out of scope**: adding a model from inside the deployed app. Rayfin reads a connector's target from `rayfin.yml` when the app is deployed, so a new model always needs a deployment.
