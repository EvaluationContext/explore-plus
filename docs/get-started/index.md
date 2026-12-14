---
description: Installing Explore+ in a Fabric workspace, from registering semantic models to deploying with the Rayfin CLI and allowing sign-in
tags:
  - setup
  - deployment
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

??? question "Installing on a Corporate Network"

    `npm install` works with your organisation's npm registry, if npm is set up to use one: it fetches each package from that registry rather than from the address in `package-lock.json`. Every version in the lockfile is at least 7 days old when it is committed, to give a registry time to take it in.

    - **"Version not found" (E404) from your registry.** Your registry has not taken that version in yet, or holds new releases back for longer. Ask whoever runs it to let the version through, or try again later.
    - **A TLS or certificate error.** Your network inspects HTTPS traffic, or blocks the public registry. Ask your IT team for the proxy and certificate settings npm needs, such as `proxy`, `https-proxy` and `cafile`, or `NODE_EXTRA_CA_CERTS`. Do not turn off `strict-ssl`.

## Sign In

```bash
npx rayfin login
```

!!! info "`npx rayfin`"

    After `npm install`, `npx rayfin` runs the project's own Rayfin CLI, and not a package of the same name from the public registry.

## Register Your Semantic Models

!!! warning "Before You Deploy"

    Explore+ can query the semantic models you register with it, and no others. List them in `rayfin/models.yml` and run `npm run models`: [Register Semantic Models](models.md).

    Without this step, the deployment build stops and says so.

## Deploy

```bash
npx rayfin up --workspace-id <workspace-id>
```

## Allow Sign-In

A deployed app only accepts sign-in from its own address, and you only learn that address from the first deployment, so you deploy twice.

The first deployment prints the address as the **Static Hosting URL**. It also writes that address, and two localhost addresses, into `rayfin/rayfin.yml`. Put the address in `rayfin/.env`:

```plaintext title="rayfin/.env"
RAYFIN_HOSTED_ORIGIN=<the Static Hosting URL, without a path>
```

Then undo the CLI's edit to `rayfin/rayfin.yml`, write your semantic models' connectors into it again, and deploy again:

```bash
git checkout rayfin/rayfin.yml
npm run models
npx rayfin up --workspace-id <workspace-id>
```

Open **explore-plus** from the workspace in the Fabric portal and pick a semantic model.
