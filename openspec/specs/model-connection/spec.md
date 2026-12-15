# model-connection Specification

## Purpose

Lets a viewer choose one of the semantic models registered with the app and run DAX queries against it as themselves, with predictable limits and errors. Also defines how models are registered for a deployment, what a deployment keeps out of the repository, who may sign in to the deployed app, and the fixture mode that runs without a tenant.

## Requirements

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

### Requirement: The app opens on the model the viewer used last
The system SHALL select, when the app opens, the model the viewer had selected last if it is available to them, and otherwise the first available model. Where no model is available, none SHALL be selected.

#### Scenario: Returning to the app
- **WHEN** the viewer selects the second of two available models, closes the app and opens it again
- **THEN** the second model is selected

#### Scenario: The last model is no longer available
- **WHEN** the model the viewer used last is unavailable to them when the app opens
- **THEN** the first available model is selected

#### Scenario: No model is available
- **WHEN** no registered model is available to the viewer
- **THEN** no model is selected, and the Queries pane, the Data pane, the builder and the model view ask the viewer to choose a model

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

### Requirement: Selecting a model scopes the workspace to it
The system SHALL treat the selected model as the context for the Data pane, the model view, the saved queries list, the recent runs list and the open query tabs.

#### Scenario: Switching model
- **WHEN** the viewer selects a different available model
- **THEN** the Data pane, model view, saved queries, recent runs and query tabs show that model's content, and the tabs left open on the previous model are still there when the viewer switches back

### Requirement: Queries run as the viewer and are read-only
The system SHALL run every query under the signed-in viewer's own identity and SHALL only execute DAX queries. The system SHALL NOT offer any action that changes the semantic model.

#### Scenario: Running a query
- **WHEN** the viewer runs a query
- **THEN** the query is executed against the selected model as that viewer, and the result reflects that viewer's access to the data

#### Scenario: Query-scoped definitions do not persist
- **WHEN** the viewer runs a query that defines or overrides a measure
- **THEN** the definition applies to that run only and the model's own measures are unchanged

### Requirement: The model applies the row limit where the app can ask it to
For a query the builder wrote, the deployed app SHALL have the model itself stop at the row limit, so that the rest of the result is never fetched, without changing the query the viewer sees or saves. A Linked table exported from that query SHALL hold it with the same limit applied. For any other query, whose whole result is fetched, it SHALL tell the viewer how many rows the model returned.

#### Scenario: A builder query that would return more rows than the limit
- **WHEN** the viewer runs a query the builder wrote, in the deployed app, and it would return more rows than the limit
- **THEN** the model returns the rows the whole result would have started with, in the query's own order, and no more than the limit apart from rows that tie with the last one

#### Scenario: What the viewer sees of a builder query
- **WHEN** a builder query has been run with the limit applied by the model
- **THEN** the DAX in the editor, in a saved query and in Recent runs is the query as the builder wrote it, with no limit in it

#### Scenario: A hand-written query that returns more rows than the limit
- **WHEN** the viewer runs a query they wrote by hand, in the deployed app, and the model returns more rows than the limit
- **THEN** the result is cut at the limit, and Messages and the note on the results say how many rows the model returned

### Requirement: Results are bounded by a row limit
The system SHALL send a row limit with every query, defaulting to 1,000 rows, and SHALL let the viewer change it per query. The system SHALL show no more rows than the limit, whether or not the service applied it, and SHALL tell the viewer when a result reached the limit.

#### Scenario: The service returns more rows than the limit
- **WHEN** the service ignores the limit and returns more rows, as the deployed route does
- **THEN** the result is cut at the limit and the results show that the limit was reached

#### Scenario: Result reaches the limit
- **WHEN** a query returns as many rows as the row limit
- **THEN** the results show that the limit was reached and that more rows may exist

#### Scenario: Viewer raises the limit
- **WHEN** the viewer changes the row limit and runs the query again
- **THEN** the new limit is used for that query and is kept with the query

#### Scenario: A limit that is not a whole number of rows
- **WHEN** the viewer clears the row limit or types zero, a negative number or a fraction
- **THEN** the query keeps the limit it had

#### Scenario: Row limit of an earlier version
- **WHEN** the tab shows a read-only earlier version of a saved query
- **THEN** the row limit cannot be changed

### Requirement: Query failures are reported by kind
The system SHALL report a failed query with a message that distinguishes a DAX error, a permission or service error, a result too large to return, a network failure and a timeout, and SHALL keep the previous result visible until a new query succeeds.

#### Scenario: DAX error
- **WHEN** the model rejects the query as invalid DAX
- **THEN** the model's error message is shown in Messages and the query text is left unchanged

#### Scenario: Result too large
- **WHEN** the result cannot be returned because it is too large or holds a value outside the range the app can represent
- **THEN** Messages reports the run as a result too large, with the reason the service gave

#### Scenario: Network failure
- **WHEN** the service cannot be reached
- **THEN** Messages reports the run as a network error, with the reason

#### Scenario: Any other failure
- **WHEN** the service reports a failure that is none of these, such as one about permission
- **THEN** Messages reports the run as a service error, with the message the service gave

#### Scenario: Timeout
- **WHEN** no response arrives within five minutes
- **THEN** the run ends with a timeout message that says how long the app waited

### Requirement: A running query can be abandoned
The system SHALL let the viewer cancel a running query. Cancelling SHALL stop the app waiting for the result and SHALL discard any result that arrives afterwards. The system SHALL NOT claim that the query stopped on the model.

#### Scenario: Viewer cancels a run
- **WHEN** the viewer cancels a running query
- **THEN** the run ends immediately with a message that the app stopped waiting and that the query may still be running on the model, and a result arriving later is ignored

#### Scenario: Cancel is offered only while a query runs
- **WHEN** no query is running in the current tab
- **THEN** Cancel is unavailable

#### Scenario: Closing a tab whose query is running
- **WHEN** the viewer closes a tab while its query is running
- **THEN** the app stops waiting for that query's result

### Requirement: Platform checks are off unless the deployment turns them on
The system SHALL leave Platform checks out of a deployed app unless the person deploying it turns them on with a setting of the deployment. A deployment with them off SHALL NOT hold their code.

#### Scenario: A deployment that has not turned them on
- **WHEN** the app is deployed without the setting that turns Platform checks on
- **THEN** the Help tab offers only the keyboard shortcuts, and the files of the deployed app do not contain the checks

#### Scenario: A deployment that has turned them on
- **WHEN** the app is deployed with the setting that turns Platform checks on
- **THEN** every signed-in viewer is offered Platform checks on the Help tab

### Requirement: Platform checks report what the deployed app is allowed to do
The system SHALL offer Platform checks on the Help tab of a deployed app that has them turned on, to every signed-in viewer, and not in fixture mode. Running them SHALL run read-only queries against the selected model as the viewer and SHALL report, check by check, whether each passed, failed, was skipped or needs a person to look. The report SHALL be copyable.

#### Scenario: Where Platform checks is offered
- **WHEN** a signed-in viewer opens the Help tab of a deployed app that has Platform checks turned on
- **THEN** Platform checks is offered beside the keyboard shortcuts, and in fixture mode it is not

#### Scenario: What the checks cover
- **WHEN** the viewer runs the checks with a model selected
- **THEN** the report says whether the model's tables, columns, measures and relationships could be read, how many measures came back with their definition, whether each other registered model answers a query, whether a query can override a model measure, whether a row limit of two returns two rows, how a DAX error is reported, whether the formatting service answers, what the frame the app runs in allows for downloads, and whether text can be written to the clipboard

#### Scenario: The clipboard check
- **WHEN** the checks run and the browser allows the app to write to the clipboard
- **THEN** what the viewer had on the clipboard is replaced by a short text that says it is the clipboard check

#### Scenario: Checks a person has to finish
- **WHEN** the viewer chooses to download the test file or the test linked workbook
- **THEN** the file is offered as a download, and the report says that a person has to note whether it arrived and whether Excel opened it

#### Scenario: Copying the report
- **WHEN** the viewer copies the report
- **THEN** the clipboard holds the time, the selected model's name, the browser's description of itself and the outcome and detail of each check

#### Scenario: No model selected
- **WHEN** no model is selected
- **THEN** the checks cannot be run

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

### Requirement: The deployed app opens after Fabric sign-in, from its own address only
The system SHALL open the deployed app only for a viewer who is signed in with their Fabric account, and SHALL show a failed sign-in to the viewer with its message. The system SHALL accept a sign-in only from the address the deployed app is served from. No local address SHALL be accepted, so a development server cannot be run against a deployed app.

#### Scenario: Opening the deployed app without a session
- **WHEN** a viewer opens the deployed app and is not signed in
- **THEN** the app offers to sign in with Fabric and shows nothing of the models until the viewer has signed in

#### Scenario: Sign-in fails
- **WHEN** signing in fails, either as the app opens or after the viewer chooses to sign in
- **THEN** the viewer is shown the message of the failure and can try again

#### Scenario: Sign-in from a local address
- **WHEN** a page served from a local address starts a sign-in against the deployed app
- **THEN** the sign-in is not accepted

#### Scenario: Before the app's address is recorded
- **WHEN** the app is deployed before the person deploying has recorded the address it is served from
- **THEN** the only address sign-in is accepted from is a placeholder that no page can be served from

### Requirement: The app runs without a tenant on made-up models
The system SHALL run in a fixture mode that needs no tenant, in which the models, their metadata and the results are made up and nothing reaches a real semantic model. A development server SHALL start in fixture mode unless the developer explicitly sets the mode, whatever connection details a deployment has left on the machine. The system SHALL say at the top of the screen which of the two it is showing: made-up models and data, or queries run as the signed-in viewer.

#### Scenario: Development server on a fresh clone
- **WHEN** a developer starts the development server on a fresh clone
- **THEN** the app opens in fixture mode with the made-up models, and the top of the screen says the models and data are made up

#### Scenario: Development server after a deployment
- **WHEN** a deployment has left the deployed app's connection details on the machine and the developer starts the development server
- **THEN** the app still opens in fixture mode and nothing reaches the deployed app

#### Scenario: Hand-written DAX in fixture mode
- **WHEN** the viewer runs DAX in fixture mode that is neither in the builder's form nor a recorded query
- **THEN** the run fails with a message that fixture mode cannot evaluate hand-written DAX

#### Scenario: The deployed app
- **WHEN** a signed-in viewer opens the deployed app
- **THEN** the top of the screen says that queries run as the signed-in viewer
