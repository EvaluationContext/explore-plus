---
description: What you need on a semantic model to query it from Explore+, and what each level of permission changes in the app
tags:
  - permissions
  - models
---

# Permissions

Every query runs as you, so your permission on each semantic model decides what you can do. Access to the app gives you none.

| On the model you have | In Explore+ |
|---|---|
| No Build permission | The model is listed as unavailable: "You need Build permission on this model." |
| Read and Build | You can select the model and run DAX queries. |
| Write | The model also returns measure definitions: completion shows a measure's expression, and Define measure works. |

- The tenant setting [**Semantic Model Execute Queries REST API**](https://learn.microsoft.com/en-us/fabric/admin/service-admin-portal-integration#semantic-model-execute-queries-rest-api) must be on.
- Explore+ only runs DAX queries. It cannot change a model, and a measure you define in a query exists for that run only.
- You can only query models the app owner has registered ([register semantic models](../get-started/models.md)).
- If the model's metadata cannot be read for you, the Data pane, the builder and the model view are unavailable. The editor still runs queries.

!!! info "Not checked yet"

    Two things on this page have not been confirmed in a deployed app: that a viewer with only Build permission gets the model's tables and fields, and that results follow each viewer's own access. See [Platform Checks](limits.md#platform-checks).
