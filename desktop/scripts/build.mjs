// Bundles the main process and the preload script with esbuild, so the Electron
// build can import the CLI's .ts sources from ../src. Tests do not need this:
// they run straight from source with `node --test`.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });

await build({
  entryPoints: ['main/main.ts'],
  outfile: 'dist/main.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['electron'],
  // Bundled CommonJS dependencies (yaml) may call require; give them one.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
});

// A sandboxed preload cannot be an ES module.
await build({
  entryPoints: ['preload/preload.ts'],
  outfile: 'dist/preload.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
});

copyFileSync('main/placeholder.html', 'dist/placeholder.html');
copyFileSync('main/assets/tray-icon.png', 'dist/tray-icon.png');
