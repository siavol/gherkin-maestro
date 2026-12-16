import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import jest from 'eslint-plugin-jest';
import promise from 'eslint-plugin-promise';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';

const testFiles = ['**/*.test.ts'];

export default [
  { ignores: ['node_modules/**', 'dist/**', 'coverage/**', '.scannerwork/**'] },
  js.configs.recommended,
  // Type-aware rules are left out: they need parserOptions.project and are markedly slower.
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  {
    // SonarCloud borrows these from other plugins under its own S-keys; linting
    // them here catches locally what the PR's Sonar scan would flag.
    plugins: { promise, unicorn },
    rules: {
      '@typescript-eslint/prefer-for-of': 'error', // S4138
      'promise/catch-or-return': 'error', // S9383
      'unicorn/prefer-single-call': 'error', // S7778
      'unicorn/prefer-at': 'error', // S7755
      'unicorn/prefer-string-raw': 'error', // S7780
      'unicorn/prefer-set-has': 'error', // S7776
      'unicorn/prefer-node-protocol': 'error', // S7772
      'unicorn/no-anonymous-default-export': 'error', // S7726
      'unicorn/prefer-type-error': 'error', // S7786
      'unicorn/prefer-math-min-max': 'error', // S7766
      'unicorn/prefer-includes': 'error', // S7765
      'unicorn/prefer-export-from': 'error', // S7763
    },
  },
  {
    languageOptions: { globals: { ...globals.node, ...globals.es2024 } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  { files: testFiles, ...jest.configs['flat/recommended'] },
  {
    // A skipped test, a test with no assertion, or an assertion the runner
    // cannot see all read as green.
    files: testFiles,
    rules: {
      'jest/no-disabled-tests': 'error',
      'jest/no-focused-tests': 'error',
      'jest/expect-expect': 'error',
      'jest/no-conditional-expect': 'error',
      'jest/no-standalone-expect': 'error',
      'jest/valid-expect': 'error',
    },
  },
];
