import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  CucumberExpression,
  type Node,
  NodeType,
  ParameterTypeRegistry,
} from '@cucumber/cucumber-expressions';
import { readYaml } from './problems';

interface StepEntrySource {
  given?: string | string[];
  when?: string | string[];
  then?: string | string[];
  maestro: string;
  vars?: Record<string, string>;
  screenshot?: boolean;
}

export interface StepEntry {
  expressions: CucumberExpression[];
  /** The first alias, as it reads in steps.yaml. */
  source: string;
  /** Absolute path of the Maestro flow. */
  flow: string;
  vars: Record<string, string>;
  /** The step argument the entry's vars take, if any: a step must have exactly that one. */
  argument?: StepArgumentKind;
  screenshot: boolean;
}

export type StepArgumentKind = 'docString' | 'dataTable';

export interface StepMatch {
  entry: StepEntry;
  args: string[];
}

/** `{N}`, the N-th parameter, or `{docString}` / `{dataTable}`, the step's argument. */
const PLACEHOLDER = /\{(\d+|docString|dataTable)\}/g;
const ARGUMENT_NAMES: readonly string[] = ['docString', 'dataTable'] satisfies StepArgumentKind[];

function parameterTypes(node: Node): string[] {
  if (node.type === NodeType.parameter) return [node.text()];
  return (node.nodes ?? []).flatMap(parameterTypes);
}

function asList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return typeof value === 'string' ? [value] : value;
}

function compileAliases(aliases: string[], file: string, problems: string[]): CucumberExpression[] | undefined {
  const registry = new ParameterTypeRegistry();
  const expressions: CucumberExpression[] = [];
  for (const alias of aliases) {
    try {
      expressions.push(new CucumberExpression(alias, registry));
    } catch (error) {
      problems.push(`${file}: "${alias}" is not a valid Cucumber Expression: ${(error as Error).message}`);
    }
  }
  return expressions.length === aliases.length ? expressions : undefined;
}

/** Checks the entry's aliases and vars against each other; returns the step argument its vars take. */
function checkParameters(
  expressions: CucumberExpression[],
  vars: Record<string, string>,
  where: string,
  problems: string[],
): StepArgumentKind | undefined {
  const signatures = expressions.map((e) => `(${parameterTypes(e.ast).join(', ')})`);
  if (new Set(signatures).size > 1) {
    problems.push(`${where}: aliases take different parameters (${signatures.join(' vs ')})`);
  }
  const parameterCount = parameterTypes(expressions[0].ast).length;
  const argumentKinds = new Set<StepArgumentKind>();
  for (const [name, value] of Object.entries(vars)) {
    for (const [, n] of value.matchAll(PLACEHOLDER)) {
      if (ARGUMENT_NAMES.includes(n)) argumentKinds.add(n as StepArgumentKind);
      else if (Number(n) < 1 || Number(n) > parameterCount) {
        problems.push(`${where}: vars.${name} uses {${n}}, but the step has ${parameterCount} parameter(s)`);
      }
    }
  }
  if (argumentKinds.size > 1) problems.push(`${where}: vars use both {docString} and {dataTable}, but a step has at most one`);
  return [...argumentKinds][0];
}

/**
 * Loads steps.yaml. Collects every problem it can see without a scenario in
 * hand — an alias that does not parse, aliases disagreeing on parameters, a
 * `{N}` past the parameters, both `{docString}` and `{dataTable}` in one
 * entry, a missing flow file — into `problems`.
 */
export function loadVocabulary(file: string, problems: string[]): StepEntry[] {
  const source = readYaml<{ steps: StepEntrySource[] }>(file, 'steps');
  return source.steps.flatMap((step) => {
    const aliases = [...asList(step.given), ...asList(step.when), ...asList(step.then)];
    const where = `${file}: "${aliases[0]}"`;
    const expressions = compileAliases(aliases, file, problems);
    if (!expressions) return [];
    const vars = step.vars ?? {};
    const argument = checkParameters(expressions, vars, where, problems);
    const flow = path.resolve(path.dirname(file), step.maestro);
    if (!existsSync(flow)) problems.push(`${where}: flow ${step.maestro} does not exist`);
    return [{ expressions, source: aliases[0], flow, vars, argument, screenshot: step.screenshot ?? false }];
  });
}

/** Matches a step by its text alone: the keyword plays no part. */
export function matchStep(entries: readonly StepEntry[], text: string): StepMatch[] {
  return entries.flatMap((entry) => {
    for (const expression of entry.expressions) {
      const args = expression.match(text);
      if (args) return [{ entry, args: args.map((a) => String(a.getValue(null))) }];
    }
    return [];
  });
}

/**
 * The flow's env for one step: each `{N}` replaced by the N-th argument,
 * `{docString}` by the step's doc string, `{dataTable}` by its data table as
 * JSON (an array of rows, each an array of cells). `stepArgument` is the
 * value for the entry's own `argument`, which the caller has checked.
 */
export function resolveVars({ entry, args }: StepMatch, stepArgument = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entry.vars).map(([name, value]) => [
      name,
      value.replaceAll(PLACEHOLDER, (_, n: string) => (ARGUMENT_NAMES.includes(n) ? stepArgument : args[Number(n) - 1])),
    ]),
  );
}
