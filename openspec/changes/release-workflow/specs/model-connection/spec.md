# Spec Delta

## MODIFIED Requirements

### Requirement: The tests catch an id about to be committed
The unit tests SHALL fail when a file in the repository, or a new file that version control does not ignore, holds a GUID that is neither made up nor a published constant the app needs, and SHALL name the file and the line. They SHALL also fail when the app's configuration is about to be committed, or is committed, with a connector in it.

#### Scenario: A GUID about to be committed
- **WHEN** a file that version control does not ignore holds a GUID that is not made up and not a listed constant, and the unit tests run
- **THEN** the tests fail and name the file and the line

#### Scenario: Made-up ids and published constants
- **WHEN** a file holds a made-up id written with few different digits, or a listed Microsoft constant
- **THEN** the tests pass

#### Scenario: A deployment's connectors
- **WHEN** the person deploying has written their connectors into the app's configuration, and the unit tests run
- **THEN** the tests pass while the change is only on their machine, and fail once it is staged or committed
