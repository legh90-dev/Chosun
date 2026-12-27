/** 서버 함수 play가 쓸 게임 규칙을 한 파일로 묶는다. 사용법: npm run build:play [넣을 파일] */
import { build } from 'vite';
import { dirname, basename, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'supabase/functions/play/bundle.js');
await build({
  configFile: false, logLevel: 'error',
  build: { outDir: dirname(out), emptyOutDir: false, minify: true, target: 'es2022', copyPublicDir: false, lib: { entry: resolve('supabase/functions/play/play.ts'), formats: ['es'], fileName: () => basename(out) } },
});
