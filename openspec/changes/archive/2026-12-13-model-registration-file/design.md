# Design

## Context

- A `fabric-semanticmodel` connector is declared in `rayfin/rayfin.yml`. Rayfin reads its workspace and model from there when the app is deployed and never sends them to the browser. `rayfin up` loads `rayfin.yml` before it runs the build command.
- The browser needs its own list of models, for the picker and the Excel exports. It reaches the app as `RAYFIN_PUBLIC_MODELS` in `rayfin/.env`, which `rayfin env` passes to Vite.
- For a semantic model, the files the Rayfin CLI generates per connector hold only `{ connector: 'fabric-semanticmodel' }` and a `fabricSemanticModel()` runtime. Only `connector add` and `connector remove` read them. `rayfin up` does not.
- Saved queries are kept in the browser under the connector name.
- The repository is public. No GUID of a tenant may be in it.

## Goals / Non-Goals

**Goals:**
- A model is registered by editing one file and running one command.
- A mistake is reported before a deployment, in words that say what to fix.
- No workspace or model id can reach the repository through this route.

**Non-Goals:**
- Adding a model from the deployed app.
- Replacing the Rayfin CLI for anything other than semantic model connectors.

## Decisions

1. **`rayfin/models.yml` is the one source, and it is not committed.** It holds ids and names, which identify a tenant. Version control ignores it, and `rayfin/models.example.yml` shows its shape. Alternative considered: keeping the list in `rayfin/.env`. Rejected because a one-line list of five fields per model is what made mistakes easy.

2. **The command owns the connectors in `rayfin.yml` and a set of keys in `rayfin/.env`.** It rewrites the `connectors` list of `rayfin.yml` and leaves the rest of the file, comments included, as it was. Each connector names `${RAYFIN_MODEL_<NAME>_WORKSPACE_ID}` and `${RAYFIN_MODEL_<NAME>_ITEM_ID}`. In `rayfin/.env` it owns those keys and `RAYFIN_PUBLIC_MODELS`, and leaves every other line alone. The prefix `RAYFIN_MODEL_` keeps a connector's ids out of the `RAYFIN_PUBLIC_` keys that `rayfin env` passes to the browser, whatever the connector is called.

3. **The command runs before `rayfin up`, and the build only checks.** `rayfin up` has read `rayfin.yml` by the time the build runs, so writing there would take effect one deployment late. The build runs `npm run models check`, which stops it when the file and the generated parts disagree.

4. **Names left out are looked up once and written back.** The command asks `rayfin connector search` for the model's and the workspace's names and writes them into `models.yml`. The file then says exactly what the picker shows, and later runs need no network.

5. **The app wires its connectors from the model list.** `src/lib/connectors.ts` stops being generated and builds the connector configs and runtimes from the list. A connector without wiring can then not happen, and `rayfin/connectors/` is no longer needed.

6. **The repository ships no connector.** `rayfin.yml` has an empty `connectors` list. A fresh clone registers its models in `models.yml`.

7. **A test guards against GUIDs in the repository.** It reads every tracked file, and every untracked file version control does not ignore, so a GUID is caught before it is committed. A GUID with no more than six different hex digits is made up, as every made-up id in the repository is written. A random GUID has about fourteen. Published Microsoft constants the app needs are listed by value, each with the reason.

8. **Renaming a connector is reported.** When a model's id changes and its model id stays, the command says that the viewers' saved queries stay under the old name.

## Risks / Trade-offs

- **`rayfin.yml` changes in a deployer's clone.** The connectors the command writes are local. They hold placeholders and connector names, never ids. A deployer who pulls a change to `rayfin.yml` restores the file first, then runs the command again. The guide says so.
- **The name lookup needs a signed-in Rayfin CLI.** When it fails, the command says so and asks for the names to be written into the file.
- **`RAYFIN_PUBLIC_MODELS` keeps its `|` and `;` format.** The command refuses a name holding either character.
