import { dialects } from '@cucumber/gherkin';
import type { Feature, FeatureChild, GherkinDocument, RuleChild, Scenario } from '@cucumber/messages';

/** Every node of a document that has a location, with its line. */
export function locatedNodes(document: GherkinDocument): { line: number; node: Record<string, unknown> }[] {
  const found: { line: number; node: Record<string, unknown> }[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const node = value as Record<string, unknown>;
    const line = (node.location as { line?: number } | undefined)?.line;
    if (line !== undefined) found.push({ line, node });
    Object.values(node).forEach(visit);
  };
  visit(document);
  return found;
}

/**
 * Gherkin that parses without an error but would not run as written: a file
 * with nothing to run, a scenario with no steps, an outline with no rows.
 * Holds for any Gherkin syntax.
 */
export function checkDocument(document: GherkinDocument, uri: string): string[] {
  const feature = document.feature;
  if (!feature?.keyword) return [`${uri}:1: no Feature heading, so nothing in the file runs`];
  const problems: string[] = [];
  const outline = new Set(dialects[feature.language]?.scenarioOutline ?? []);
  const scenarios = elementsOf(feature).flatMap((e) => (e.scenario ? [e.scenario] : []));
  if (scenarios.length === 0) problems.push(`${uri}:${feature.location.line}: feature "${feature.name}" has no scenarios`);
  for (const scenario of scenarios) {
    const where = `${uri}:${scenario.location.line}: ${scenario.keyword} "${scenario.name}"`;
    if (scenario.steps.length === 0) problems.push(`${where} has no steps`);
    if (outline.has(scenario.keyword) && scenario.examples.length === 0) problems.push(`${where} has no Examples`);
    for (const examples of scenario.examples) {
      if (examples.tableBody.length === 0) {
        problems.push(`${uri}:${examples.location.line}: ${examples.keyword} of "${scenario.name}" has no table rows`);
      }
    }
  }
  return problems;
}

/** An element with a heading of its own: what it is, and the lines of its steps. */
interface Element {
  line: number;
  kind: 'feature' | 'rule' | 'background' | 'scenario' | 'examples';
  steps: number[];
  scenario?: Scenario;
}

function elementsOf(feature: Feature): Element[] {
  const elements: Element[] = [{ line: feature.location.line, kind: 'feature', steps: [] }];
  const visit = (children: readonly (FeatureChild | RuleChild)[]): void => {
    for (const child of children) {
      const { background, scenario } = child;
      const element = background ?? scenario;
      if (element) {
        const steps = element.steps.map((step) => step.location.line);
        elements.push({ line: element.location.line, kind: scenario ? 'scenario' : 'background', steps, scenario });
      }
      scenario?.examples.forEach((e) => elements.push({ line: e.location.line, kind: 'examples', steps: [] }));
      if ('rule' in child && child.rule) {
        elements.push({ line: child.rule.location.line, kind: 'rule', steps: [] });
        visit(child.rule.children);
      }
    }
  };
  visit(feature.children);
  return elements.sort((a, b) => a.line - b.line);
}

// Markdown with Gherkin has English keywords only: it does not read `# language:`.
const english = dialects.en;
const trimmed = (keywords: readonly string[]): string[] => keywords.map((k) => k.trim()).filter((k) => k !== '*');
const FEATURE_KEYWORDS = trimmed(english.feature);
const ELEMENT_KEYWORDS = trimmed([
  ...english.feature,
  ...english.rule,
  ...english.background,
  ...english.scenario,
  ...english.scenarioOutline,
  ...english.examples,
]);
const STEP_KEYWORDS = trimmed([...english.given, ...english.when, ...english.then, ...english.and, ...english.but]);

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}#{1,6} (.*)$/;
const LIST_ITEM = /^\s*(?:[*+-]|\d+[.)]) +(\S.*)$/;
const TABLE_ROW = /^\s*\|/;
const BACKTICKED_TAG = /`@[^`\s]+`/g;

function keywordOf(text: string, keywords: readonly string[]): string | undefined {
  return keywords.find((k) => text === k || text.startsWith(`${k} `) || text.startsWith(`${k}:`));
}

function isStepLike(text: string): boolean {
  const item = LIST_ITEM.exec(text)?.[1];
  return item !== undefined && keywordOf(item, STEP_KEYWORDS) !== undefined;
}

/** A line of bare tags, `@a @b`, which Markdown with Gherkin reads as prose. */
function isBareTags(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return words[0] !== '' && words.every((word) => /^@[^`@]+$/.test(word));
}

/** Lines inside fenced code blocks, which hold no Gherkin of their own. */
function fencedLines(lines: readonly string[]): Set<number> {
  const fenced = new Set<number>();
  let fence: string | undefined;
  lines.forEach((text, index) => {
    const marker = FENCE.exec(text)?.[1];
    if (fence || marker) fenced.add(index + 1);
    if (!fence) fence = marker;
    else if (marker?.[0] === fence[0] && marker.length >= fence.length && text.trim() === marker) fence = undefined;
  });
  return fenced;
}

/** What a line the parser read as prose sits in. */
interface Context {
  text: string;
  /** The element the line is under. */
  owner: Element;
  /** Whether the owner's steps start above the line: its description is over. */
  stepped: boolean;
  /** Whether steps follow the line before the next element. */
  stepsBelow: () => boolean;
  /** Whether the line above was a table row read as prose. */
  tableAbove: boolean;
}

/** Why a heading the parser read as prose is a problem, if it is. */
function headingProblem(heading: string, { owner, stepped, stepsBelow }: Context): string | undefined {
  const keyword = keywordOf(heading, ELEMENT_KEYWORDS);
  if (keyword && heading.startsWith(`${keyword}:`)) {
    return FEATURE_KEYWORDS.includes(keyword) ? 'is a second Feature: a file holds one' : 'is out of place';
  }
  const underSteps = owner.kind === 'scenario' || owner.kind === 'background';
  if ((stepped || !underSteps) && stepsBelow()) {
    const join = underSteps ? `join the ${owner.kind} above` : 'belong to no scenario';
    return `is no Gherkin heading (a misspelt keyword, or no colon?), so the steps below ${join}`;
  }
  return undefined;
}

/** Why another line the parser read as prose was likely meant as Gherkin, if it was. */
function lineProblem({ text, owner, stepped, tableAbove }: Context): string | undefined {
  const underSteps = owner.kind === 'scenario' || owner.kind === 'background';
  if (isStepLike(text)) {
    return underSteps ? 'is not a step: a step is a list item marked *, - or +' : 'is a step under no scenario or background';
  }
  if (stepped && LIST_ITEM.test(text)) return 'is not a step: a step starts with Given, When, Then, And or But';
  if (stepped && keywordOf(text.trim(), STEP_KEYWORDS)) return 'is not a step: a step is a list item marked *, - or +';
  if (TABLE_ROW.test(text) && (stepped || owner.kind === 'examples')) {
    // One problem per table, at its first row.
    return tableAbove ? undefined : 'is not read as a table: indent it 2 to 5 spaces under its step or Examples heading';
  }
  if (isBareTags(text)) return 'is read as prose: write a tag in backticks, `@tag`';
  return undefined;
}

/**
 * Markdown with Gherkin reads any line it does not recognise as prose, so a
 * misspelt keyword, a table at the wrong indent or a second Feature vanish
 * without an error. This finds such lines. A description may hold any
 * Markdown, so lists and tables count only after a scenario's or a
 * background's first step, and other headings only where steps follow them.
 */
export function checkMarkdown(document: GherkinDocument, source: string, uri: string): string[] {
  const feature = document.feature;
  if (!feature?.keyword) return [];
  const elements = elementsOf(feature);
  const elementLines = new Set(elements.map((e) => e.line));
  const stepLines = new Set(elements.flatMap((e) => e.steps));
  const nodes = locatedNodes(document);
  const placed = new Set(nodes.map(({ line }) => line));
  const lines = source.split(/\r?\n/);
  const skipped = fencedLines(lines);
  const found: { line: number; problem: string }[] = [];
  const refuse = (line: number, problem: string): void => {
    found.push({ line, problem: `${uri}:${line}: "${lines[line - 1].trim()}" ${problem}` });
  };
  const stepsBelow = (line: number): boolean => {
    for (let next = line + 1; next <= lines.length && !elementLines.has(next); next++) {
      if (stepLines.has(next) || (!placed.has(next) && isStepLike(lines[next - 1]))) return true;
    }
    return false;
  };

  let quiet = false; // after a refused heading, until the next element: its steps would only repeat the problem
  lines.forEach((text, index) => {
    const line = index + 1;
    if (elementLines.has(line)) quiet = false;
    const owner = elements.findLast((e) => e.line < line);
    if (!owner || quiet || placed.has(line) || skipped.has(line)) return;
    const context: Context = {
      text,
      owner,
      stepped: owner.steps.some((step) => step < line),
      stepsBelow: () => stepsBelow(line),
      tableAbove: line > 1 && !placed.has(line - 1) && TABLE_ROW.test(lines[line - 2]),
    };
    const heading = HEADING.exec(text)?.[1];
    const problem = heading === undefined ? lineProblem(context) : headingProblem(heading, context);
    if (problem) refuse(line, problem);
    quiet = heading !== undefined && problem !== undefined;
  });

  for (const { line, node } of nodes) {
    const tag = typeof node.name === 'string' && node.name.startsWith('@') && !('keyword' in node);
    if (tag && lines[line - 1].replaceAll(BACKTICKED_TAG, '').trim() !== '') {
      refuse(line, 'has a tag in prose, which tags the element below: put tags on a line of their own');
    }
  }
  const unique = new Map(found.map(({ line, problem }) => [problem, line]));
  return [...unique].sort((a, b) => a[1] - b[1]).map(([problem]) => problem);
}
