# app-demo Specification

## Purpose

The demo is a copy of the app that runs inside the documentation site, so that a visitor can get a feel for how Explore+ works without a Fabric tenant, a semantic model or a deployment.

## Requirements

### Requirement: The site embeds a working copy of the app
The site SHALL have a "Try it" page that shows the app running in the page, as large as the layout allows, with a link to open it on its own. The home page's main call to action SHALL lead to it.

#### Scenario: Trying the app
- **WHEN** a visitor opens the "Try it" page
- **THEN** the app loads in the page, with its Queries pane, Data pane, builder, DAX editor and results, and can be used with the mouse and keyboard

#### Scenario: Building and running a query
- **WHEN** the visitor ticks fields in the Data pane and runs the query in the demo
- **THEN** the builder writes the DAX and a result is shown, as in the app

#### Scenario: Opening it on its own
- **WHEN** the visitor follows the link to open the demo on its own
- **THEN** the same app opens as a full page

#### Scenario: The demo has not been built
- **WHEN** a contributor previews the site on their machine and opens the "Try it" page before the demo has been built, or after the preview has emptied the built site
- **THEN** the page says the demo has not been built and names the command that builds it, in place of a "not found" page in the frame

### Requirement: The demo runs on made-up data and connects to nothing
The demo SHALL use only the app's made-up models and data, SHALL keep saved queries and settings in the visitor's browser, and SHALL NOT make a request to Fabric, Power BI, a semantic model, the Rayfin backend, DAX Formatter or any other host than the site itself. The demo SHALL NOT hand out a workbook connected to one of its made-up models, which Excel could not load. The page SHALL say so in one line.

#### Scenario: No outside requests
- **WHEN** a visitor loads the demo, builds a query, runs it, opens the model view and presses Format
- **THEN** the browser makes no request to any host other than the one serving the site

#### Scenario: Format is off
- **WHEN** the visitor looks at Format in the demo
- **THEN** the button is disabled and says formatting is turned off, and the Format key does nothing

#### Scenario: Exports that connect to a model are off
- **WHEN** the visitor opens the Export menu in the demo
- **THEN** Linked table and PivotTable on the model are listed as unavailable and say that the demo's models are made up, choosing either downloads nothing, and Copy to clipboard and Static work as in the app

#### Scenario: Said on the page
- **WHEN** a visitor reads the "Try it" page
- **THEN** one line says the demo runs on made-up data in their browser and does not connect to Fabric

#### Scenario: The demo does not disturb the site
- **WHEN** a visitor uses the demo and then goes to another page of the site
- **THEN** that page looks and behaves as it would have without the demo

### Requirement: The demo build can carry nothing from a deployment
The demo SHALL be produced by a build of the app that reads no env file, so that ids, addresses, keys and model names from a deployment on the builder's machine cannot be in it, and that uses relative paths, so that it runs from whatever folder the site serves it in.

#### Scenario: Built on a machine that has deployed the app
- **WHEN** the demo is built on a machine whose env files hold a deployment's details
- **THEN** the built files contain none of those details and no list of registered models

#### Scenario: Served from a subfolder
- **WHEN** the site is served under a path such as `/explore-plus/`
- **THEN** the demo under it loads its scripts, styles, editor worker and icon font

#### Scenario: Rebuilt when the app changes
- **WHEN** the app's source changes on the `main` branch
- **THEN** the published demo is rebuilt from it with the site

### Requirement: The demo's sample query is charted with numbers that agree with its table
The demo SHALL answer a visual's own query for its sample query, by year, by category and with no column, from recorded results worked out from the sample query's rows: total sales added up, and margin % as the margin of the whole group over its sales. For any other query the demo's numbers stay made up.

#### Scenario: A chart by category beside the table by year and category
- **WHEN** a visitor runs the demo's sample query, turns the Visual on and charts total sales by category alone
- **THEN** each category's value is the sum of its two years in the table

#### Scenario: A measure that does not add up
- **WHEN** the visitor charts margin % by category alone
- **THEN** each category's value is the margin of both years over the sales of both years, not the sum of the two years' margin %
