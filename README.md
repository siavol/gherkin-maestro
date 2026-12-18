# gherkin-maestro

[![npm](https://img.shields.io/npm/v/gherkin-maestro)](https://www.npmjs.com/package/gherkin-maestro)
[![CI](https://github.com/siavol/gherkin-maestro/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/siavol/gherkin-maestro/actions/workflows/ci.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=siavol_gherkin-maestro&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=siavol_gherkin-maestro)
[![License: MIT](https://img.shields.io/npm/l/gherkin-maestro)](LICENSE)

Write mobile app tests as BDD scenarios in Markdown and run them with
[Maestro](https://maestro.dev). Each step of a scenario is mapped to an
ordinary Maestro flow; gherkin-maestro compiles every scenario into one
Maestro flow, and turns Maestro's results into a Cucumber HTML report.

## Quick start

### 1. Install

```bash
npm install --save-dev gherkin-maestro
```

You need Node.js 22.13+ or 24+, and [Maestro](https://docs.maestro.dev)
installed separately with a device or emulator it can see.

### 2. Write your first test

A test is made of four parts: a scenario that describes the behaviour, a
list of steps it can use, a Maestro flow that performs each step, and a
config that ties them together. Here is a minimal login test, one part at a
time.

#### 2.1 Scenario

Scenarios are written in
[Markdown with Gherkin](https://github.com/cucumber/gherkin/blob/main/MARKDOWN_WITH_GHERKIN.md),
for example, `features/login.feature.md`:

```markdown
# Feature: Logging in

## Scenario: A user logs in

* Given the user is on the login screen
* When the user logs in as "user@example.com" with password "secret123"
* Then the user sees "Welcome"
```

Plain Gherkin works too: a `.feature` file is read as
[Gherkin Classic](https://cucumber.io/docs/gherkin/reference/).

#### 2.2 Steps

Steps used in scenarios are defined in `steps.yaml`. Each step text points to
the Maestro flow that performs it. Parameters (`{string}`, `{int}`, ...) are
passed to the flow as env vars.

```yaml
steps:
  - given: the user is on the login screen
    maestro: steps/open-login.yaml
  - when: the user logs in as {string} with password {string}
    maestro: steps/log-in.yaml
    vars:
      EMAIL: "{1}"
      PASSWORD: "{2}"
  - then: the user sees {string}
    maestro: steps/see.yaml
    vars:
      TEXT: "{1}"
```

#### 2.3 Maestro flows

The flows are plain Maestro: each one is the _implementation_ of a step. For
example, `steps/log-in.yaml`:

```yaml
appId: ${APP_ID}
---
- tapOn: Email
- inputText: ${EMAIL}
- tapOn: Password
- inputText: ${PASSWORD}
- tapOn: Log in
```

`steps/open-login.yaml` and `steps/see.yaml` are written the same way (see
the [example's flows](examples/wdio-demo-app/steps)), and `launch.yaml` runs
before every scenario:

```yaml
appId: ${APP_ID}
---
- launchApp:
    clearState: true
```

#### 2.4 Configuration

`gherkin-maestro.config.yaml`:

```yaml
features: features/**/*.{feature,feature.md}
steps: steps.yaml
output: generated                 # add it and results/ to .gitignore
targets:
  android:
    env:
      APP_ID: com.example.app     # required: the app id every flow uses
    launch: launch.yaml
```

### 3. Run it

```bash
npx gherkin-maestro generate --config gherkin-maestro.config.yaml --target android
rm -rf results
maestro test generated/ --test-output-dir results
```

`generate` checks every step against `steps.yaml` before anything runs on
the device: an unknown step, an ambiguous one or a missing flow is reported
there, all problems at once. Start each run with an empty `results`
folder, so the report shows only that run.

### 4. Get the report

```bash
npx gherkin-maestro report --config gherkin-maestro.config.yaml --target android --results results --output results/report.html
```

Open `results/report.html`: a single-file Cucumber report with every
scenario and step, the error and screenshot of the step that failed, and
any screenshots you asked for.

A complete working project, run in this repository's CI on an Android
emulator: [`examples/wdio-demo-app`](examples/wdio-demo-app).

## Commands

| Command | What it does |
| --- | --- |
| `generate --config <file> --target <name>` | Writes one Maestro flow per scenario into the config's `output` and prints their paths. Writes nothing and exits 1 if anything is wrong. |
| `report --config <file> --target <name> --results <dir> --output <file.html>` | Writes the HTML report from a Maestro run (`--results` is Maestro's `--test-output-dir`). Exits 0 whenever it wrote the report. |
| `summary --config <file> --target <name> --results <dir> [--report-url <url>] [--github]` | Prints a Markdown summary of the run: passed count, and a table of failed scenarios with the step each failed at (`Launch` if the app never started). `--report-url` adds a link to the report. `--github` appends it to the GitHub Actions job summary (`$GITHUB_STEP_SUMMARY`) instead. Exits 1 if a scenario failed. |

All three take the same `--config` and `--target`. For JUnit XML, use
Maestro's own `--format junit --output results/junit.xml`.

## The config

```yaml
features: features/**/*.{feature,feature.md}   # glob, relative to this file
steps: steps.yaml
output: generated
targets:
  android:
    env:
      APP_ID: com.example.app        # required; every flow gets these env vars
    launch: targets/android/launch.yaml   # runs before every scenario
    skipTags: ["@release"]               # optional: scenarios not run here
```

A target is one build of the app the same scenarios run against, such as a
debug build and a release build. Scenarios tagged with one of its `skipTags`
are not generated for it and left out of its report and summary.
Schema: [`schemas/config.schema.json`](schemas/config.schema.json).

## The steps

```yaml
steps:
  - when:
      - the user writes the note {string}
      - the user types the note {string}
    maestro: steps/write-note.yaml
    vars:
      TEXT: "{1}"
    screenshot: true
```

- `given`, `when`, `then`: a
  [Cucumber Expression](https://github.com/cucumber/cucumber-expressions), or a
  list of aliases. The keyword is not part of matching: a `Then` step can use
  a `given` entry.
- `maestro`: the flow that runs the step, relative to `steps.yaml`.
- `vars`: env vars for the flow. `{N}` is the N-th parameter of the step.
  All aliases of one entry must take the same parameters. `{docString}` and
  `{dataTable}` are the step's doc string and data table (see below).
- `screenshot: true`: take a screenshot after the step, shown in the report.
  To take one after every step of a scenario, tag it `` `@screenshots` ``
  (tags in Markdown with Gherkin go in backticks on the line above the
  heading).

Schema: [`schemas/steps.schema.json`](schemas/steps.schema.json).

Both schemas ship in the package as
`gherkin-maestro/schemas/config.schema.json` and
`gherkin-maestro/schemas/steps.schema.json`, for editor validation:

```yaml
# yaml-language-server: $schema=node_modules/gherkin-maestro/schemas/steps.schema.json
```

### Doc strings and data tables

A step's doc string or data table reaches its flow as an env var too: the
entry names it with `{docString}` or `{dataTable}` in `vars`. A data table
arrives as JSON, an array of rows, each an array of cell strings, header row
included.

```yaml
steps:
  - when: the user fills in the form
    maestro: steps/fill-form.yaml
    vars:
      FIELDS: "{dataTable}"
  - when: the user writes the note
    maestro: steps/write-note.yaml
    vars:
      TEXT: "{docString}"
```

````markdown
* When the user fills in the form
  | field | value |
  | name  | Ann   |
* And the user writes the note
```
Two lines
of text
```
````

Here `FIELDS` is `[["field","value"],["name","Ann"]]`, which the flow's
JavaScript reads with `JSON.parse(FIELDS)`, and `TEXT` is the two lines. In
Markdown with Gherkin, a data table must be indented under its step (an
unindented table is prose), and any code block after a step is its doc
string; its language (` ```json `) is not passed on.

A step must have exactly the argument its entry takes: a data table on a step
whose entry uses neither placeholder, or no doc string on a step whose entry
uses `{docString}`, is an error. One entry uses at most one of the two.

Maestro evaluates `${…}` in env values as JavaScript, so `${` in a doc
string, a table cell or a step parameter runs rather than passes through.

## Supported Maestro versions

| Maestro | Status |
| --- | --- |
| 2.8.0 | Tested |
| 2.14.0 | Checked |

`generate` writes plain Maestro flows and works with any recent Maestro.
`report` and `summary` read Maestro's internal results format, which has no
compatibility promise, so another version may break them. Versions between
those listed most likely work. Open an issue if one does not.

## More

- [Gherkin support](docs/gherkin-support.md): which parts of Gherkin it supports
- [How it works and why](docs/design.md)
- [Contributing](CONTRIBUTING.md)

## License

[MIT](LICENSE)
