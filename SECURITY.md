# Security

## Reporting a Problem

Report it privately with [Report a vulnerability](https://github.com/EvaluationContext/explore-plus/security/advisories/new) on the repository's Security tab. Do not open an issue or a pull request for it.

Say what you found, how to reproduce it and what it lets someone do. Leave out workspace, model and tenant ids, hosted app addresses and real data. The demo and fixture mode run on made-up data and are the best place to show a problem.

Explore+ is a community project with one maintainer. There is no bounty and no promised response time.

## Scope

- The code on `main`, and the newest version in the [Changelog](https://evaluationcontext.com/explore-plus/changelog/).
- The documentation site and the demo it embeds.

Problems in Microsoft Fabric, Power BI or the Rayfin SDK go to Microsoft, and problems in DAX Formatter go to SQLBI.

## Expected Behaviour

A report is most useful when it shows one of these being broken:

- Queries run as the signed-in viewer, with that viewer's permissions on the model. The app only reads: it runs DAX queries and never changes a model.
- Query text leaves Fabric in one place only, the Format command, after the viewer agrees.
- A deployed app accepts sign-in from its own address and nowhere else.
- Saved queries, versions, recent runs and settings are kept in the viewer's browser.
- Nothing that identifies a tenant is in the repository, the site or the demo.
