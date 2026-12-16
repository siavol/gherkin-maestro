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
  screenshot: boolean;
}

export interface StepMatch {
  entry: StepEntry;
  args: string[];
}

const PLACEHOLDER = /\{(\d+)\}/g;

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

function checkParameters(expressions: CucumberExpression[], vars: Record<string, string>, where: string, problems: string[]) {
  const signatures = expressions.map((e) => `(${parameterTypes(e.ast).join(', ')})`);
  if (new Set(signatures).size > 1) {
    problems.push(`${where}: aliases take different parameters (${signatures.join(' vs ')})`);
  }
  const parameterCount = parameterTypes(expressions[0].ast).length;
  for (const [name, value] of Object.entries(vars)) {
    for (const [, n] of value.matchAll(PLACEHOLDER)) {
      if (Number(n) < 1 || Number(n) > parameterCount) {
        problems.push(`${where}: vars.${name} uses {${n}}, but the step has ${parameterCount} parameter(s)`);
      }
    }
  }
}

/**
 * Loads steps.yaml. Collects every problem it can see without a scenario in
 * hand — an alias that does not parse, aliases disagreeing on parameters, a
 * `{N}` past the parameters, a missing flow file — into `problems`.
 */
export function loadVocabulary(file: string, problems: string[]): StepEntry[] {
  const source = readYaml<{ steps: StepEntrySource[] }>(file, 'steps');
  return source.steps.flatMap((step) => {
    const aliases = [...asList(step.given), ...asList(step.when), ...asList(step.then)];
    const where = `${file}: "${aliases[0]}"`;
    const expressions = compileAliases(aliases, file, problems);
    if (!expressions) return [];
    const vars = step.vars ?? {};
    checkParameters(expressions, vars, where, problems);
    const flow = path.resolve(path.dirname(file), step.maestro);
    if (!existsSync(flow)) problems.push(`${where}: flow ${step.maestro} does not exist`);
    return [{ expressions, source: aliases[0], flow, vars, screenshot: step.screenshot ?? false }];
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

/** The flow's env for one step: each `{N}` replaced by the N-th argument. */
export function resolveVars({ entry, args }: StepMatch): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entry.vars).map(([name, value]) => [
      name,
      value.replaceAll(PLACEHOLDER, (_, n: string) => args[Number(n) - 1]),
    ]),
  );
}
