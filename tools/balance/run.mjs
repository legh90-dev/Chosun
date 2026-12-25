/** simulate.ts를 묶어 실행한다. 게임 빌드에는 들어가지 않는다. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const dir = mkdtempSync(join(tmpdir(), 'balance-'));
try {
  await build({
    configFile: false, logLevel: 'error',
    build: { ssr: fileURLToPath(new URL('simulate.ts', import.meta.url)), outDir: dir, minify: false, rollupOptions: { output: { entryFileNames: 'simulate.mjs' } } },
  });
  await import(pathToFileURL(join(dir, 'simulate.mjs')).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
