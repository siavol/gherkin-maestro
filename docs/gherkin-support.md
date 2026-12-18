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
and a misspelt keyword or a data table is an error.

## Files and syntax

| Feature                                       | Status       | Notes                                                               |
| --------------------------------------------- | ------------ | ------------------------------------------------------------------- |
| [Markdown with Gherkin] (`.feature.md`)       | ✅ Supported |                                                                     |
| Gherkin Classic (`.feature`), `#` comments    | ✅ Supported | Chosen by extension.                                                |
| `# language:` in a `.feature` file            | ✅ Supported |                                                                     |
| `# language:` in a `.feature.md` file         | ❌ No        | English keywords only: refused, as it has no `# Feature:` heading.  |
| Keyword synonyms (`Ability`, `Business Need`) | 🧪 Untested  |                                                                     |
| A file without a `# Feature:` heading         | ❌ No        | Refused, as is a feature with no scenarios.                         |
| A second `# Feature:` heading in a file       | ❌ No        | Refused.                                                            |
| A misspelt heading, or one with no colon      | ❌ No        | Refused where steps follow it.                                      |
| Heading levels                                | ⚠️ Silent    | Do not nest: a `## Scenario` after a `## Rule` belongs to the rule. |

## Structure

| Feature                                          | Status       | Notes                                                         |
| ------------------------------------------------ | ------------ | ------------------------------------------------------------- |
| `Feature`, `Scenario`, their descriptions        | ✅ Supported |                                                               |
| `Example`                                        | 🧪 Untested  |                                                               |
| `Background`                                     | 🧪 Untested  |                                                               |
| `Rule`, and its `Background`                     | 🧪 Untested  |                                                               |
| Descriptions of `Rule`, `Background`, `Examples` | 🧪 Untested  |                                                               |
| `Scenario Outline` / `Scenario Template`         | ✅ Supported | One flow per Examples row.                                    |
| `Examples`, several per outline                  | ✅ Supported | The table is indented 2–5 spaces; one that is not is refused. |
| `Scenario Outline` with no `Examples`            | ❌ No        | Refused, as are `Examples` with no rows.                      |
| Scenario with no steps                           | ❌ No        | Refused.                                                      |

## Steps

| Feature                        | Status       | Notes                                          |
| ------------------------------ | ------------ | ---------------------------------------------- |
| `Given`, `When`, `Then`, `And` | ✅ Supported |                                                |
| `But`                          | 🧪 Untested  |                                                |
| `*` as a step keyword          | ❌ No        | Refused, as is a numbered list item.           |
| A misspelt keyword (`* Gven`)  | ❌ No        | Refused.                                       |
| Doc strings                    | ❌ No        | Any code block after a step is its doc string. |
| Data tables                    | ❌ No        | Refused, indented under its step or not.       |

## Tags

| Feature                              | Status       | Notes                                          |
| ------------------------------------ | ------------ | ---------------------------------------------- |
| Tags on a scenario                   | ✅ Supported |                                                |
| Tags on a feature or rule, inherited | 🧪 Untested  |                                                |
| Tags on `Examples`                   | ✅ Supported | A `skipTags` tag skips only that table's rows. |
| A backticked `@tag` in prose         | ❌ No        | Refused: tags go on a line of their own.       |
| A tag with no backticks              | ❌ No        | Refused.                                       |
| `@screenshots`                       | ✅ Supported |                                                |
| Tag expressions (`not @a and @b`)    | ❌ No        | `skipTags` is a plain list.                    |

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
