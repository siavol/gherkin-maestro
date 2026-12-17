# Gherkin support

Which parts of the [Gherkin language](https://cucumber.io/docs/gherkin/reference/)
gherkin-maestro supports, and which not yet. The aim is full coverage: the
page changes with every feature added, and a row becomes **Supported** only
together with a test that pins it.

Scenarios are parsed by `@cucumber/gherkin` and flattened into pickles (one
per scenario, or per Examples row), with backgrounds and inherited tags
already applied. `generate` compiles each pickle into a flow, and `report`
shows the same pickles, so most of the language comes from the parser as is.
The limits are in what a Maestro flow can take as a step and in how files are
read.

**Status:**

- **Supported**: works, and a test pins it.
- **Untested**: works through the parser, but no test pins it.
- **Partial**: works with a limit, named in the notes.
- **No**: not supported, and `generate` says so.
- **Silent**: not supported, or not what it seems, and no error says so. These come first.

## Files and syntax

| Feature | Status | Notes |
| --- | --- | --- |
| [Markdown with Gherkin](https://github.com/cucumber/gherkin/blob/main/MARKDOWN_WITH_GHERKIN.md) (`.feature.md`) | Supported | The format the package is built on. |
| Gherkin Classic (`.feature`), with its `#` comments | Silent | Every file is parsed as Markdown with Gherkin, whatever its extension. A `.feature` file that the config's `features` glob matches yields no scenarios and no error. |
| Spoken languages (`# language:`) | Silent | Markdown with Gherkin has no `# language:` line, and the parser gets no default language, so only English keywords are read. In another language the whole file is prose: no scenarios, no error. |
| Feature keyword synonyms (`Ability`, `Business Need`) | Untested | English synonyms of every keyword come from the parser. |
| A file without a `# Feature:` heading | Silent | The first line becomes the feature's name, `#` and all. When that line is blank, the name is empty and a later `# Feature:` heading becomes description. |
| A second `# Feature:` heading in a file | Silent | Read as prose: its scenarios join the first feature. |
| Heading levels | Silent | They do not nest: a `## Scenario` after a `## Rule` still belongs to the rule, its tags and background included, as in Gherkin Classic. A Markdown reader expects otherwise. |

## Structure

| Feature | Status | Notes |
| --- | --- | --- |
| `Feature` and its description | Supported | The prose under a heading becomes its description, which the parser alone leaves empty for Markdown. |
| `Scenario` and its description | Supported | One flow per scenario, named `<file>--<scenario>.yaml`, both parts slugged, `<file>` without `.feature.md`. |
| `Example` (synonym of `Scenario`) | Untested | |
| `Background` of the feature | Untested | Its steps come first in every scenario of the feature that has steps. |
| `Rule` | Untested | |
| `Background` of a `Rule` | Untested | Runs after the feature's background, in the rule's scenarios only. |
| Descriptions of `Rule`, `Background`, `Examples` | Untested | Restored like a scenario's, but not tested. |
| `Scenario Outline` / `Scenario Template` with `<placeholders>` | Untested | One flow per Examples row, placeholders filled in step text and in the scenario's name. Rows that give the same name get flows numbered apart: `-2` on the file, ` (2)` on the flow's `name`. |
| `Examples` / `Scenarios`, several tables per outline | Partial | The table must be indented 2 to 5 spaces, as Markdown with Gherkin requires. Unindented it is prose, and the outline silently yields no scenarios. |
| Escapes in table cells (`\|`, `\n`, `\\`) | Untested | From the parser. |
| `Scenario Outline` with no `Examples` | Silent | Compiles as a plain scenario: `<n>` stays literal in the name, the steps and their `env`. |
| Scenario with no steps | Untested | A flow that only launches the app. The background does not run either. |

## Steps

| Feature | Status | Notes |
| --- | --- | --- |
| `Given`, `When`, `Then`, `And` | Supported | The keyword plays no part in matching: a `Then` step can use a `given` entry. |
| `But` | Untested | Same as `And`. |
| `*` as a step keyword | Silent | Markdown with Gherkin does not have it: `* * text` is prose, and the step is left out. |
| A list item that is not a step (a typo in the keyword) | Silent | Prose: `* Gven a user` is dropped from the scenario. That is how Markdown with Gherkin works, but a warning would catch it. |
| Doc strings | No | Refused at `generate` ("doc strings and data tables are not supported"): a step is one `runFlow`, and its only input is `env`. Note that any fenced code block after a step, even with prose in between, is that step's doc string, so a code sample in a scenario's prose is refused the same way. |
| Data tables | No | Refused at `generate`, as doc strings are. An unindented table under a step is prose: dropped with no error. |

## Tags

| Feature | Status | Notes |
| --- | --- | --- |
| Tags on a scenario | Supported | Written in backticks on the line above the heading. |
| Tags on a feature or a rule, inherited by its scenarios | Untested | `skipTags` on a feature or a rule leaves out all its scenarios. |
| Tags on `Examples` | Partial | The tag reaches the rows, but a `skipTags` tag on one Examples table leaves out **every** row of the outline, not only that table's. |
| A tag in prose | Silent | Any line with a backticked `` `@word` `` is a tag line. In a description it tags the next element: "tag it with `` `@screenshots` ``" turns screenshots on for the next scenario, and a `skipTags` tag skips it. In a scenario's prose it is a parse error that is hard to read. |
| `@screenshots` | Supported | The one tag the package reads itself: a screenshot after every step. Tested on a scenario; on a feature or a rule it works by inheritance. |
| Tag expressions (`not @a and @b`) | No | A target's `skipTags` is a plain list: a scenario with any of them is left out. There is no way to run only the scenarios with a tag. |

## Step matching (`steps.yaml`)

Not Gherkin itself, but what a Cucumber step definition does: how a step's
text finds what runs it.

| Feature | Status | Notes |
| --- | --- | --- |
| [Cucumber Expressions](https://github.com/cucumber/cucumber-expressions): `{string}`, `{int}`, `{}` | Supported | Arguments reach the flow through `vars` and `{N}`, converted, not as written: `{int}` `007` arrives as `7`. |
| Other built-in parameter types (`{float}`, `{word}` and the rest), optional text `(s)`, alternatives `a/b` | Untested | `{float}` `1.50` arrives as `1.5`. |
| Several expressions for one step (aliases) | Supported | They must take the same parameters. |
| Custom parameter types | No | Only the built-in types are registered. |
| Regular expressions | No | Every pattern is read as a Cucumber Expression. |
| Undefined and ambiguous steps | Partial | Refused at `generate`, every one listed, where Cucumber would report them as step results. Deliberate: such a run is never generated. |

## Running and reporting

Runner features rather than language, listed for what a Cucumber user would
look for.

| Feature | Status | Notes |
| --- | --- | --- |
| Before hook | Partial | A target's `launch` flow runs before every scenario, shown as the `Launch` hook in the report. One per target; no tagged hooks. |
| After, BeforeAll/AfterAll, BeforeStep/AfterStep hooks | No | |
| Step results: passed, failed, skipped | Supported | From Maestro's `commands.json`; the steps after a failure are skipped. |
| Attachments | Partial | Screenshots only: the ones `takeScreenshot` took and the one Maestro took when a step failed. |
| Retries, dry run, rerun of failures | No | A run is what `maestro test` does. |

## Known gaps, in order

1. `.feature` files yield nothing, with no error. Parse by extension:
   `.feature` as Gherkin Classic, `.feature.md` as Markdown with Gherkin.
   That also brings `#` comments and `# language:`.
2. A `skipTags` tag on one Examples table leaves out the whole outline.
3. The other Silent rows: a tag in prose, a second `# Feature:` heading, a
   file without one, an unindented Examples or data table, an outline with no
   Examples, a list item that reads almost like a step. Each wants an error or
   a warning.
4. Keywords in other languages: a `language` setting in the config
   (`@cucumber/gherkin` takes a default language).
5. Tests for every Untested row.
6. Doc strings and data tables, for instance passed to the flow as a
   variable.
7. Tag expressions in a target, in place of or next to `skipTags`.
8. Custom parameter types and regular expressions in `steps.yaml`.
