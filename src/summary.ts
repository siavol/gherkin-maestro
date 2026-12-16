import type { ReportSummary } from './report';

/** A table cell: a pipe or a line break would end it early. */
function cell(text: string): string {
  return text
    .split('\n')
    .map((line) => line.trim())
    .join(' ')
    .replaceAll('|', String.raw`\|`);
}

/** The run in Markdown: how many scenarios passed, a table of the failed ones and the step each failed at, the report's link. */
export function markdownSummary({ scenarios, failed }: ReportSummary, reportUrl?: string): string {
  const icon = failed.length === 0 ? '✅' : '❌';
  const lines = [`### ${icon} ${scenarios - failed.length} of ${scenarios} scenarios passed`, ''];
  if (failed.length > 0) {
    lines.push('| Scenario | Failed step |', '| --- | --- |', ...failed.map((f) => `| ${cell(f.scenario)} | ${cell(f.step)} |`), '');
  }
  if (reportUrl) lines.push(`[The Cucumber HTML report](${reportUrl})`, '');
  return lines.join('\n');
}
