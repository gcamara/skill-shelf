import { parse } from 'yaml';

/**
 * Parses YAML text. The only module that knows which YAML library is used, so
 * swapping it touches one file.
 *
 * @example readYaml('name: fix-bug') // { name: 'fix-bug' }
 * @throws Error naming the YAML problem when the text is not valid YAML.
 */
export function readYaml(text: string): unknown {
  try {
    return parse(text) as unknown;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`invalid YAML: ${reason}`);
  }
}
