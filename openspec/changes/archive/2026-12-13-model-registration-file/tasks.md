# Tasks

## 1. Guard

- [x] 1.1 Add a unit test that fails when a tracked file, or an untracked file version control does not ignore, holds a GUID that is neither made up nor a listed Microsoft constant, naming the file and the line; verify it passes on the repository and fails on a file holding a random GUID

## 2. Registration

- [x] 2.1 Build the connector configs and runtimes from the model list, and remove `rayfin/connectors/` and the generated part of `src/lib/connectors.ts`; verify the type check, the unit tests and the browser tests pass
- [x] 2.2 Add `rayfin/models.yml`, ignored by version control, with `rayfin/models.example.yml`, and `npm run models`, which validates the file, looks up names left out, writes them back, writes the connectors in `rayfin.yml` and the keys in `rayfin/.env`, makes the file from `RAYFIN_PUBLIC_MODELS` when there is none, and reports a renamed connector; verify with unit tests of the validation and the writing, and by running it on a deployment with three models in three workspaces
- [x] 2.3 Replace the comparison before a deployment build with `npm run models check`, which never skips, and keep the checks of the committed `rayfin.yml` as unit tests; verify the build stops on a missing file, a malformed entry and a stale `rayfin.yml`

## 3. Picker

- [x] 3.1 Say in the picker when no model is registered; verify with a browser test, in fixture mode with no model registered
- [x] 3.2 Keep the service's message for a refused model beside the Build permission hint and offer Retry; verify with a unit test of the client and the browser test of the picker

## 4. Docs and a deployment

- [x] 4.1 Rewrite Register Semantic Models around `models.yml` and `npm run models`, with what each picker message means; verify the strict docs build passes
- [x] 4.2 Deploy with two models in a Pro workspace, with the owner's go-ahead and without `--yes`, because the capacity behind the models in other workspaces is paused; verify each model is listed under its workspace and answers a query
