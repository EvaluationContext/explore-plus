# Tasks

## 1. Clean up

- [x] 1.1 Search every tracked file for ids, hosted addresses, email addresses and real workspace or model names; verify the search finds only made-up fixture values and public constants
- [x] 1.2 Say in `package.json` who the author is and where the project, its site and its issues live; verify the three addresses match `zensical.toml` and the README
- [x] 1.3 Verify lint, the type check, the unit tests and the browser tests pass on the tree that will be committed

## 2. Files for contributors

- [x] 2.1 Add `CONTRIBUTING.md`, a pull request template, issue forms for a bug and an idea, and `.github/CODEOWNERS`; verify each against the Contributing page of the site, and link the guide from the README
- [x] 2.2 Add `SECURITY.md`, pointing to GitHub's private reporting; verify its statements about what the app does against the Contributing page
- [x] 2.3 Add `.github/workflows/ci.yml` for pull requests and pushes to `main`, with a read-only token and no secrets; verify each of its commands passes on this machine
- [x] 2.4 Write the rule for `main` as `.github/rulesets/main.json`; verify it is valid JSON and names the check that `ci.yml` reports

## 3. One commit

- [x] 3.1 Create `main` with one commit, `init`, from the working tree, and leave the earlier branches in place; verify the history of `main` is one commit with no trailer, and that no ignored file is in it

## 4. On GitHub (waits for the owner)

- [x] 4.1 Decide the author address for the commit, then push `main` to `EvaluationContext/explore-plus`; verify the repository shows one commit (pushed on 2026-12-09 under a work address; on 2026-12-10 the owner chose the account's GitHub no-reply address, the commit was re-authored and `main` pushed again, and the repository shows one commit under that address; this checkout now commits under it too)
- [x] 4.2 Set the Pages source to "GitHub Actions" and run the `docs` workflow; verify the site and the demo load at `https://evaluationcontext.com/explore-plus/` (task 5.2 of the `docs-site` change; both answer)
- [x] 4.3 Import `.github/rulesets/main.json` under Settings, Rules, Rulesets; verify a push to `main` from an account that is not the owner is refused (imported through GitHub's API on 2026-12-10; read back, the rules that apply to `main` are the file's, the ruleset is active, only the admin role bypasses it, and the owner is the only collaborator; a push from a second account was not tried)
- [x] 4.4 In the repository's settings: turn on private vulnerability reporting, secret scanning with push protection and Dependabot alerts; require approval before workflows run for a first-time contributor; set workflow permissions to read; allow squash merges only and delete branches after a merge; verify each on the settings pages (each read back from GitHub's API on 2026-12-10)
- [x] 4.5 After the first run of `ci`, verify the browser tests pass on a runner and add `e2e` to the ruleset's required checks (the first run failed three browser tests, fixed under tasks 21.1 and 21.2 of the `explore-plus-poc` change; on 2026-12-10 all 114 passed on a runner, and `e2e` is in the file and in the ruleset on GitHub)
- [x] 4.6 Decide whether to add a code of conduct (decided on 2026-12-10: not for now)
- [x] 4.7 Delete the earlier branches, `explore-plus-poc` and `pro-workspace`, and the record of the second worktree, whose folder was gone; verify `main` is the only branch here and on GitHub (both branches are kept in `.git/explore-plus-old-branches.bundle`, which is not pushed, until the owner deletes it)
