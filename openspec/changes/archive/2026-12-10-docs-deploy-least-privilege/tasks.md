# Tasks

## 1. Workflows

- [x] 1.1 Split `docs.yml` into a `build` job with a read-only token and a `deploy` job that holds the right to publish and only publishes the artifact; verify the file is valid YAML and that no step in `deploy` checks out, installs or builds
- [x] 1.2 Name `actions/checkout`, `actions/setup-node` and `actions/setup-python` by commit in `docs.yml` and `ci.yml`, with the version in a comment; verify each commit is the one its version tag points at
- [x] 1.3 After the push to `main`, verify on GitHub that `docs` and `ci` both pass and the site and the demo still load at `https://evaluationcontext.com/explore-plus/` (pushed on 2026-12-10: `docs` passed with `build` and `deploy` as two jobs, `ci` passed, and the site and the demo load with the new pages)
