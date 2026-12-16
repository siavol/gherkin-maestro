import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { generate } from './generate';
import { GenerationError } from './problems';
import { buildMessages, report } from './report';
import { markdownSummary } from './summary';

const USAGE = [
  'Usage: gherkin-maestro generate --config <file> --target <name>',
  '       gherkin-maestro report --config <file> --target <name> --results <maestro --test-output-dir> --output <report.html>',
  '       gherkin-maestro summary --config <file> --target <name> --results <maestro --test-output-dir> [--report-url <url>] [--github]',
].join('\n');

interface Options {
  config?: string;
  target?: string;
  results?: string;
  output?: string;
  'report-url'?: string;
  github?: boolean;
}

function summarize(config: string, target: string, results: string, values: Options): number {
  const { summary } = buildMessages(config, target, results);
  const markdown = markdownSummary(summary, values['report-url']);
  // Fails on what the report counts as failed, which includes runs Maestro itself
  // exited 0 on: a flow that left no results, a record that breaks off.
  const status = summary.failed.length > 0 ? 1 : 0;
  if (!values.github) {
    console.log(markdown);
    return status;
  }
  // The one thing this package knows about GitHub Actions: where a job's summary goes.
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) {
    console.error('--github: GITHUB_STEP_SUMMARY is not set; run it in a GitHub Actions step');
    return 2;
  }
  appendFileSync(file, markdown + '\n');
  return status;
}

async function run(command: string | undefined, values: Options): Promise<number> {
  const { config, target, results, output } = values;
  if (command === 'generate' && config && target) {
    for (const file of generate({ configPath: config, target })) {
      console.log(path.relative(process.cwd(), file));
    }
    return 0;
  }
  if (command === 'report' && config && target && results && output) {
    const { scenarios, failed } = await report({ configPath: config, target, results, output });
    console.log(`${output}: ${scenarios - failed.length} of ${scenarios} scenarios passed`);
    for (const { scenario, step } of failed) console.log(`✗ ${scenario}: ${step}`);
    return 0;
  }
  if (command === 'summary' && config && target && results) return summarize(config, target, results, values);
  console.error(USAGE);
  return 2;
}

/** Runs the CLI and resolves to its exit code. */
export async function main(argv: string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      config: { type: 'string' },
      target: { type: 'string' },
      results: { type: 'string' },
      output: { type: 'string' },
      'report-url': { type: 'string' },
      github: { type: 'boolean' },
    },
  });
  try {
    return await run(positionals[0], values);
  } catch (error) {
    if (!(error instanceof GenerationError)) throw error;
    console.error(error.problems.map((p) => `✗ ${p}`).join('\n'));
    return 1;
  }
}
