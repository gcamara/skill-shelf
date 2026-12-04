export type Logger = (event: string, fields?: Record<string, string | number | boolean>) => void;

/**
 * One JSON object per line on stdout, for whatever collects the container's logs.
 *
 * @example jsonLogger(process.stdout.write.bind(process.stdout))('listening', { port: 8080 })
 */
export function jsonLogger(write: (line: string) => unknown, now: () => Date = () => new Date()): Logger {
  return (event, fields = {}) => {
    write(JSON.stringify({ time: now().toISOString(), event, ...fields }) + '\n');
  };
}
