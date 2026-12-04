interface SecretPattern {
  label: string;
  pattern: RegExp;
}

const SECRET_PATTERNS: SecretPattern[] = [
  { label: 'private key header', pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
  { label: 'AWS access key id', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { label: 'GitHub token', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}/ },
  { label: 'Slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { label: 'API key (sk- prefix)', pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { label: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}/ },
];

/**
 * Labels of the secret formats found in `text`. Returns labels only, never the
 * matched text, so a report cannot leak what it found.
 *
 * @example findSecrets('key = AKIA' + 'ABCDEFGHIJKLMNOP') // ['AWS access key id']
 */
export function findSecrets(text: string): string[] {
  return SECRET_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label);
}
