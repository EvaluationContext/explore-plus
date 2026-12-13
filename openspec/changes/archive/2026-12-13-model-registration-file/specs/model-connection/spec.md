# Spec Delta

## MODIFIED Requirements

### Requirement: Model picker lists registered models
The system SHALL present the semantic models registered with the app in a picker at the top of the Queries pane, grouped by workspace and searchable by name. The system SHALL NOT offer models that are not registered. The picker SHALL show, for each model, how many saved queries the viewer has on it, and SHALL keep that number right as the viewer saves, duplicates and deletes queries.

#### Scenario: Picker shows registered models by workspace
- **WHEN** the viewer opens the model picker
- **THEN** every registered model is listed under its workspace name, and the currently selected model is marked

#### Scenario: Search narrows the list
- **WHEN** the viewer types part of a model name into the picker's search box
- **THEN** only models whose name contains that text remain listed

#### Scenario: No model matches the search
- **WHEN** the viewer types text that no registered model's name contains
- **THEN** the picker says that no models match that text

#### Scenario: No model is registered
- **WHEN** the app was deployed with no model registered and the viewer opens the model picker
- **THEN** the picker says that no models are registered and that the app owner registers them, and does not offer a search

#### Scenario: Picker says how many models are available
- **WHEN** the viewer opens the model picker
- **THEN** its foot says how many of the registered models are available to the viewer, that queries run as the viewer, and that models are registered by the app owner

#### Scenario: Picker counts the viewer's saved queries
- **WHEN** the viewer has saved queries on some of the registered models and opens the model picker
- **THEN** each of those models shows how many saved queries the viewer has on it, a model with none shows no count, and the closed picker shows the selected model's count beside its workspace name

#### Scenario: Saved queries on a model the viewer cannot query
- **WHEN** the viewer has saved queries on a model that is unavailable to them
- **THEN** that model is listed as unavailable and still shows its count

#### Scenario: The count follows the saved queries
- **WHEN** the viewer saves a new query, duplicates a saved query or deletes one
- **THEN** the selected model's count changes to match, without the app being reloaded

#### Scenario: A count cannot be read
- **WHEN** the saved queries of a model cannot be read as the app opens
- **THEN** the app opens and the picker lists every model, and that model shows no count

### Requirement: Unavailable models are shown and cannot be selected
The system SHALL check, per viewer, whether each registered model can be queried, and SHALL show a model the viewer cannot query as unavailable with the reason, without allowing it to be selected. The check SHALL be made when the app opens, by running a query that returns one row against each registered model as the viewer. The reason SHALL include the message the service gave, and the viewer SHALL be able to run the check again.

#### Scenario: While a model is being checked
- **WHEN** the app has opened and a model's check has not come back yet
- **THEN** the model is listed as being checked and cannot be selected

#### Scenario: Viewer lacks permission on a model
- **WHEN** the access check for a model fails because the service refuses the viewer
- **THEN** the model appears in the picker as unavailable with a message that Build permission is needed, the message the service gave and an option to retry the check, and selecting it does nothing

#### Scenario: Access check cannot be completed
- **WHEN** the access check for a model fails for a reason other than permission
- **THEN** the model appears as unavailable with the error message and an option to retry the check

### Requirement: Nothing that identifies a tenant is kept in the repository
The system SHALL read the workspace and model ids of the registered models, the names the picker shows for them, the app's own ids and the address the deployed app is served from, from files on the machine of the person deploying, which version control ignores. The repository SHALL hold placeholders in their place, and the built app SHALL carry only the deployment values it uses.

#### Scenario: Reading the repository
- **WHEN** a person reads the files in the repository
- **THEN** no connector is declared, the address that sign-in is accepted from is a placeholder, and no workspace, model, tenant or app id of a deployment is in them

#### Scenario: Environment files are not committed
- **WHEN** the person deploying lists models in the models file, or writes a deployment's ids into an environment file in the project
- **THEN** version control ignores the file

#### Scenario: A connector the command wrote
- **WHEN** a person reads the connectors that the command wrote into the app's configuration
- **THEN** each names placeholders for its workspace and model ids, and holds no id

#### Scenario: A value the app does not use
- **WHEN** the environment file holds a value that the app does not read, such as the tenant id
- **THEN** that value is not in the built app

## REMOVED Requirements

### Requirement: Models are registered by the person deploying the app
**Reason**: Replaced by "Models are registered in one file". The repository no longer ships a connector, and models are no longer registered by adding connectors by hand.
**Migration**: List the models in `rayfin/models.yml` and run `npm run models`. Its first run makes the file from `RAYFIN_PUBLIC_MODELS` in `rayfin/.env`.

### Requirement: The list of models is checked against the connectors before a deployment build
**Reason**: Replaced by "The models file is checked before a deployment build". The list and the connectors are now both written from the models file, and the check no longer skips when there is no environment file.
**Migration**: None. `build:fabric` runs the new check.

## ADDED Requirements

### Requirement: Models are registered in one file
The system SHALL offer the models the person deploying the app lists in one file, which version control ignores, each through a connector that runs as the signed-in viewer. More than one model SHALL be allowed, in the same workspace or in different ones. One command SHALL write the connectors and the list the picker shows from the file. The repository SHALL ship with no connector and an example of the file.

#### Scenario: Registering a model
- **WHEN** the person deploying adds a connector name, a workspace id and a model id to the file and runs the command
- **THEN** a connector of that name is written to the app's configuration with placeholders in place of the ids, the ids and the model's entry in the picker's list are written to the environment file, and the next deployment lists the model

#### Scenario: A name left out
- **WHEN** an entry in the file has no display name or no workspace name and the command runs
- **THEN** the command looks the name up from Fabric and writes it into the file, and if it cannot, it says so and writes nothing

#### Scenario: A malformed entry
- **WHEN** an entry has a connector name Rayfin does not accept, an id that is not a GUID, a name holding `|` or `;`, or the same connector name as another entry
- **THEN** the command stops with a message that names the entry and what is wrong, and writes nothing

#### Scenario: A renamed connector
- **WHEN** the command runs and an entry's connector name differs from the one last written for the same model
- **THEN** the command says that the viewers' saved queries stay under the old name

#### Scenario: A deployment made before the file existed
- **WHEN** the command runs where there is no file but the environment file holds a list of models
- **THEN** the command makes the file from that list and goes on

#### Scenario: Two models in different workspaces
- **WHEN** the person deploying registers two models that are in different workspaces
- **THEN** the picker lists each model under its own workspace, and a query runs against whichever of them is selected

#### Scenario: Removing a model
- **WHEN** the person deploying removes an entry from the file and runs the command
- **THEN** its connector, its ids and its entry in the picker's list are removed, and the next deployment no longer lists it

### Requirement: The models file is checked before a deployment build
The system SHALL check, before the app is built for deployment, that the models file can be read and that the connectors and the picker's list match what the command would write from it, and SHALL stop the build when they do not, saying what to run. The check SHALL NOT be skipped. The unit tests SHALL check that every connector in the app's configuration names placeholders for its ids and runs as the signed-in viewer.

#### Scenario: No models file
- **WHEN** a deployment build starts and there is no models file
- **THEN** the build stops with a message that says how to make one

#### Scenario: A malformed entry
- **WHEN** a deployment build starts and the models file holds a malformed entry
- **THEN** the build stops with a message that names the entry and what is wrong

#### Scenario: The models file was changed and the command not run
- **WHEN** a deployment build starts and the connectors or the picker's list differ from what the command would write
- **THEN** the build stops with a message that says to run the command

#### Scenario: A connector that would not run as the viewer
- **WHEN** a connector in the app's configuration is set to run as anyone other than the signed-in viewer
- **THEN** the unit tests fail

### Requirement: The tests catch an id about to be committed
The unit tests SHALL fail when a file in the repository, or a new file that version control does not ignore, holds a GUID that is neither made up nor a published constant the app needs, and SHALL name the file and the line.

#### Scenario: A GUID about to be committed
- **WHEN** a file that version control does not ignore holds a GUID that is not made up and not a listed constant, and the unit tests run
- **THEN** the tests fail and name the file and the line

#### Scenario: Made-up ids and published constants
- **WHEN** a file holds a made-up id written with few different digits, or a listed Microsoft constant
- **THEN** the tests pass
