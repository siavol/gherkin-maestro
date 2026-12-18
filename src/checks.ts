import { dialects } from '@cucumber/gherkin';
import type { Feature, FeatureChild, GherkinDocument, Location, RuleChild, Scenario, Tag } from '@cucumber/messages';

/**
 * Gherkin that parses without an error but would not run as written: a file
 * with nothing to run, an outline with no rows. Holds for any Gherkin syntax.
 */
export function checkDocument(document: GherkinDocument, uri: string): string[] {
  const feature = document.feature;
  if (!feature?.keyword) return [`${uri}:1: no Feature heading, so nothing in the file runs`];
  const problems: string[] = [];
  const outline = new Set(dialects[feature.language]?.scenarioOutline ?? []);
  const scenarios = scenariosOf(feature);
  if (scenarios.length === 0) problems.push(`${uri}:${feature.location.line}: feature "${feature.name}" has no scenarios`);
  for (const scenario of scenarios) {
    if (outline.has(scenario.keyword) && scenario.examples.length === 0) {
      problems.push(`${uri}:${scenario.location.line}: ${scenario.keyword} "${scenario.name}" has no Examples`);
    }
    for (const examples of scenario.examples) {
      if (examples.tableBody.length === 0) {
        problems.push(`${uri}:${examples.location.line}: ${examples.keyword} of "${scenario.name}" has no table rows`);
      }
    }
  }
  return problems;
}

function scenariosOf(feature: Feature): Scenario[] {
  return feature.children.flatMap((child) =>
    child.scenario ? [child.scenario] : (child.rule?.children ?? []).flatMap((c) => (c.scenario ? [c.scenario] : [])),
  );
}

/** Each element with a heading of its own, and what it is. */
type Heading = { line: number; kind: 'feature' | 'rule' | 'background' | 'scenario' | 'examples' };

function headingsOf(feature: Feature): Heading[] {
  const headings: Heading[] = [{ line: feature.location.line, kind: 'feature' }];
  const add = (kind: Heading['kind'], node?: { location: Location }): void => {
    if (node) headings.push({ line: node.location.line, kind });
  };
  const visit = (children: readonly (FeatureChild | RuleChild)[]): void => {
    for (const child of children) {
      add('background', child.background);
      add('scenario', child.scenario);
      child.scenario?.examples.forEach((examples) => add('examples', examples));
      if ('rule' in child && child.rule) {
        add('rule', child.rule);
        visit(child.rule.children);
      }
    }
  };
  visit(feature.children);
  return headings.sort((a, b) => a.line - b.line);
}

/** Every line the parser placed a node on, and every tag. */
function placedOf(document: GherkinDocument): { lines: Set<number>; tags: Tag[] } {
  const lines = new Set<number>();
  const tags: Tag[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const node = value as Record<string, unknown>;
    const line = (node.location as { line?: number } | undefined)?.line;
    if (line !== undefined) lines.add(line);
    if (Array.isArray(node.tags)) tags.push(...(node.tags as Tag[]));
    Object.values(node).forEach(visit);
  };
  visit(document);
  return { lines, tags };
}

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^ {0,3}#{1,6} (.*)$/;
const LIST_ITEM = /^\s*[*+-] +(\S.*)$/;
const TABLE_ROW = /^\s*\|/;
const TAG = /`@[^`\s]+`/g;

interface Keywords {
  elements: string[];
  steps: string[];
}

function keywordsOf(language: string): Keywords {
  const dialect = dialects[language] ?? dialects.en;
  const trim = (keywords: readonly string[]): string[] => keywords.map((k) => k.trim()).filter((k) => k !== '*');
  return {
    elements: trim([
      ...dialect.feature,
      ...dialect.rule,
      ...dialect.background,
      ...dialect.scenario,
      ...dialect.scenarioOutline,
      ...dialect.examples,
    ]),
    steps: trim([...dialect.given, ...dialect.when, ...dialect.then, ...dialect.and, ...dialect.but]),
  };
}

function startsWithKeyword(text: string, keywords: readonly string[]): boolean {
  return keywords.some((k) => text === k || text.startsWith(`${k} `) || text.startsWith(`${k}:`));
}

/**
 * Why a line the parser read as prose was likely meant as Gherkin, if it was.
 * `underScenario`: the line is under a background, a scenario or its Examples,
 * where a list item or a table can only be meant as Gherkin; a feature's or a
 * rule's description may hold any Markdown.
 */
function proseProblem(text: string, underScenario: boolean, keywords: Keywords): string | undefined {
  const heading = HEADING.exec(text)?.[1];
  if (heading !== undefined) {
    return heading.includes(':') || startsWithKeyword(heading, keywords.elements)
      ? 'is not a Gherkin heading here: a misspelt keyword, a missing colon, a second Feature, or one out of place'
      : undefined;
  }
  const item = LIST_ITEM.exec(text)?.[1];
  if (item !== undefined && underScenario) return 'is not a step: a step starts with Given, When, Then, And or But';
  if (item !== undefined && startsWithKeyword(item, keywords.steps)) return 'is a step under no scenario or background';
  if (underScenario && TABLE_ROW.test(text)) {
    return 'is in no table: indent a table 2 to 5 spaces, right under its step or Examples heading';
  }
  return undefined;
}

/**
 * Markdown with Gherkin reads any line it does not recognise as prose, so a
 * misspelt keyword, a table at the wrong indent or a second Feature vanish
 * without an error. This finds such lines (see `proseProblem`) and tags in a
 * line of prose.
 */
export function checkMarkdown(document: GherkinDocument, source: string, uri: string): string[] {
  const feature = document.feature;
  if (!feature?.keyword) return [];
  const found: { line: number; problem: string }[] = [];
  const headings = headingsOf(feature);
  const keywords = keywordsOf(feature.language);
  const { lines: placed, tags } = placedOf(document);
  const lines = source.split(/\r?\n/);
  let fenced = false;
  lines.forEach((text, index) => {
    const line = index + 1;
    if (FENCE.test(text)) fenced = !fenced;
    if (fenced || placed.has(line)) return;
    const owner = headings.findLast((heading) => heading.line < line)?.kind;
    const problem = proseProblem(text, owner !== 'feature' && owner !== 'rule', keywords);
    if (problem) found.push({ line, problem: `${uri}:${line}: "${text.trim()}" ${problem}` });
  });
  for (const line of new Set(tags.map((tag) => tag.location.line))) {
    if (lines[line - 1].replaceAll(TAG, '').trim() !== '') {
      const where = `${uri}:${line}: "${lines[line - 1].trim()}"`;
      found.push({ line, problem: `${where} has a tag in prose, which tags the element below: put tags on a line of their own` });
    }
  }
  return found.sort((a, b) => a.line - b.line).map(({ problem }) => problem);
}
