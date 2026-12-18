import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type Envelope, TestStepResultStatus } from '@cucumber/messages';
import { main } from './cli';
import { GenerationError } from './problems';
import { buildMessages, report } from './report';
import { project } from './testProject';

const FIXTURES = path.join(__dirname, '..', 'fixtures');

/**
 * A `--test-output-dir` as Maestro 2.8 leaves it: a timestamped folder, and
 * in it a folder per flow named after the flow's `name`. The fixtures are
 * runs Maestro recorded on a device, of a scenario shaped like the test
 * project's, with its content swapped for the project's (scripted, so the
 * structure — depths, order, artifacts — is Maestro's own).
 */
function results(fixture: 'green' | 'red' | null): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'gherkin-maestro-results-'));
  if (fixture) cpSync(path.join(FIXTURES, fixture), path.join(dir, '2026-12-07_230443', 'A learner saves a note'), { recursive: true });
  return dir;
}

function messagesOf(resultsDir: string) {
  const { envelopes, summary } = buildMessages(path.join(project(), 'gherkin-maestro.config.yaml'), 'expo', resultsDir);
  const steps = envelopes.flatMap((e) => (e.testCase ? e.testCase.testSteps : []));
  const finished = envelopes.flatMap((e) => (e.testStepFinished ? [e.testStepFinished] : []));
  return {
    envelopes,
    summary,
    statuses: finished.map((f) => f.testStepResult.status),
    messages: finished.map((f) => f.testStepResult.message),
    /** The file names attached to each test step, the launch first. */
    attachments: steps.map((s) => envelopes.flatMap((e) => (e.attachment?.testStepId === s.id ? [e.attachment] : []))),
  };
}

function png(file: string): string {
  return readFileSync(path.join(FIXTURES, file)).toString('base64');
}

test('a scenario the target skips is not in the report, rather than failed at its launch', () => {
  const dir = project({
    'gherkin-maestro.config.yaml':
      'features: features/**/*.feature.md\nsteps: steps.yaml\noutput: generated\ntargets:\n' +
      '  expo:\n    env:\n      APP_ID: host.exp.exponent\n    launch: targets/expo.yaml\n    skipTags: ["@device"]\n',
    'features/more.feature.md': '# Feature: More notes\n\n`@device`\n## Scenario: Only on a device\n\n* Given a new learner\n',
  });

  const { envelopes, summary } = buildMessages(path.join(dir, 'gherkin-maestro.config.yaml'), 'expo', results('green'));

  expect(summary).toEqual({ scenarios: 1, failed: [] });
  expect(envelopes.flatMap((e) => (e.pickle ? [e.pickle.name] : []))).toEqual(['A learner saves a note']);
  const documented = envelopes.flatMap((e) => e.gherkinDocument?.feature?.children ?? []).map((c) => c.scenario?.name);
  expect(documented).toEqual(['A learner saves a note']);
});

test('a green run: every step passed, and the step with a screenshot carries it', () => {
  const { statuses, attachments, summary, envelopes } = messagesOf(results('green'));

  expect(statuses).toEqual(Array(5).fill(TestStepResultStatus.PASSED));
  expect(attachments.map((a) => a.map((x) => x.fileName))).toEqual([
    [],
    [],
    [],
    ['03-the-notes-list-shows-hyvaa-huomenta.png'],
    [],
  ]);
  expect(attachments[3][0]).toMatchObject({
    mediaType: 'image/png',
    contentEncoding: 'BASE64',
    body: png('green/takeScreenshot/notes--a-learner-saves-a-note/03-the-notes-list-shows-hyvaa-huomenta.png'),
  });
  expect(summary).toEqual({ scenarios: 1, failed: [] });
  expect(envelopes.at(-1)?.testRunFinished?.success).toBe(true);
});

test('a scenario from a .feature file is reported like one from a .feature.md file', () => {
  const dir = project({
    'gherkin-maestro.config.yaml':
      'features: features/**/*.feature\nsteps: steps.yaml\noutput: generated\ntargets:\n' +
      '  expo:\n    env:\n      APP_ID: host.exp.exponent\n    launch: targets/expo.yaml\n',
    'features/notes.feature.md': null,
    'features/notes.feature': `Feature: Notes
  A learner keeps notes.

  Scenario: A learner saves a note
    Given a new learner
    When the learner writes the note "Hyvää huomenta"
    Then the notes list shows "Hyvää huomenta"
    And a new learner
`,
  });

  const { envelopes, summary } = buildMessages(path.join(dir, 'gherkin-maestro.config.yaml'), 'expo', results('green'));

  expect(summary).toEqual({ scenarios: 1, failed: [] });
  const finished = envelopes.flatMap((e) => (e.testStepFinished ? [e.testStepFinished.testStepResult.status] : []));
  expect(finished).toEqual(Array(5).fill(TestStepResultStatus.PASSED));
  expect(envelopes.find((e) => e.gherkinDocument)?.gherkinDocument?.uri).toBe('features/notes.feature');
});

test('a red run: the failing step says why and shows the screen, the steps after it are skipped', () => {
  const { statuses, messages, attachments, summary, envelopes } = messagesOf(results('red'));

  expect(statuses).toEqual([
    TestStepResultStatus.PASSED,
    TestStepResultStatus.PASSED,
    TestStepResultStatus.PASSED,
    TestStepResultStatus.FAILED,
    TestStepResultStatus.SKIPPED,
  ]);
  expect(messages[3]).toBe('Element not found: Text matching regex: note: Hyvää huomenta');
  // Maestro screenshots both the failed runFlow and the command inside it that failed; the latter is kept.
  expect(attachments[3].map((a) => a.body)).toEqual([png('red/screenshots/step-035-tapOnElement.png')]);
  expect(summary).toEqual({ scenarios: 1, failed: [{ scenario: 'A learner saves a note', step: 'the notes list shows "Hyvää huomenta"' }] });
  expect(envelopes.at(-1)?.testRunFinished?.success).toBe(false);
});

test('a scenario whose flow left no results fails at its launch', () => {
  const { statuses, messages, summary } = messagesOf(results(null));

  expect(statuses).toEqual([TestStepResultStatus.FAILED, ...Array(4).fill(TestStepResultStatus.SKIPPED)]);
  expect(messages[0]).toBe('No results from Maestro for flow notes--a-learner-saves-a-note.yaml');
  expect(summary.failed).toEqual([{ scenario: 'A learner saves a note', step: 'Launch' }]);
});

test('a record that breaks off with nothing failed fails where it stops, not green', () => {
  const dir = results('green');
  const file = path.join(dir, '2026-12-07_230443', 'A learner saves a note', 'commands.json');
  const commands = JSON.parse(readFileSync(file, 'utf8')) as { command: { runFlowCommand?: { label?: string } } }[];
  const cut = commands.findIndex((c) => c.command.runFlowCommand?.label === 'the notes list shows "Hyvää huomenta"');
  writeFileSync(file, JSON.stringify(commands.slice(0, cut)));

  const { statuses, messages, summary } = messagesOf(dir);

  expect(statuses.slice(3)).toEqual([TestStepResultStatus.FAILED, TestStepResultStatus.SKIPPED]);
  expect(messages[3]).toBe("Maestro's record of flow notes--a-learner-saves-a-note.yaml stops before this step");
  expect(summary.failed).toEqual([{ scenario: 'A learner saves a note', step: 'the notes list shows "Hyvää huomenta"' }]);
});

test('an unreadable record counts as no results, and the rest of the report is still written', () => {
  const dir = results('green');
  writeFileSync(path.join(dir, '2026-12-07_230443', 'A learner saves a note', 'commands.json'), '[{"command": {');

  expect(messagesOf(dir).messages[0]).toBe('No results from Maestro for flow notes--a-learner-saves-a-note.yaml');
});

test('a step is linked to the vocabulary entry it matched', () => {
  const { envelopes } = messagesOf(results('green'));

  const definitions = new Map(envelopes.flatMap((e) => (e.stepDefinition ? [[e.stepDefinition.id, e.stepDefinition] as const] : [])));
  const testCase = envelopes.find((e): e is Required<Pick<Envelope, 'testCase'>> => !!e.testCase)?.testCase;
  expect(testCase?.testSteps.slice(1).map((s) => definitions.get(s.stepDefinitionIds?.[0] ?? '')?.pattern.source)).toEqual([
    'a new learner',
    'the learner writes the note {string}',
    'the notes list shows {string}',
    'a new learner',
  ]);
});

test('a run of a flow generated from another version of the scenario is refused', () => {
  const dir = results('green');
  const file = path.join(dir, '2026-12-07_230443', 'A learner saves a note', 'commands.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace('"label": "a new learner"', '"label": "a returning learner"'));

  expect(() => messagesOf(dir)).toThrow(GenerationError);
  expect(() => messagesOf(dir)).toThrow(/step 1 ran as "a returning learner", but the scenario says "a new learner"/);
});

test('the report is one HTML file, screenshots inside', async () => {
  const dir = project();
  const output = path.join(dir, 'report.html');

  await report({ configPath: path.join(dir, 'gherkin-maestro.config.yaml'), target: 'expo', results: results('red'), output });

  const html = readFileSync(output, 'utf8');
  expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
  expect(html).toContain(png('red/screenshots/step-035-tapOnElement.png'));
  expect(html).not.toMatch(/<script[^>]+src=/);
});

describe('gherkin-maestro report', () => {
  let output: string[];
  beforeEach(() => {
    output = [];
    jest.spyOn(console, 'log').mockImplementation((message: string) => output.push(message));
  });
  afterEach(() => jest.restoreAllMocks());

  test('writes the report and names the failed scenarios, exiting 0: the run itself is what fails', async () => {
    const dir = project();
    const html = path.join(dir, 'report.html');

    await expect(
      main(['report', '--config', path.join(dir, 'gherkin-maestro.config.yaml'), '--target', 'expo', '--results', results('red'), '--output', html]),
    ).resolves.toBe(0);

    expect(output).toEqual([`${html}: 0 of 1 scenarios passed`, '✗ A learner saves a note: the notes list shows "Hyvää huomenta"']);
  });
});

describe('gherkin-maestro summary --github', () => {
  const env = process.env.GITHUB_STEP_SUMMARY;
  afterEach(() => {
    process.env.GITHUB_STEP_SUMMARY = env;
    jest.restoreAllMocks();
  });

  test("appends the run's Markdown to the job summary, after what is already there, and fails on a failed scenario", async () => {
    const dir = project();
    const file = path.join(dir, 'step-summary.md');
    writeFileSync(file, 'earlier\n');
    process.env.GITHUB_STEP_SUMMARY = file;
    const args = ['summary', '--config', path.join(dir, 'gherkin-maestro.config.yaml'), '--target', 'expo', '--results', results('red')];

    await expect(main([...args, '--report-url', 'https://example.test/report', '--github'])).resolves.toBe(1);

    expect(readFileSync(file, 'utf8')).toBe(
      [
        'earlier',
        '### ❌ 0 of 1 scenarios passed',
        '',
        '| Scenario | Failed step |',
        '| --- | --- |',
        '| A learner saves a note | the notes list shows "Hyvää huomenta" |',
        '',
        '[The Cucumber HTML report](https://example.test/report)',
        '',
        '',
      ].join('\n'),
    );
  });

  test('a green run exits 0', async () => {
    process.env.GITHUB_STEP_SUMMARY = path.join(project(), 'step-summary.md');
    const dir = project();

    await expect(
      main(['summary', '--config', path.join(dir, 'gherkin-maestro.config.yaml'), '--target', 'expo', '--results', results('green'), '--github']),
    ).resolves.toBe(0);
  });

  test('outside GitHub Actions it refuses rather than writing nowhere', async () => {
    delete process.env.GITHUB_STEP_SUMMARY;
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const dir = project();

    await expect(
      main(['summary', '--config', path.join(dir, 'gherkin-maestro.config.yaml'), '--target', 'expo', '--results', results('green'), '--github']),
    ).resolves.toBe(2);
  });
});
