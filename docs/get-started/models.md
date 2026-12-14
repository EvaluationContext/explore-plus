---
description: Register one or more Power BI semantic models with Explore+, so they appear in its model picker
tags:
  - setup
  - models
---

# Register Semantic Models

Explore+ can query the semantic models you register with it, and no others. A viewer picks one of them in the model picker.

![The model picker listing four registered semantic models under their workspaces, one of them unavailable because the viewer lacks Build permission](../assets/screenshots/model-picker.png)

You list the semantic models in one file, `rayfin/models.yml`, and run one command, which writes the app's configuration from it.

![rayfin/models.yml goes into npm run models, which writes connectors with placeholders into rayfin/rayfin.yml and the ids into rayfin/.env, and the deployment checks both before it deploys](../assets/diagrams/register-models.svg)

## List Your Semantic Models

Copy the example:

```bash
cp rayfin/models.example.yml rayfin/models.yml
```

Then list each semantic model with a short name you choose and its two ids. They can be in the same workspace or in different ones.

```yaml title="rayfin/models.yml"
models:
  - id: sales
    workspaceId: <workspace-id>
    modelId: <semantic-model-id>
  - id: finance
    workspaceId: <workspace-id>
    modelId: <semantic-model-id>
```

| Key | What it is |
| --- | --- |
| `id` | A short name you choose: letters, digits, `-` and `_`. The app's configuration calls the semantic model by it, as its connector name. Saved queries are kept under it, so do not change it once the app is in use. |
| `workspaceId` | The workspace the semantic model is in. |
| `modelId` | The semantic model. |
| `name` | What the picker calls the semantic model. Leave it out to use its name in Fabric. |
| `workspace` | What the picker calls the workspace. Leave it out to use its name in Fabric. |

### Find a Semantic Model's IDs

=== "CLI"

    ```bash
    npx rayfin connector search "<semantic model name>" --all-workspaces --type fabric-semanticmodel --json
    ```

    Each result's `workspaceId` and `itemId` are the two ids.

=== "Address"

    Read them from the semantic model's address in Fabric: the workspace id follows `/groups/`, and the semantic model id is the next id in the address.

## Write the Connectors

```bash
npm run models
```

The command:

1. checks every entry, and stops on any that is malformed, naming it;
2. looks each semantic model up in Fabric as you, and stops if one cannot be found, naming the id to check;
3. writes the names you left out into `rayfin/models.yml`;
4. writes a connector for each semantic model into `rayfin/rayfin.yml`, with placeholders in place of its ids, and the ids and the picker's list into `rayfin/.env`.

When it stops, it has written nothing.

```plaintext
✔ 2 models registered in rayfin/rayfin.yml and rayfin/.env:
  sales                Sales  (Sales Analytics)
  finance              Finance  (Finance Reporting)
```

Then [deploy](index.md#deploy). A change to the registered semantic models takes effect when you deploy again.

!!! note "`rayfin/rayfin.yml` in Your Clone"

    The connectors the command writes are your deployment's own. They hold placeholders, and the ids are in `rayfin/models.yml` and `rayfin/.env`, which git ignores, so no id is committed. Before you pull a newer version, put the file back as it was, then write the connectors again: see [Update](index.md#update).

## Add or Remove a Semantic Model

Add or remove its entry in `rayfin/models.yml`, run `npm run models`, and deploy.

!!! warning "Renaming an `id`"

    Saved queries are kept in each viewer's browser under the `id`. If you change an `id`, its viewers' saved queries stay under the old one, and `npm run models` warns you.

## Moving From `RAYFIN_PUBLIC_MODELS`

If your clone was deployed when models were listed in `RAYFIN_PUBLIC_MODELS` in `rayfin/.env`, run `npm run models`. Its first run makes `rayfin/models.yml` from that list.

## Deployment Check

Every deployment build runs `npm run models check` first. It needs no network and writes nothing. It stops the build when:

- there is no `rayfin/models.yml`;
- an entry is malformed;
- `rayfin/rayfin.yml` or `rayfin/.env` no longer match `rayfin/models.yml`, because the file was changed and `npm run models` was not run.

Each message says what to fix.

## Unavailable Semantic Models

| The picker says | What it means |
| --- | --- |
| No models are registered with this app | The app was deployed with no semantic model. List some in `rayfin/models.yml`, run `npm run models` and deploy. |
| You need Build permission on this model | The service refused the viewer, usually because they lack Read and Build permission on the semantic model. A tenant setting that is off is refused the same way, so the service's own message is shown under the hint. See [Permissions](../reference/permissions.md). Once it is fixed, choose **Retry**. |
| Any other message | The access check could not be completed, for example because the service could not be reached. Choose **Retry**. |

## Access

Registering a semantic model does not give anyone access to it. Queries run as the signed-in viewer, who needs Read and Build permission on it. See [Permissions](../reference/permissions.md).
