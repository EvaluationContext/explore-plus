---
description: Register one or more Power BI semantic models with Explore+, so they appear in its model picker
tags:
  - setup
  - models
---

# Register Semantic Models

Explore+ can query the semantic models you register with it, and no others. A viewer picks one of them in the model picker.

![The model picker listing four registered semantic models under their workspaces, one of them unavailable because the viewer lacks Build permission](../assets/screenshots/model-picker.png)

Each semantic model is two things:

- a **connector** in `rayfin/rayfin.yml`, which lets the app run queries on it;
- an entry in **`RAYFIN_PUBLIC_MODELS`**, which is what the model picker lists.

The repository ships with one connector, `model1`. Its ids are placeholders that are filled from `rayfin/.env`. You add a connector for each further semantic model.

## Find a Semantic Model's IDs

=== "CLI"

    ```bash
    npx rayfin connector search "<semantic model name>" --workspace-id <workspace-id> --type fabric-semanticmodel --json
    ```

=== "Address"

    Read them from the semantic model's address in Fabric: the workspace id follows `/groups/`, and the semantic model id is the next id in the address.

## Your First Semantic Model

Put its ids in `rayfin/.env`:

```plaintext title="rayfin/.env"
RAYFIN_MODEL1_WORKSPACE_ID=<workspace-id>
RAYFIN_MODEL1_ITEM_ID=<semantic-model-id>

# connectorName|Display name|Workspace name|workspaceId|modelId
RAYFIN_PUBLIC_MODELS=model1|<Display name>|<Workspace name>|<workspace-id>|<semantic-model-id>
```

## Add Another Semantic Model

Do this for each further semantic model. It can be in the same workspace or another one.

1. Add a connector, with a name of your choice:

    ```bash
    npx rayfin connector add --type fabric-semanticmodel --workspace-id <workspace-id> --item-id <semantic-model-id> --name model2
    ```

    The CLI creates `rayfin/connectors/model2`, and adds the connector to `rayfin/rayfin.yml` and `src/lib/connectors.ts`.

    ```diff
     📁 rayfin
     ├── 📁 connectors
     │   ├── 📁 model1
    +│   └── 📁 model2
     └ rayfin.yml
    ```

2. In `rayfin/rayfin.yml`, replace the two ids the CLI wrote with placeholders, so that no id is committed:

    ```diff title="rayfin/rayfin.yml"
     - name: model2
       config:
    -    workspaceId: <workspace-id>
    -    itemId: <semantic-model-id>
    +    workspaceId: ${RAYFIN_MODEL2_WORKSPACE_ID}
    +    itemId: ${RAYFIN_MODEL2_ITEM_ID}
    ```

3. Put the ids in `rayfin/.env`, and add the semantic model to the list after a `;`:

    ```plaintext title="rayfin/.env"
    RAYFIN_MODEL2_WORKSPACE_ID=<workspace-id>
    RAYFIN_MODEL2_ITEM_ID=<semantic-model-id>

    RAYFIN_PUBLIC_MODELS=model1|<Display name>|<Workspace name>|<workspace-id>|<semantic-model-id>;model2|<Display name>|<Workspace name>|<workspace-id>|<semantic-model-id>
    ```

## Remove a Semantic Model

```bash
npx rayfin connector remove model2
```

Then take its two ids out of `rayfin/.env` and its entry out of `RAYFIN_PUBLIC_MODELS`.

## Check, Then Deploy

```bash
npm run check:registry
```

The ids appear twice, once for the connector and once for the model picker and the Excel exports. This check fails if the two disagree. It also runs at the start of every deployment.

A change to the registered semantic models takes effect when you [deploy](index.md#deploy) again.

## Access

Registering a semantic model does not give anyone access to it. Queries run as the signed-in viewer, who needs Read and Build permission on it. See [Permissions](../reference/permissions.md).
