# Example: WebdriverIO Native Demo App

A small gherkin-maestro project against the
[WebdriverIO Native Demo App](https://github.com/webdriverio/native-demo-app)
(MIT), an open-source React Native app made for practising mobile test
automation. It is pinned to release `v2.2.0` and runs on an Android emulator.

```
gherkin-maestro.config.yaml   one target, android
steps.yaml                    the step vocabulary
steps/                        the Maestro flows the vocabulary names
targets/android/launch.yaml   launches the app with a clean state
features/login.feature.md     the scenarios, in Markdown with Gherkin
scripts/fetch-app.sh          downloads the pinned APK into app/
scripts/run.sh                runs the example and writes the report
```

## Run it

You need Node.js, [Maestro](https://docs.maestro.dev) (with Java 17+) and a
running Android emulator or device that `adb devices` lists. From the
repository root:

```bash
npm ci && npm run build
examples/wdio-demo-app/scripts/run.sh
```

`scripts/run.sh` downloads the pinned APK into `app/` and installs it, then
runs the same commands a project of its own would:

```bash
gherkin-maestro generate --config gherkin-maestro.config.yaml --target android
maestro test generated/ --test-output-dir results --format junit --output results/junit.xml
gherkin-maestro report --config gherkin-maestro.config.yaml --target android --results results --output results/report.html
gherkin-maestro summary --config gherkin-maestro.config.yaml --target android --results results
```

The workflow `.github/workflows/e2e.yml` runs it on an emulator in GitHub
Actions: by hand, and on pull requests that change `src/` or `examples/`.

`results/report.html` is the Cucumber report, with a screenshot after each
`Then` step (`screenshot: true` in `steps.yaml`).

## Selectors

On Android the app exposes its test ids (`input-email`, `button-LOGIN`) as
accessibility labels, not as resource ids, and Maestro matches accessibility
labels as text. So the flows use plain text selectors, such as
`tapOn: input-email`.

Maestro reads a text selector as a regular expression that must match the
whole text, so a `Then the user sees "..."` with `.`, `?`, `(` or `+` in it
needs those escaped.
