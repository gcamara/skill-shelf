import { checkLibrary } from '../check/library-check.ts';

/**
 * Runs the Check on a Library folder; exit code 1 when any rule fails.
 *
 * @example const code = await checkCommand('.', console.log)
 */
export async function checkCommand(directory: string, print: (line: string) => void): Promise<number> {
  const violations = checkLibrary(directory);
  for (const violation of violations) print(`${violation.path}: [${violation.rule}] ${violation.message}`);
  if (violations.length === 0) {
    print('Check passed: no violations.');
    return 0;
  }
  print(`${violations.length} violation(s).`);
  return 1;
}
