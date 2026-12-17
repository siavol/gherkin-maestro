# Gherkin support

Which parts of the [Gherkin language](https://cucumber.io/docs/gherkin/reference/)
gherkin-maestro supports, and which not yet.

- ✅ **Supported**: works, and a test pins it.
- 🧪 **Untested**: works, but no test pins it.
- 🟡 **Partial**: works with a limit.
- ❌ **No**: not supported, and `generate` says so.
- ⚠️ **Silent**: not supported, or not what it seems, and no error says so.

## Files and syntax

| Feature | Status | Notes |
| --- | --- | --- |
| [Markdown with Gherkin](https://github.com/cucumber/gherkin/blob/main/MARKDOWN_WITH_GHERKIN.md) (`.feature.md`) | ✅ | |
| Gherkin Classic (`.feature`), `#` comments | ⚠️ | Parsed as Markdown: no scenarios. |
| `# language:` | ⚠️ | English keywords only; other languages give no scenarios. |
| Keyword synonyms (`Ability`, `Business Need`) | 🧪 | |
| A file without a `# Feature:` heading | ⚠️ | The first line becomes the feature's name. |
| A second `# Feature:` heading in a file | ⚠️ | Prose: its scenarios join the first feature. |
| Heading levels | ⚠️ | Do not nest: a `## Scenario` after a `## Rule` belongs to the rule. |

## Structure

| Feature | Status | Notes |
| --- | --- | --- |
| `Feature`, `Scenario`, their descriptions | ✅ | |
| `Example` | 🧪 | |
| `Background` | 🧪 | |
| `Rule`, and its `Background` | 🧪 | |
| Descriptions of `Rule`, `Background`, `Examples` | 🧪 | |
| `Scenario Outline` / `Scenario Template` | 🧪 | One flow per Examples row. |
| `Examples`, several per outline | 🟡 | The table must be indented 2–5 spaces, or the outline gives no scenarios. |
| `Scenario Outline` with no `Examples` | ⚠️ | Compiles with `<placeholders>` left as is. |
| Scenario with no steps | 🧪 | |

## Steps

| Feature | Status | Notes |
| --- | --- | --- |
| `Given`, `When`, `Then`, `And` | ✅ | |
| `But` | 🧪 | |
| `*` as a step keyword | ⚠️ | Prose: the step is dropped. |
| A misspelt keyword (`* Gven`) | ⚠️ | Prose: the step is dropped. |
| Doc strings | ❌ | Any code block after a step is its doc string. |
| Data tables | ❌ | An unindented table is prose, dropped silently. |

## Tags

| Feature | Status | Notes |
| --- | --- | --- |
| Tags on a scenario | ✅ | |
| Tags on a feature or rule, inherited | 🧪 | |
| Tags on `Examples` | 🟡 | A `skipTags` tag on one table skips the whole outline. |
| A backticked `@tag` in prose | ⚠️ | Tags the next element. |
| `@screenshots` | ✅ | |
| Tag expressions (`not @a and @b`) | ❌ | `skipTags` is a plain list. |

## Step matching (`steps.yaml`)

| Feature | Status | Notes |
| --- | --- | --- |
| Cucumber Expressions: `{string}`, `{int}`, `{}` | ✅ | Values are converted: `{int}` `007` gives `7`. |
| Other built-in types, optional text, alternatives | 🧪 | |
| Aliases | ✅ | |
| Custom parameter types | ❌ | |
| Regular expressions | ❌ | |
| Undefined and ambiguous steps | 🟡 | Refused at `generate`, not reported as results. |

## Running and reporting

| Feature | Status | Notes |
| --- | --- | --- |
| Before hook | 🟡 | The target's `launch` flow; no tagged hooks. |
| Other hooks | ❌ | |
| Passed, failed, skipped steps | ✅ | |
| Attachments | 🟡 | Screenshots only. |
| Retries, dry run, rerun | ❌ | |
