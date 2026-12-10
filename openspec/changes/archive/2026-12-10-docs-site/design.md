# Design

## Context

- The owner's blog runs on Zensical and deploys to GitHub Pages with pinned actions. This site is configured the same way.
- `evaluationcontext.com` is the custom domain of the owner's GitHub Pages user site, so a project repository's site is served at `https://evaluationcontext.com/<repository name>/`.
- The app already has a fixture mode: made-up models, recorded and generated results, saved queries in the browser's local storage, and no network calls. It is what local development and the browser tests use.
- A machine that has deployed the app has `.env.local` with the deployment's ids, addresses and model names. Vite reads that file in every mode.
- This repository has no remote yet.

## Goals / Non-Goals

**Goals:**
- A site someone can read in a few minutes, with an app they can try in the page.
- No route by which anything from a deployment reaches the published site or demo.
- One build that produces both, locally and in the workflow.

**Non-Goals:**
- Versioned documentation, a changelog, analytics or cookie consent.
- A hosted demo that talks to a real model.
- Changing what the deployed app does.

## Decisions

1. **Zensical, configured like the blog.** Same generator, theme features and deploy actions as the owner's blog, so there is one way of doing this across his sites. Alternative considered: a README-only project. Rejected because the request is for a site with a demo.

2. **The demo is the app's fixture mode, built separately.** `vite build --mode demo` sets the mode to fixture at build time, turns Format off, uses relative paths and sets `envDir` to false so no env file is read. Alternatives considered: recording a video or animated walk-through (not interactive); stubbing a backend for the demo (more to maintain, and fixture mode already exists).

3. **The demo is built after the pages, into `site/demo`.** `zensical build --clean` empties `site/`, so the demo is added afterwards. Because the folder does not exist when Zensical checks links, the "Try it" page reaches it with a plain HTML iframe and link, which are checked by hand in the served site.

4. **The demo is embedded in an iframe.** It is a separate document, so its styles, scripts and storage keys cannot affect the docs pages around it.

5. **Explore+ has its own mark and palette.** The palette comes from the app's own colours. No Microsoft, Power BI or Fabric logos.

6. **Files that reuse MIT-licensed work keep its copyright line.** Three files (the site-wide stylesheet, the home page stylesheet and the base template override) reuse parts of an MIT-licensed site by the same author, copyright Zure. Each keeps a one-line copyright and licence notice, which the licence requires.

7. **Long material leaves the site, not the repository.** The feasibility research stays in `docs/` for contributors and is excluded from the build, with a short reference page on limits in its place.

8. **Repository name is one setting.** The repository is `EvaluationContext/explore-plus`, confirmed by the owner, so the site is `https://evaluationcontext.com/explore-plus/`. `site_url`, `repo_url` and `repo_name` in `zensical.toml` hold it in one place.

## Risks / Trade-offs

- **The demo makes the site depend on the app's build.** The docs workflow now installs Node dependencies and builds the app, which is slower and can fail for reasons unrelated to the docs. Accepted: a demo that lags behind the app would mislead.
- **Fixture results are made up.** Numbers in the demo mean nothing and hand-written DAX outside the builder's form is rejected in fixture mode. The page says the data is made up.
- **The demo shares the site's origin.** Its local storage keys sit beside the blog's on `evaluationcontext.com`. The keys are prefixed `explore+/`.
- **Unverified until the repository exists:** the workflow has not run on GitHub, and Pages must be set to "GitHub Actions" as its source.
- **Screenshots go stale.** `npm run docs:screenshots` retakes all of them from the app in demo mode in one step, and refuses to write a picture that is not of fixture data. Nothing forces a retake when the app changes.
