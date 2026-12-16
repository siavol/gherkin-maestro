import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import { parse } from 'yaml';

/** Everything wrong with the input, reported at once rather than one run per mistake. */
export class GenerationError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(problems.join('\n'));
    this.name = 'GenerationError';
  }
}

const ajv = new Ajv({ allErrors: true });

function loadSchema(name: string) {
  return ajv.compile(JSON.parse(readFileSync(path.join(__dirname, '..', 'schemas', name), 'utf8')));
}

const validators = {
  config: loadSchema('config.schema.json'),
  steps: loadSchema('steps.schema.json'),
};

/** Reads a YAML file and checks it against one of the package's JSON Schemas. */
export function readYaml<T>(file: string, schema: keyof typeof validators): T {
  let data: unknown;
  try {
    data = parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new GenerationError([`${file}: ${(error as Error).message}`]);
  }
  const validate = validators[schema];
  if (!validate(data)) {
    throw new GenerationError(
      (validate.errors ?? []).map((e) => `${file}: ${e.instancePath || '/'} ${e.message ?? 'is invalid'}`),
    );
  }
  return data as T;
}
