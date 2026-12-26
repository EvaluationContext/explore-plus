# Spec Delta

## MODIFIED Requirements

### Requirement: The site has a changelog
The site SHALL have a Changelog page with one entry per version, newest first. An entry SHALL be headed with the version and the month it was made, SHALL say in a paragraph what the version is, and SHALL list what it holds under headings, each item starting with a short statement in bold and ending with a link to the page that covers it. A version SHALL be linked to its GitHub release once that release exists, or from the pull request that makes the version when its release follows the merge. `package.json` SHALL carry the version of the newest entry.

#### Scenario: Reading what a version holds
- **WHEN** a reader opens the Changelog
- **THEN** the newest version is first, with its number and month, a paragraph on what it is, and headed lists of what it holds, each item linking to the page that covers it

#### Scenario: A version that has not been released
- **WHEN** an entry's version has no GitHub release and none is about to be published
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
