# Spec Delta

## ADDED Requirements

### Requirement: The site has a changelog
The site SHALL have a Changelog page with one entry per version, newest first. An entry SHALL be headed with the version and the month it was made, SHALL say in a paragraph what the version is, and SHALL list what it holds under headings, each item starting with a short statement in bold and ending with a link to the page that covers it. A version SHALL be linked to its GitHub release only once that release exists. `package.json` SHALL carry the version of the newest entry.

#### Scenario: Reading what a version holds
- **WHEN** a reader opens the Changelog
- **THEN** the newest version is first, with its number and month, a paragraph on what it is, and headed lists of what it holds, each item linking to the page that covers it

#### Scenario: A version that has not been released
- **WHEN** an entry's version has no GitHub release
- **THEN** its heading is not a link, and the entry says the version has not been tagged

#### Scenario: A version that has been released
- **WHEN** an entry's version has a GitHub release
- **THEN** its heading links to that release

#### Scenario: Asking a clone which version it is
- **WHEN** someone reads `package.json` in a clone of `main`
- **THEN** its version is the version of the Changelog's newest entry

#### Scenario: What has not been confirmed
- **WHEN** an item covers something that has not been confirmed in a deployed app
- **THEN** the item says so or links to where the site says so, and does not state it as confirmed

## MODIFIED Requirements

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
