# Contributing to Explore+

Bug reports, ideas and pull requests are welcome. Explore+ is a community project with one maintainer, so a short issue before a large change saves us both time.

- A bug or an idea: [open an issue](https://github.com/EvaluationContext/explore-plus/issues/new/choose).
- A security problem: see [SECURITY.md](SECURITY.md). Do not open an issue for it.

## Making a Change

1. Fork the repository and make a branch in your fork.
2. Make the change, with the checks below passing.
3. Open a pull request to `main`. The same checks run on it, and the maintainer reviews and merges it.

Only the maintainer pushes to `main` directly.

## Running It

You need Node.js 22 or later. No Fabric tenant is needed: the app starts in fixture mode, on made-up models and data.

```bash
npm install
npm run dev
```

[Local development](https://evaluationcontext.com/explore-plus/local-development/) says what fixture mode can and cannot do, and how to simulate failures.

## Checks

```bash
npm run lint
npm test        # unit tests
npm run e2e     # browser tests, in the Microsoft Edge installed on your machine
```

If you change the documentation, build it too. It needs Python:

```bash
pip install -r requirements-docs.txt
npm run docs:build
```

## What a Change Needs

- **Nothing that identifies a tenant.** No workspace, model, tenant or app ids, no hosted app address, and no real workspace or model names, in code, tests, docs, screenshots or commit messages.
- **The app only reads.** It runs DAX queries as the signed-in viewer and never changes a model.
- **A spec.** What the app does is written down in [openspec/](openspec/) as requirements with scenarios. If your change alters behaviour, add or correct the scenario that describes it.
- **Dependencies at least 7 days old.** `.npmrc` sets `min-release-age=7`, which npm 11 applies when it resolves a version, so that a corporate registry has had time to take in every version in the lockfile. Do not ask for a newer version in `package.json` than the hold allows.
- **Few, meaningful tests.** One test per behaviour someone depends on.
- **Docs that are still true.** If a viewer would notice the change, update the page under `docs/`.

[Contributing](https://evaluationcontext.com/explore-plus/contributing/) on the site has the layout of the code and how the site is built.

## Licence

Explore+ is under the [MIT licence](LICENSE). By opening a pull request you agree that your contribution is too.
