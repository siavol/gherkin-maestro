# gherkin-maestro

A CLI that compiles BDD scenarios written as Markdown with Gherkin
(`.feature.md`) into Maestro flows through a step vocabulary (`steps.yaml`),
and turns a Maestro run back into a Cucumber HTML report and a GitHub job
summary. Usage and formats: `README.md`, kept for library users only (no
internals, development or release notes there). How it works and why it is
built this way: `docs/design.md` (the record of design reasoning; there is no
ADR folder). Development and release: `CONTRIBUTING.md`.

## Public API

The CLI commands `generate`, `report`, `summary` (`--github`) and the two JSON
Schemas, `schemas/steps.schema.json` and `schemas/config.schema.json`.
Everything else is internal: a change to these is a semver change, a change
to anything else is not.

## It knows nothing about any concrete app

Never name an app, a screen, a testID or a product term in code, tests or
fixtures. Tests build their own throwaway projects (`src/testProject.ts`);
`fixtures/green` and `fixtures/red` are real Maestro output with the app's
content replaced by that test project's.

The one exception is `examples/`: each example names the real app it tests.
The package's code, tests and fixtures never depend on an example; CI checks
only that an example still generates.

## Supported Maestro versions

See the table in `README.md` (details in `docs/design.md`). `generate`
writes plain Maestro flows and is not version-sensitive. `report` and `summary` read Maestro's
`commands.json`, which is a raw dump of Maestro's internal classes with no
schema or compatibility promise: it is not a contract. The fixtures were
recorded on 2.8.0 (Tested); the fields the report reads were checked unchanged
on 2.14.0 (Checked). A version is marked Tested only after a fresh run on a
device compared against the fixtures; a field-by-field check makes it Checked.

## Commands

- `npm test`: Jest, in band. The script sets
  `NODE_OPTIONS=--experimental-vm-modules`: the `@cucumber/*` packages are
  ESM-only, and Jest can `require()` them only on Node 24.9+, so tests run
  on Node 24. The compiled CLI relies on Node's own `require(esm)`, hence
  `engines` (`^22.13.0 || >=24`); CI checks Node 22 by building and running
  the compiled CLI.
- `npm run test:coverage`: the same with lcov, for SonarCloud.
- `npm run typecheck`: `tsc --noEmit`.
- `npm run lint`: ESLint, `--max-warnings 0`.
- `npm run build`: a clean `tsc -p tsconfig.build.json` to `dist/` with `.d.ts`. It is
  a release step (`prepack`), not needed to test; `dist/` is not committed.
- Release: bump `version` in a pull request; after the owner merges it, tag
  the merge commit on `main` (`git tag vX.Y.Z && git push origin vX.Y.Z`).
  The `v*` tag runs `.github/workflows/release.yml`, which refuses a tag off
  `main` and stages the package with `npm stage publish`; the owner approves
  it on npmjs.com.

## Process for every change

1. A branch and a pull request; never commit to `main`.
2. Local checks: test, typecheck, lint, build.
3. Review by subagents on several axes (correctness, tests, simplicity,
   docs).
4. A local SonarQube analysis.
5. CI green, SonarCloud quality gate included.
6. The owner approves and merges. **Never merge a pull request yourself.**

## Language

English for code, comments, docs, commit messages and pull requests.

## Machine rules

The maintainer's machine has rules of its own (a shared lock for heavy
commands, paths never to read recursively). They live in `CLAUDE.local.md`,
which is not committed; when it exists, follow it strictly, subagents
included.
