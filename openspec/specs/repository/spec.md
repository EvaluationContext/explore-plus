# repository Specification

## Purpose

The repository is public. This says what may be in it, how a change reaches `main`, and what a stranger finds when they want to contribute or report a problem.

## Requirements

### Requirement: The public history starts from one commit
The repository SHALL be published with a single commit on `main`, named `init`, authored by the owner, whose message names no tool. Earlier commits SHALL NOT be pushed.

#### Scenario: Reading the history
- **WHEN** a visitor looks at the history of `main` when the repository is first published
- **THEN** it has one commit, `init`, with one author and no co-author or tool credit

#### Scenario: Nothing from a deployment is in the commit
- **WHEN** the commit is made on a machine that has deployed the app
- **THEN** it holds no env file, deployment record, build output or test output, and no tracked file holds a workspace, model, tenant or app id, a hosted app address, or a real workspace or model name

### Requirement: A stranger can contribute through a fork
The repository SHALL say how to contribute, and SHALL give a contributor a template for a pull request and forms for a bug and an idea.

#### Scenario: Finding out how to contribute
- **WHEN** a visitor opens the contributing guide
- **THEN** it says to fork the repository and open a pull request to `main`, how to run the app with no tenant, which checks to run, and that nothing that identifies a tenant may be in a change

#### Scenario: Opening a pull request
- **WHEN** a contributor opens a pull request
- **THEN** its description starts from a template that asks what changed and why, and lists the checks, the spec, the docs and the rule about tenant details

#### Scenario: Reporting a bug
- **WHEN** a visitor opens a new issue
- **THEN** they can choose a bug or an idea, and the bug form warns against pasting ids, addresses or real data

### Requirement: Only the owner changes main directly
Changes to `main` by anyone other than the owner SHALL arrive as a pull request that has passed the checks. Force pushes to `main` and deleting it SHALL be blocked.

#### Scenario: A contributor who is not a collaborator
- **WHEN** someone with no write access wants to change the project
- **THEN** their only route is a pull request from a fork, which the owner reviews and merges

#### Scenario: The owner
- **WHEN** the owner pushes to `main`
- **THEN** the push is accepted without a pull request

#### Scenario: The rule can be read and applied
- **WHEN** the owner sets up the repository
- **THEN** the rule for `main` is a file in the repository in the form GitHub imports

### Requirement: Every pull request is checked without secrets
A workflow SHALL run lint, the type check, the unit tests, the documentation build and the browser tests on every pull request and on every push to `main`. It SHALL run with a read-only token and no secrets, so that code from a fork cannot write to the repository or deploy.

#### Scenario: A pull request from a fork
- **WHEN** a pull request is opened from a fork
- **THEN** the checks run on its code with a token that can only read, and nothing is deployed

#### Scenario: A failing check
- **WHEN** lint, the type check, a unit test, the documentation build or a browser test fails
- **THEN** the pull request cannot be merged by anyone but the owner

### Requirement: A workflow job holds only the rights its steps need
A job that installs packages or runs code from the repository SHALL run with a token that can only read. The right to publish the documentation site SHALL be held only by a job that publishes what an earlier job built and runs nothing else. Every action a workflow uses SHALL be named by its commit.

#### Scenario: Building the site
- **WHEN** the documentation workflow installs packages and builds the site and the demo
- **THEN** the job doing so cannot publish the site or write to the repository

#### Scenario: Publishing the site
- **WHEN** the built site is published
- **THEN** the job that publishes it installs no package and runs no code from the repository

#### Scenario: An action's tag is moved
- **WHEN** the owner of an action moves a version tag to another commit
- **THEN** the workflows go on running the commit they name, until someone changes it

### Requirement: Security problems are reported privately
The repository SHALL have a security policy that tells a reporter to use GitHub's private reporting and not an issue, and says what the project covers.

#### Scenario: Reporting a vulnerability
- **WHEN** someone finds a security problem
- **THEN** the security policy sends them to the private report form, and tells them not to include tenant ids or data

#### Scenario: Knowing what is covered
- **WHEN** a reporter reads the policy
- **THEN** it says the project covers this repository's code and its documentation site, and that problems in Fabric, Power BI, the Rayfin SDK or DAX Formatter go to their owners
