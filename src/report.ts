import { createWriteStream, existsSync, globSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { CucumberHtmlStream } from '@cucumber/html-formatter';
import {
  AttachmentContentEncoding,
  type Envelope,
  HookType,
  IdGenerator,
  StepDefinitionPatternType,
  type TestStepResult,
  TestStepResultStatus,
  TimeConversion,
  version as protocolVersion,
} from '@cucumber/messages';
import { loadProject, type Scenario } from './generate';
import { GenerationError } from './problems';
import { matchStep, type StepEntry } from './vocabulary';

/** One entry of Maestro's `commands.json`: every command it ran, nested ones included, flat and in order. */
interface MaestroCommand {
  command: Record<string, { label?: string; env?: Record<string, string> } | undefined>;
  metadata: {
    status: string;
    timestamp: number;
    duration?: number;
    /** 0 for a command of the flow itself, 1 for one inside a `runFlow` it runs, and so on. */
    depth: number;
    error?: { message: string };
    artifacts?: { type: string; path: string }[];
  };
}

interface FlowRun {
  /** Where the flow's `commands.json` and the files it points at are. */
  dir: string;
  commands: MaestroCommand[];
}

/** A top-level `runFlow` of a generated flow — the launch or one step — and everything it ran. */
interface StepRun {
  label?: string;
  commands: MaestroCommand[];
  /** The flow run's folder, which the commands' artifact paths are relative to. */
  dir: string;
}

export interface ReportOptions {
  configPath: string;
  /** The target the flows were generated for: its skipped scenarios are not in the run. */
  target: string;
  /** What `maestro test --test-output-dir` was given. */
  results: string;
  /** The HTML file to write. */
  output: string;
}

export interface FailedScenario {
  scenario: string;
  /** The text of the step that failed, or `Launch` when the scenario never got past launching the app. */
  step: string;
}

export interface ReportSummary {
  scenarios: number;
  /** The scenarios that failed, in the order they ran. */
  failed: FailedScenario[];
}

const STATUS: Record<string, TestStepResultStatus> = {
  COMPLETED: TestStepResultStatus.PASSED,
  FAILED: TestStepResultStatus.FAILED,
  SKIPPED: TestStepResultStatus.SKIPPED,
};

/**
 * Every flow's run under `results`, by its file name: Maestro puts each flow
 * in a folder named after the flow's `name`, under a timestamped folder, and
 * records the file name only as MAESTRO_FILENAME in the first command. When a
 * flow ran more than once there, the latest run wins.
 */
function readRuns(results: string): Map<string, FlowRun> {
  const runs = new Map<string, FlowRun>();
  for (const file of globSync('**/commands.json', { cwd: results }).sort((a, b) => a.localeCompare(b))) {
    let commands: MaestroCommand[];
    try {
      commands = JSON.parse(readFileSync(path.join(results, file), 'utf8')) as MaestroCommand[];
    } catch {
      continue; // Maestro stopped while writing it: its flow shows as having no results.
    }
    const flow = commands[0]?.command.defineVariablesCommand?.env?.MAESTRO_FILENAME;
    if (flow) runs.set(flow, { dir: path.join(results, path.dirname(file)), commands });
  }
  return runs;
}

/** Splits a flow's commands at its top-level `runFlow`s: the launch first, then one per step that ran. */
function stepRuns({ dir, commands }: FlowRun): StepRun[] {
  const runs: StepRun[] = [];
  for (const command of commands) {
    const runFlow = command.metadata.depth === 0 ? command.command.runFlowCommand : undefined;
    if (runFlow) runs.push({ label: runFlow.label, commands: [command], dir });
    else runs.at(-1)?.commands.push(command);
  }
  return runs;
}

function resultOf({ commands: [runFlow, ...inside] }: StepRun): TestStepResult {
  const failures = [runFlow, ...inside].filter((c) => c.metadata.status === 'FAILED');
  const duration = TimeConversion.millisecondsToDuration(runFlow.metadata.duration ?? 0);
  const status = STATUS[runFlow.metadata.status];
  if (failures.length === 0 && status) return { status, duration };
  if (failures.length === 0) {
    return { status: TestStepResultStatus.FAILED, duration, message: `Maestro left this step ${runFlow.metadata.status}` };
  }
  // The deepest failure comes last and says what actually went wrong; the runFlow around it repeats it.
  return { status: TestStepResultStatus.FAILED, duration, message: failures.at(-1)?.metadata.error?.message };
}

/**
 * The step's own screenshots (`takeScreenshot`), then the one Maestro took
 * when it failed — of the deepest failed command, the one that says why. An
 * optional command that failed inside a step that passed is not its failure.
 */
function screenshotsOf({ commands, dir }: StepRun): string[] {
  const taken = commands.flatMap((c) => c.metadata.artifacts ?? []).filter((a) => a.type === 'TAKE_SCREENSHOT');
  const failure =
    commands[0].metadata.status === 'FAILED'
      ? commands
          .filter((c) => c.metadata.status === 'FAILED')
          .flatMap((c) => c.metadata.artifacts ?? [])
          .findLast((a) => a.type === 'SCREENSHOT')
      : undefined;
  return [...taken, ...(failure ? [failure] : [])]
    .map((a) => path.join(dir, a.path))
    .filter((file) => existsSync(file));
}

/**
 * A test step Maestro has no record of. After a failure that is expected:
 * Maestro stops at the first one, so the step was skipped. Otherwise the run
 * broke off — no results at all, or a record that just ends (Maestro killed,
 * the device gone) — and the step is where the scenario failed.
 */
function notRun(afterFailure: boolean, flowRan: boolean, flow: string): TestStepResult {
  const duration = TimeConversion.millisecondsToDuration(0);
  if (afterFailure) return { status: TestStepResultStatus.SKIPPED, duration };
  const message = flowRan
    ? `Maestro's record of flow ${flow}.yaml stops before this step`
    : `No results from Maestro for flow ${flow}.yaml`;
  return { status: TestStepResultStatus.FAILED, duration, message };
}

function checkRunMatches(scenario: Scenario, steps: readonly StepRun[]): string[] {
  const where = `${scenario.pickle.uri}: "${scenario.pickle.name}"`;
  if (steps.length > scenario.pickle.steps.length + 1) {
    return [`${where}: Maestro ran ${steps.length - 1} steps, the scenario has ${scenario.pickle.steps.length}`];
  }
  return steps.slice(1).flatMap((run, i) =>
    run.label === scenario.pickle.steps[i].text
      ? []
      : [`${where}: step ${i + 1} ran as "${run.label}", but the scenario says "${scenario.pickle.steps[i].text}"`],
  );
}

function meta(): Envelope {
  return {
    meta: {
      protocolVersion,
      implementation: { name: 'gherkin-maestro' },
      runtime: { name: 'node.js', version: process.versions.node },
      os: { name: os.platform(), version: os.release() },
      cpu: { name: os.arch() },
    },
  };
}

/**
 * Joins the scenarios with what Maestro recorded running their flows into
 * Cucumber Messages: each step passed, failed or was skipped as its
 * top-level `runFlow` did, with its screenshots attached. A scenario whose
 * flow left no results fails in its launch. Throws when a recorded run does
 * not fit its scenario — flows generated from other features than these.
 */
export function buildMessages(
  configPath: string,
  target: string,
  results: string,
): { envelopes: Envelope[]; summary: ReportSummary } {
  const problems: string[] = [];
  const project = loadProject(configPath, target, problems);
  if (problems.length > 0) throw new GenerationError(problems);
  const runs = readRuns(results);
  const newId = IdGenerator.incrementing();
  const now = Date.now();

  const definitions = new Map<StepEntry, string>(project.entries.map((entry) => [entry, newId()]));
  const launchHook = newId();
  const testRunStartedId = newId();
  const firstTimestamp = Math.min(...[...runs.values()].map((r) => r.commands[0]?.metadata.timestamp ?? now), now);
  const envelopes: Envelope[] = [
    meta(),
    ...project.envelopes,
    ...[...definitions].map(([entry, id]) => ({
      stepDefinition: {
        id,
        pattern: { source: entry.source, type: StepDefinitionPatternType.CUCUMBER_EXPRESSION },
        sourceReference: { uri: project.config.steps },
      },
    })),
    { hook: { id: launchHook, name: 'Launch', type: HookType.BEFORE_TEST_CASE, sourceReference: {} } },
    { testRunStarted: { id: testRunStartedId, timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(firstTimestamp) } },
  ];

  const mismatches: string[] = [];
  const failed: FailedScenario[] = [];
  let clock = firstTimestamp;
  for (const scenario of project.scenarios) {
    const run = runs.get(scenario.flow);
    const steps = run ? stepRuns(run) : [];
    mismatches.push(...checkRunMatches(scenario, steps));

    const testCaseId = newId();
    const testCaseStartedId = newId();
    const testSteps = [
      { id: newId(), hookId: launchHook },
      ...scenario.pickle.steps.map((step) => {
        const stepDefinitionIds = matchStep(project.entries, step.text).map((m) => definitions.get(m.entry) ?? '');
        return {
          id: newId(),
          pickleStepId: step.id,
          stepDefinitionIds,
          stepMatchArgumentsLists: stepDefinitionIds.map(() => ({ stepMatchArguments: [] })),
        };
      }),
    ];
    clock = run?.commands[0]?.metadata.timestamp ?? clock;
    envelopes.push(
      { testCase: { id: testCaseId, pickleId: scenario.pickle.id, testSteps, testRunStartedId } },
      {
        testCaseStarted: {
          id: testCaseStartedId,
          testCaseId,
          attempt: 0,
          timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(clock),
        },
      },
    );

    let scenarioFailed = false;
    testSteps.forEach(({ id: testStepId }, i) => {
      const stepRun = steps[i];
      const started = stepRun?.commands[0].metadata.timestamp ?? clock;
      const testStepResult = stepRun ? resultOf(stepRun) : notRun(scenarioFailed, !!run, scenario.flow);
      if (testStepResult.status === TestStepResultStatus.FAILED && !scenarioFailed) {
        scenarioFailed = true;
        failed.push({ scenario: scenario.pickle.name, step: i === 0 ? 'Launch' : scenario.pickle.steps[i - 1].text });
      }
      clock = started + TimeConversion.durationToMilliseconds(testStepResult.duration);
      envelopes.push({
        testStepStarted: { testCaseStartedId, testStepId, timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(started) },
      });
      for (const file of stepRun ? screenshotsOf(stepRun) : []) {
        envelopes.push({
          attachment: {
            body: readFileSync(file).toString('base64'),
            contentEncoding: AttachmentContentEncoding.BASE64,
            mediaType: 'image/png',
            fileName: path.basename(file),
            testCaseStartedId,
            testStepId,
          },
        });
      }
      envelopes.push({
        testStepFinished: {
          testCaseStartedId,
          testStepId,
          testStepResult,
          timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(clock),
        },
      });
    });
    envelopes.push({
      testCaseFinished: {
        testCaseStartedId,
        timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(clock),
        willBeRetried: false,
      },
    });
  }
  if (mismatches.length > 0) {
    throw new GenerationError([
      ...mismatches,
      `${results} holds runs of flows other than the ones these features generate: generate and run them again`,
    ]);
  }
  envelopes.push({
    testRunFinished: { testRunStartedId, success: failed.length === 0, timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(clock) },
  });
  return { envelopes, summary: { scenarios: project.scenarios.length, failed } };
}

/** Writes the Cucumber HTML report of a Maestro run: one self-contained file, screenshots inside. */
export async function report({ configPath, target, results, output }: ReportOptions): Promise<ReportSummary> {
  const { envelopes, summary } = buildMessages(configPath, target, results);
  mkdirSync(path.dirname(output), { recursive: true });
  await pipeline(Readable.from(envelopes), new CucumberHtmlStream(), createWriteStream(output));

  return summary;
}
