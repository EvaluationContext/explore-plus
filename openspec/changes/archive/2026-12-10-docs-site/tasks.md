# Tasks

## 1. Site and publishing

- [x] 1.1 Add `zensical.toml`, a pinned requirements file for the docs build and `site/` to `.gitignore`; verify `zensical build --clean --strict` passes
- [x] 1.2 Add the GitHub Pages workflow with the same pinned actions as the blog; verify it runs the strict build on pushes to `main` that touch the docs and on manual dispatch
- [x] 1.3 Keep `docs/scenario-checklist.md` and the feasibility research out of the built site; verify neither is a page or in the search index, and that no link from outside `docs/` is broken

## 2. Structure and polish

- [x] 2.1 Build the designed home page with a template override and scoped stylesheet: statement, call to action to the demo, what it does as cards, a screenshot; verify it in light, dark and at phone width
- [x] 2.2 Arrange the navigation as Try it, Get started, Using Explore+, Reference and Contributing, in tabs and sections with an index page per section; verify every page is reachable and there is no Why page
- [x] 2.3 Add Explore+'s own logo mark, favicon, social card and light and dark palettes, with the site-wide stylesheet; verify no Microsoft, Power BI or Fabric mark is used and that files reusing MIT-licensed work keep its copyright line
- [x] 2.4 Turn on search, "edit this page", back to top and footer navigation, and give every page a description and tags; verify on a section index and an inner page

## 3. Content

- [x] 3.1 Cut every page to minimal, simple text: one sentence on what the page is for, then the steps or the reference, with no repetition between pages; verify by reading each page against that rule
- [x] 3.2 Describe the app as it is today, including the filter value list, dragging fields, the model view's collapse and description card, completion in the measure dialog and resizable views; verify each statement against the specs in the `explore-plus-poc` change or the running demo
- [x] 3.3 Retake the site's screenshots from the demo build; verify each shows made-up data and the current UI
- [x] 3.4 State plainly what has not been verified in a deployed app, and keep everything tenant-specific off the site; verify with a search of the built site for ids, hosts and real workspace or model names

## 4. Interactive demo

- [x] 4.1 Add `npm run build:demo`: the app in fixture mode, relative paths, no env file read; verify the built files hold no deployment ids, addresses, keys or registered model list when built on a machine that has deployed the app
- [x] 4.2 Build the demo with Format off; verify the Format button is disabled with the reason and the key does nothing
- [x] 4.3 Add the "Try it" page that embeds the demo with a link to open it on its own, and make it the home page's main call to action; verify the demo loads when the site is served under `/explore-plus/`, including the editor's worker and icon font
- [x] 4.4 Build the demo in the workflow after the pages, and rebuild when the app's source changes; verify the path filter and the step order
- [x] 4.5 Verify in the served site that building a query, running it, opening the model view and pressing Format make no request to any host other than the site's, and that the docs pages are unaffected by the demo

## 5. Hosting (needs the repository)

- [x] 5.1 Confirm the repository's owner and name and set `site_url`, `repo_url` and `repo_name` to match (confirmed: `EvaluationContext/explore-plus`); the README's docs link resolves once 5.2 is done
- [x] 5.2 Set the repository's Pages source to "GitHub Actions" and run the workflow; verify the site and the demo load at `https://evaluationcontext.com/<repository name>/` (the source is set, the workflow ran, and `https://evaluationcontext.com/explore-plus/` and its `demo/` answer)

## 6. README and shorter pages

- [x] 6.1 Rewrite the README as the repository's front page: badges, the link preview image, the purpose, a project overview with a screenshot, the documentation as links to the site's sections, installation, contributing and the licence; verify nothing is left in it that the site's Contributing and Local development pages do not hold
- [x] 6.2 Give the link preview image the home page's message and a table in place of the chart, and render it again; verify the picture at 1200 by 630
- [x] 6.3 Cut Install in Fabric down to its commands with a line each: prerequisites, installation, sign in, register, deploy, allow sign-in, and cards to what comes next; verify the page renders in the preview and the link into it from Register semantic models still resolves
- [x] 6.4 Take the "edit this page" button off every page, at the owner's request, with the settings that only it used; verify no page in the preview shows it
- [x] 6.5 Show the model picker on Register semantic models, so the page shows what registering a model produces; verify the picture loads in the preview
- [x] 6.6 Crop the model picker's picture to the picker and what is around it, and let the screenshot script retake named pictures only; verify the cropped picture on Register semantic models and on The screen

## 7. Blog conventions

Review of the pages against the post template in the blog repository.

- [x] 7.1 Put page titles, section headings and navigation labels in Title Case, and rename the headings that are clauses to short nouns; verify the strict build still resolves every link to a renamed heading
- [x] 7.2 Turn on tabs, and show the DAX the builder and the three Define commands write, generated by the app's own code from the Retail Sales fixture; verify the tabs render in the built pages
- [x] 7.3 Show the change to `rayfin/rayfin.yml` and the new connector folder as diffs, name the file on each block of file contents, and highlight DAX keywords named in a sentence
- [x] 7.4 Link the products, services and documentation the pages name, and the repository files that are not on the site; give every mention of DAX Formatter a link and an icon; verify each address answers (every outside address answers, and with `main` pushed so do the nine addresses in the repository)
- [x] 7.5 Use the template's admonition types, move the prerequisites into the page's own text, and keep what has been checked in one table on Limits, marked with icons, with Permissions linking to it
- [x] 7.6 Make every description one line with no full stop, and fix the sentences the review found hard to follow

## 8. The demo in a local preview

The Try it page showed a "not found" page in its frame: starting `zensical serve` empties `site/`, and the demo with it.

- [x] 8.1 Make the Try it page say that the demo has not been built, with the command, when `site/demo` is missing; verify with the demo folder removed and again with it built
- [x] 8.2 Add `npm run docs:build`, which builds the pages and then the demo, and say on the Contributing page that the preview empties `site/`; verify the command leaves both in `site/`
- [x] 8.3 Check the built site as GitHub Pages will serve it: plain files under `/explore-plus/`; verify in a browser that the Try it page loads the demo, a query builds and runs, and no file is missing

## 9. Connected exports in the demo

A Linked table or PivotTable workbook from the demo points at a made-up model, so Excel opens it and fails to load it.

- [x] 9.1 Build the demo with the Linked table and PivotTable on the model exports off, and say so on the Excel page; verify in the built demo that both are listed with the reason and download nothing, that Static still downloads, and that the app outside the demo still offers both

## 10. Registering semantic models on Get started

- [x] 10.1 Put the step that registers semantic models in a warning on Install in Fabric, and say "semantic model" in place of "model" on both Get started pages; verify the strict build resolves the links to the renamed headings and the warning renders in the preview
