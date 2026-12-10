# Spec Delta

## ADDED Requirements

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
