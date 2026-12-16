import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const FEATURE = `# Feature: Notes

A learner keeps notes.

## Scenario: A learner saves a note

* Given a new learner
* When the learner writes the note "Hyvää huomenta"
* Then the notes list shows "Hyvää huomenta"
* And a new learner
`;

const STEPS = `
steps:
  - given: a new learner
    maestro: flows/new-learner.yaml
  - when:
      - the learner writes the note {string}
      - the learner types the note {string}
    maestro: flows/write-note.yaml
    vars:
      TEXT: "{1}"
  - then: the notes list shows {string}
    maestro: flows/list-shows.yaml
    vars:
      TEXT: "note: {1}"
    screenshot: true
`;

const CONFIG = `
features: features/**/*.feature.md
steps: steps.yaml
output: generated
targets:
  expo:
    env:
      APP_ID: host.exp.exponent
    launch: targets/expo.yaml
`;

/** A throwaway project for the tests: the files above, with any of them replaced or removed. */
export function project(files: Record<string, string | null> = {}): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'gherkin-maestro-'));
  const all: Record<string, string | null> = {
    'gherkin-maestro.config.yaml': CONFIG,
    'steps.yaml': STEPS,
    'features/notes.feature.md': FEATURE,
    'flows/new-learner.yaml': '',
    'flows/write-note.yaml': '',
    'flows/list-shows.yaml': '',
    'targets/expo.yaml': '',
    ...files,
  };
  for (const [name, content] of Object.entries(all)) {
    if (content === null) continue;
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

