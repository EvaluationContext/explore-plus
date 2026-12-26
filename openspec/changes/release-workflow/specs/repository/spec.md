# Spec Delta

## ADDED Requirements

### Requirement: A version tag publishes a release
When the owner pushes a tag that is a version number, a workflow SHALL publish a GitHub release for that commit, with the version's changelog entry as its notes. It SHALL publish nothing unless the commit is on `main`, the checks required for `main` have passed on it, and the tag is the version in `package.json`, in the lockfile and in a changelog entry. The job that publishes SHALL run no code from the repository.

#### Scenario: Releasing a version
- **WHEN** the owner tags a commit of `main` that passed the checks with the version it carries
- **THEN** a release with that number is published, and its notes read as the changelog entry does, with links that open the site's pages

#### Scenario: A tag that does not match
- **WHEN** a tag is pushed whose number is not the version in `package.json`, or has no changelog entry
- **THEN** the workflow fails and says which file disagrees, and no release is published

#### Scenario: A commit that was not checked
- **WHEN** a tag is pushed on a commit that is not on `main`, or on which a required check failed or has not finished
- **THEN** the workflow fails and says why, and no release is published

#### Scenario: Finding out how to release
- **WHEN** the owner opens the contributing guide
- **THEN** it gives the steps from the pull request to the tag, where to try the version first, and what to do when a published version is bad
