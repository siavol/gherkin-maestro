# Gherkin support

Which parts of the [Gherkin language](https://cucumber.io/docs/gherkin/reference/)
gherkin-maestro supports, and which not yet.

- ✅ **Supported**: works, and a test pins it.
- 🧪 **Untested**: works, but no test pins it.
- 🟡 **Partial**: works with a limit.
- ❌ **No**: not supported, and `generate` says so.
- ⚠️ **Silent**: not supported, or not what it seems, and no error says so.

Notes on prose, headings, bullets and indentation are about `.feature.md`
files. A `.feature` file follows the classic rules: there, `*` steps work,
and a misspelt keyword is an error.

## Files and syntax

| Feature                                       | Status       | Notes                                                               |
| --------------------------------------------- | ------------ | ------------------------------------------------------------------- |
| [Markdown with Gherkin] (`.feature.md`)       | ✅ Supported |                                                                     |
| Gherkin Classic (`.feature`), `#` comments    | ✅ Supported | Chosen by extension.                                                |
| `# language:` in a `.feature` file            | ✅ Supported |                                                                     |
| `# language:` in a `.feature.md` file         | ⚠️ Silent    | Becomes the feature's name; English keywords only.                  |
| Keyword synonyms (`Ability`, `Business Need`) | 🧪 Untested  |                                                                     |
| A file without a `# Feature:` heading         | ⚠️ Silent    | The first line becomes the feature's name.                          |
| A second `# Feature:` heading in a file       | ⚠️ Silent    | Prose: its scenarios join the first feature.                        |
| Heading levels                                | ⚠️ Silent    | Do not nest: a `## Scenario` after a `## Rule` belongs to the rule. |

## Structure

| Feature                                          | Status       | Notes                                                                     |
| ------------------------------------------------ | ------------ | ------------------------------------------------------------------------- |
| `Feature`, `Scenario`, their descriptions        | ✅ Supported |                                                                           |
| `Example`                                        | 🧪 Untested  |                                                                           |
| `Background`                                     | 🧪 Untested  |                                                                           |
| `Rule`, and its `Background`                     | 🧪 Untested  |                                                                           |
| Descriptions of `Rule`, `Background`, `Examples` | 🧪 Untested  |                                                                           |
| `Scenario Outline` / `Scenario Template`         | 🧪 Untested  | One flow per Examples row.                                                |
| `Examples`, several per outline                  | 🟡 Partial   | The table must be indented 2–5 spaces, or the outline gives no scenarios. |
| `Scenario Outline` with no `Examples`            | ⚠️ Silent    | Compiles with `<placeholders>` left as is.                                |
| Scenario with no steps                           | 🧪 Untested  |                                                                           |

## Steps

| Feature                        | Status       | Notes                                                              |
| ------------------------------ | ------------ | ------------------------------------------------------------------ |
| `Given`, `When`, `Then`, `And` | ✅ Supported |                                                                    |
| `But`                          | 🧪 Untested  |                                                                    |
| `*` as a step keyword          | ⚠️ Silent    | Prose: the step is dropped.                                        |
| A misspelt keyword (`* Gven`)  | ⚠️ Silent    | Prose: the step is dropped.                                        |
| Doc strings                    | ✅ Supported | `{docString}` in `vars`. In Markdown, any code block after a step. |
| Data tables                    | ✅ Supported | `{dataTable}` in `vars`, as JSON rows.                             |
| Unindented table in Markdown   | ⚠️ Silent    | Prose, not the step's data table: dropped.                         |

## Tags

| Feature                              | Status       | Notes                                                  |
| ------------------------------------ | ------------ | ------------------------------------------------------ |
| Tags on a scenario                   | ✅ Supported |                                                        |
| Tags on a feature or rule, inherited | 🧪 Untested  |                                                        |
| Tags on `Examples`                   | 🟡 Partial   | A `skipTags` tag on one table skips the whole outline. |
| A backticked `@tag` in prose         | ⚠️ Silent    | Tags the next element.                                 |
| `@screenshots`                       | ✅ Supported |                                                        |
| Tag expressions (`not @a and @b`)    | ❌ No        | `skipTags` is a plain list.                            |

## Step matching (`steps.yaml`)

| Feature                                           | Status       | Notes                                           |
| ------------------------------------------------- | ------------ | ----------------------------------------------- |
| Cucumber Expressions: `{string}`, `{int}`, `{}`   | ✅ Supported | Values are converted: `{int}` `007` gives `7`.  |
| Other built-in types, optional text, alternatives | 🧪 Untested  |                                                 |
| Aliases                                           | ✅ Supported |                                                 |
| Custom parameter types                            | ❌ No        |                                                 |
| Regular expressions                               | ❌ No        |                                                 |
| Undefined and ambiguous steps                     | 🟡 Partial   | Refused at `generate`, not reported as results. |

## Running and reporting

| Feature                       | Status       | Notes                                        |
| ----------------------------- | ------------ | -------------------------------------------- |
| Before hook                   | 🟡 Partial   | The target's `launch` flow; no tagged hooks. |
| Other hooks                   | ❌ No        |                                              |
| Passed, failed, skipped steps | ✅ Supported |                                              |
| Attachments                   | 🟡 Partial   | Screenshots only.                            |
| Retries, dry run, rerun       | ❌ No        |                                              |

[Markdown with Gherkin]: https://github.com/cucumber/gherkin/blob/main/MARKDOWN_WITH_GHERKIN.md
