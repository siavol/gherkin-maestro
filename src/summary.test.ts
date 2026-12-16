import { markdownSummary } from './summary';

test('a green run is one line, with no table', () => {
  expect(markdownSummary({ scenarios: 3, failed: [] })).toBe('### ✅ 3 of 3 scenarios passed\n');
});

test('a pipe or a line break in a step cannot break the table', () => {
  const markdown = markdownSummary({ scenarios: 2, failed: [{ scenario: 'a | b', step: 'line one\n  line two' }] });

  expect(markdown).toContain(String.raw`| a \| b | line one line two |`);
});
