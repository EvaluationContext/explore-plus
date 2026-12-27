# Explore+

[![Version](https://img.shields.io/github/v/release/EvaluationContext/explore-plus?label=version&color=teal)](https://github.com/EvaluationContext/explore-plus/releases/latest) [![Docs](https://img.shields.io/badge/docs-evaluationcontext.com-teal)](https://evaluationcontext.com/explore-plus/) [![Try it](https://img.shields.io/badge/try%20it-in%20your%20browser-teal)](https://evaluationcontext.com/explore-plus/try-it/) [![Fabric App](https://img.shields.io/badge/Fabric%20App-Rayfin%20SDK-blue)](https://learn.microsoft.com/en-us/fabric/apps/overview) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

![Explore+: explore your model in Fabric, take it to Excel. A DAX query above the same result as an Excel table](docs/assets/images/social-card.png)

A Fabric-native way to explore a Power BI semantic model and take the result to Excel: build the query in Fabric, send it to Excel, and open it again to change it.

## Project Overview

Explore+ is a [Fabric App](https://learn.microsoft.com/en-us/fabric/apps/overview), built with the Rayfin SDK, that you deploy to your own workspace. You pick a semantic model, build a DAX query in a builder shaped like [DAX Studio's](https://daxstudio.org/docs/features/query-builder/) or write it in the editor, read the result as a table or a chart, and export it to Excel as a copy, a linked table or a PivotTable on the model. A linked workbook opens in the app again with its builder. Queries run as you, and saved queries are kept in your browser: the app has no database, which keeps its capacity cost low and lets it run in a Power BI Pro workspace.

It is a community project. It is not a Microsoft product and is not affiliated with Microsoft.

![The builder beside the DAX it generated, with the result below as a table and a chart](docs/assets/screenshots/builder-dax.png)

## Documentation

The guide is at [evaluationcontext.com/explore-plus](https://evaluationcontext.com/explore-plus/):

- [Home](https://evaluationcontext.com/explore-plus/): what Explore+ does
- [Try it](https://evaluationcontext.com/explore-plus/try-it/): the app in your browser, on made-up data and connected to nothing
- [Get started](https://evaluationcontext.com/explore-plus/get-started/): install it in Fabric and [register your semantic models](https://evaluationcontext.com/explore-plus/get-started/models/)
- [Using Explore+](https://evaluationcontext.com/explore-plus/using/): the screen, the builder, the DAX editor, results and visuals, saved queries and [Excel](https://evaluationcontext.com/explore-plus/using/excel/)
- [Reference](https://evaluationcontext.com/explore-plus/shortcuts/): keyboard shortcuts, [permissions](https://evaluationcontext.com/explore-plus/reference/permissions/) and [limits](https://evaluationcontext.com/explore-plus/reference/limits/)
- [Contributing](https://evaluationcontext.com/explore-plus/contributing/): where the code is, how a change is checked, and [local development](https://evaluationcontext.com/explore-plus/local-development/)
- [Changelog](https://evaluationcontext.com/explore-plus/changelog/): what each version holds

## Installation

You need Node.js 22 or later, and a Fabric workspace you can deploy a Fabric App to.

```bash
git clone https://github.com/EvaluationContext/explore-plus
cd explore-plus
npm install
npx rayfin login
npx rayfin up --workspace-id <workspace-id>
```

Before you deploy, list the semantic models the app can query in `rayfin/models.yml` and run `npm run models`. Sign-in needs one more step after the first deployment. [Get started](https://evaluationcontext.com/explore-plus/get-started/) has both. Nothing that identifies your tenant is committed.

To run it with no Fabric tenant, against made-up models and data:

```bash
npm install
npm run dev
```

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says how to send a change: fork, branch, pull request. [Contributing](https://evaluationcontext.com/explore-plus/contributing/) on the site has the layout of the code, the checks to run and how the docs site is built. The requirements and the design decisions are in [openspec/](openspec/). Problems and ideas go to [issues](https://github.com/EvaluationContext/explore-plus/issues), and security problems to a private report: see [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE).

The sign-in and Rayfin client wiring comes from Microsoft's Rayfin data app template, also under the MIT licence, and keeps Microsoft's copyright lines.
