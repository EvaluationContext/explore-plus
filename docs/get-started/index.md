---
description: Installing Explore+ in a Fabric workspace, from registering semantic models and deploying to sharing it, updating it and what it costs in capacity
tags:
  - setup
  - deployment
---

# Install in Fabric

Explore+ is a [Fabric App](https://learn.microsoft.com/en-us/fabric/apps/overview). You deploy it once, from the command line on your own machine, to a workspace. After that, the people who use it only need a browser.

!!! tip "Prerequisites"

    - :material-briefcase-outline: **A Fabric workspace** you can create items in, Pro or on a capacity.
    - :material-toggle-switch-outline: **[Tenant settings](https://learn.microsoft.com/en-us/fabric/admin/about-tenant-settings)**, turned on by a Fabric admin:
        - **Fabric Apps**
        - [**Semantic Model Execute Queries REST API**](https://learn.microsoft.com/en-us/fabric/admin/service-admin-portal-integration#semantic-model-execute-queries-rest-api)
    - :material-shield-key-outline: **Read and Build** permission on each semantic model you register.
    - :material-nodejs: [**Node.js**](https://nodejs.org/) 22 or later and :material-git: [**git**](https://git-scm.com/), on the machine you deploy from. Nobody who uses the app needs them.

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

The workspace id is in the workspace's address in Fabric, after `/groups/`.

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

## Share the App

Members of the workspace can open the app ([Rayfin's documentation](https://rayfin.ai/docs), under permissions). To give anyone else access, share the app with them in Fabric, with **Run and interact** permission.

Access to the app gives no access to a semantic model. Each person needs Read and Build permission on the semantic models they query ([permissions](../reference/permissions.md)).

## Update

A newer version is on the repository's `main` branch ([changelog](../changelog.md)). To move to it, put `rayfin/rayfin.yml` back as it was, pull, write the connectors again and deploy:

```bash
git checkout rayfin/rayfin.yml
git pull
npm install
npm run models
npx rayfin up --workspace-id <workspace-id>
```

Saved queries are kept in each person's browser, so an update leaves them as they were.

## Capacity

Explore+ has no database. In a workspace on a capacity, storing and serving the app's files uses that capacity ([Rayfin's documentation](https://rayfin.ai/docs), under pricing). Each query runs on the semantic model, so it uses the semantic model's capacity, as a report's queries do ([Fabric operations](https://learn.microsoft.com/en-us/fabric/enterprise/fabric-operations)).
