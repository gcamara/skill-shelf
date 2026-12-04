import { readConfig } from './config.ts';
import { jsonLogger } from './log.ts';
import { createRelay } from './server.ts';

const log = jsonLogger((line) => process.stdout.write(line as string));
try {
  const config = readConfig(process.env);
  const server = createRelay({ secret: config.secret, allowedLibraries: config.allowedLibraries, log });
  server.listen(config.port, () => log('listening', { port: config.port }));
} catch (error) {
  log('refused-to-start', { message: error instanceof Error ? error.message : String(error) });
  process.exit(1);
}
