# docs-site Specification

## Purpose

The documentation site tells someone what Explore+ does, lets them try it, and shows them how to run, deploy and contribute to it, without needing a Fabric tenant to find out.

## Requirements

### Requirement: The site is built from the repository and published under evaluationcontext.com
The site SHALL be built with Zensical from the `docs/` folder and one configuration file at the repository root, and SHALL be published to GitHub Pages by a workflow, so that it is served under `evaluationcontext.com` at the repository's name.

#### Scenario: A change to the docs is published
- **WHEN** a commit that changes the docs, the site configuration or the app's source reaches the `main` branch
- **THEN** the workflow builds the site and the demo and publishes them, with no manual step

#### Scenario: A broken link stops the build
- **WHEN** a page links to a page, anchor or image that does not exist
- **THEN** the build fails and nothing is published

#### Scenario: The site is built locally
- **WHEN** a contributor follows the build steps in the contributing page
- **THEN** the same site and demo are produced on their machine, in a folder that git ignores

### Requirement: The site is designed and structured in sections
The site SHALL have a designed home page, navigation in tabs and sections with an index page for each section, a logo mark, favicon and social card, light and dark palettes with a toggle, search, and previous and next links at the foot of each page. It SHALL use Explore+'s own mark and palette.

#### Scenario: Home page
- **WHEN** a visitor opens the site
- **THEN** they see a designed landing page with a one-line statement of what Explore+ is, a Try it button at the top, and what it does as a short set of cards

#### Scenario: The home page stays short
- **WHEN** a visitor reads to the foot of the home page
- **THEN** the page ends with the cards: there is no status section, no second Try it section, no walk-through of a query and no list of what is not yet verified, and the card about saved queries says they are kept in the browser because the app has no database, by design

#### Scenario: Finding a page
- **WHEN** a visitor looks for how to do something
- **THEN** the navigation shows the sections Try It, Get Started, Using Explore+, Reference and Contributing, each section opening on an index page that lists what is in it, and after them the Changelog, which is one page

#### Scenario: Get started is about Fabric
- **WHEN** a visitor opens Get started
- **THEN** it shows how to install Explore+ in a Fabric workspace, step by step, and a page on registering one, two or more semantic models; running it on your own machine is under Contributing

#### Scenario: Registering is not missed
- **WHEN** a reader follows the install steps on Get started
- **THEN** the step that registers semantic models stands out in a warning, between signing in and deploying, which says it has to be done before the deployment

#### Scenario: Semantic models are called that
- **WHEN** a reader reads the Get started pages
- **THEN** the text and headings say "semantic model", not "model" on its own; "model picker" stays, as that is the control's name in the app

#### Scenario: Light and dark
- **WHEN** a visitor switches between light and dark
- **THEN** every page, including the home page, is legible and styled in both

#### Scenario: Phone width
- **WHEN** the site is opened at phone width
- **THEN** the pages do not scroll sideways and the navigation is reachable

### Requirement: The text is minimal and simple
Each page SHALL say what a reader needs in order to do the thing the page is about, in short plain sentences, and no more. The site SHALL NOT have a "Why" page, background essays, or the same explanation on more than one page.

#### Scenario: A task page
- **WHEN** a reader opens a page about a task, such as building a query or deploying the app
- **THEN** the page leads with one sentence on what the task is and gives the steps, with a screenshot where it helps, without background that the steps do not need

#### Scenario: No Why page
- **WHEN** a visitor looks through the navigation
- **THEN** there is no page explaining why the project exists; the home page says what Explore+ is for in a sentence

#### Scenario: Research stays out of the way
- **WHEN** a reader wants the limits of the app
- **THEN** they find a short reference page, and the longer feasibility research is not presented as site content

### Requirement: Pages follow the conventions of the owner's blog
The pages SHALL follow the post template of the Evaluation Context blog where it applies to documentation: headings, code, tabs, diffs, admonitions, tables, links to sources and page descriptions.

#### Scenario: Headings
- **WHEN** a reader scans a page or the navigation
- **THEN** page titles, section headings and navigation labels are in Title Case, and a section heading is a short noun or, on a page of steps, a short instruction, and never a question or a clause

#### Scenario: DAX the app writes is shown
- **WHEN** a page describes DAX that the app writes
- **THEN** the DAX is shown, as the app writes it for the demo's made-up model, in a tab beside the picture or under the description it belongs to

#### Scenario: Code blocks
- **WHEN** a page shows code or the contents of a file
- **THEN** the block names its language, a block of a file's contents carries the file's name, a change to a file or folder is shown as a diff, and a DAX keyword named in a sentence is highlighted

#### Scenario: Sources are linked
- **WHEN** a page names another product or service, or says that something is documented
- **THEN** the name or the claim links to its source, and a file that is in the repository and not on the site links to the repository

#### Scenario: DAX Formatter
- **WHEN** a page mentions DAX Formatter
- **THEN** the mention is a link to daxformatter.com with an icon before the name

#### Scenario: Admonitions
- **WHEN** a page uses an admonition
- **THEN** it is `info` for an aside, `tip` for a hint, `warning` for something that can cost the reader work or data, or `quote` for quoted documentation, and what a reader must do is in the page's own text

#### Scenario: What has been checked is in one place
- **WHEN** a reader wants to know what has been confirmed in a deployed app
- **THEN** Limits has one table that marks each question as confirmed, not so, or not known, and other pages link to it and do not repeat it

#### Scenario: Descriptions
- **WHEN** a page has a description
- **THEN** it is one line with no full stop

### Requirement: The site says only what is true and nothing about a tenant
The site SHALL describe the app as it is today, SHALL state plainly what has not been verified in a deployed app, and SHALL NOT contain anything that identifies a tenant: no workspace, model, tenant or app ids, no hosted app address, and no real workspace or model names.

#### Scenario: Unverified behaviour
- **WHEN** a page covers something that depends on Fabric or Excel and has not been confirmed
- **THEN** the page says it has not been confirmed

#### Scenario: Screenshots
- **WHEN** a page shows the app
- **THEN** the screenshot is of the demo or fixture mode, showing made-up models and data and the app as it currently looks

#### Scenario: The internal checklist
- **WHEN** the site is built
- **THEN** `docs/scenario-checklist.md` is not a page of the site and is not in its search index

### Requirement: The site has a changelog
The site SHALL have a Changelog page with one entry per version, newest first. An entry SHALL be headed with the version and the month it was made, SHALL say in a paragraph what the version is, and SHALL list what it holds under headings, each item starting with a short statement in bold and ending with a link to the page that covers it. A version SHALL be linked to its GitHub release only once that release exists. `package.json` SHALL carry the version of the newest entry.

#### Scenario: Reading what a version holds
- **WHEN** a reader opens the Changelog
- **THEN** the newest version is first, with its number and month, a paragraph on what it is, and headed lists of what it holds, each item linking to the page that covers it

#### Scenario: A version that has not been released
- **WHEN** an entry's version has no GitHub release
- **THEN** its heading is not a link, and the entry says that the version has no release, and whether it is tagged in the repository

#### Scenario: A version that has been released
- **WHEN** an entry's version has a GitHub release
- **THEN** its heading links to that release

#### Scenario: Asking a clone which version it is
- **WHEN** someone reads `package.json` in a clone of `main`
- **THEN** its version is the version of the Changelog's newest entry

#### Scenario: What has not been confirmed
- **WHEN** an item covers something that has not been confirmed in a deployed app
- **THEN** the item says so or links to where the site says so, and does not state it as confirmed

#### Scenario: Work done before a version is tagged
- **WHEN** something is added to the app while the newest version has no tag
- **THEN** it goes into that version's entry, and no new version is numbered for it

### Requirement: The README is the repository's front page and leads to the site
The README SHALL open with the project's name, the link preview image and its purpose in a paragraph, followed by a project overview with a screenshot, the documentation as a list of links to the site's sections, the commands to install it, how to contribute and the licence. What the site already holds SHALL be linked, not repeated.

#### Scenario: Opening the repository
- **WHEN** a visitor opens the repository
- **THEN** the README shows what Explore+ is with a picture of it, that it is a community project, and a link to each section of the site

#### Scenario: Installing from the README
- **WHEN** a reader follows the README's installation commands
- **THEN** they are the same commands as the site's Get started page, which the README links for registering models and allowing sign-in

#### Scenario: The link preview image
- **WHEN** the image is shown, in the README or in a link preview
- **THEN** it carries the home page's message and shows a result as a table going to Excel, and no chart while the result visual is off
