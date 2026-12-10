---
description: Installing Explore+ in a Fabric workspace, from registering semantic models to deploying with the Rayfin CLI and allowing sign-in
tags:
  - setup
  - deployment
hide:
  - navigation
---

# Install in Fabric

Explore+ is a [Fabric App](https://learn.microsoft.com/en-us/fabric/apps/overview). You deploy it to your own workspace from a clone of the repository.

!!! tip "Prerequisites"

    - **A Fabric workspace** you can create items in, Pro or on a capacity.
    - The tenant settings **Fabric Apps** and [**Semantic Model Execute Queries REST API**](https://learn.microsoft.com/en-us/fabric/admin/service-admin-portal-integration#semantic-model-execute-queries-rest-api) turned on.
    - **Read and Build** permission on each semantic model you register.
    - **Node.js 22+** and **git**.

## Clone and Install

```bash
git clone https://github.com/EvaluationContext/explore-plus
cd explore-plus
npm install
```

## Sign In

```bash
npx rayfin login
```

!!! info "`npx rayfin`"

    After `npm install`, `npx rayfin` runs the project's own Rayfin CLI, and not a package of the same name from the public registry.

## Register Your Semantic Models

!!! warning "Before You Deploy"

    Explore+ can query the semantic models you register with it, and no others. Each one is a few lines in `rayfin/.env`: [Register Semantic Models](models.md).

    Without this step, the model picker has nothing to list.

## Deploy

```bash
npx rayfin up --workspace-id <workspace-id>
```

## Allow Sign-In

The first deployment prints the app's address as the **Static Hosting URL**. It also writes that address, and two localhost addresses, into `rayfin/rayfin.yml`. Put the address in `rayfin/.env`:

```plaintext title="rayfin/.env"
RAYFIN_HOSTED_ORIGIN=<the Static Hosting URL, without a path>
```

Then undo the CLI's edit to `rayfin/rayfin.yml` and deploy again:

```bash
git checkout rayfin/rayfin.yml
npx rayfin up --workspace-id <workspace-id>
```

Open **explore-plus** from the workspace in the Fabric portal and pick a semantic model.
