import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { refuseBuild, tracesIn } from './tools/online-guard.ts';

/**
 * vite build                기기에 저장하는 혼자 하는 게임(dist)
 * vite build --mode online  로그인해서 하는 지인용 게임(dist-online). 서버 주소는 .env.online에 있다
 * vite build --mode town    마을을 켠 시험용 게임(dist-town). 운영에는 올리지 않는다
 * vite build --mode preview Vercel 프리뷰에 올리는 시험판(dist-preview). 마을을 켜고 서버와 완전히 끊는다
 */
const NAME: Record<string, string> = { online: 'dist-online', town: 'dist-town', preview: 'dist-preview' };

/** 서버 없는 빌드에 서버 주소나 키가 섞여 들어갔으면 빌드를 실패시킨다 */
const noServer = (): Plugin => ({
  name: 'no-server',
  apply: 'build',
  writeBundle({ dir }) {
    const found = readdirSync(dir!, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && !/\.(webp|png|jpg|woff2?|mp3|ogg)$/.test(f.name))
      .flatMap((f) => tracesIn(readFileSync(join(f.parentPath, f.name), 'utf8')).map((t) => `${f.name} (${t})`));
    if (found.length > 0) this.error(`서버 없는 빌드에 서버의 흔적이 있습니다: ${found.join(', ')}`);
  },
});
const page = (name: string, tags: Record<string, string>[]): Plugin => ({
  name,
  transformIndexHtml: () => tags.map((attrs) => ({ tag: 'meta', attrs, injectTo: 'head-prepend' as const })),
});
// 검색에 나오지 않게 한다. 접근을 막는 것은 로그인이다.
const HIDDEN = { name: 'robots', content: 'noindex, nofollow' };
// 코드에 실수가 있어도 브라우저가 다른 주소로 보내는 요청(fetch, 웹소켓, 비콘)과 양식 전송을 막는다.
const SHUT = { 'http-equiv': 'Content-Security-Policy', content: "connect-src 'self' blob: data:; form-action 'none'" };

export default defineConfig(({ mode, command }) => {
  const refused = refuseBuild({ mode, vercel: process.env.VERCEL_ENV, env: loadEnv(mode, '.'), allowLive: process.env.ALLOW_LIVE === '1' });
  if (refused) throw new Error(refused);
  return {
  // 상대 경로로 빌드해 어떤 하위 경로에 올려도 실행되게 한다.
  base: './',
  // 어느 커밋이 올라갔는지 성능 표시에 보인다. Vercel이 빌드할 때 넣어 준다.
  define: { __COMMIT__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || '로컬') },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  // 수만 번 되풀이해 확률을 재는 시험이 있어, 다른 시험과 함께 돌 때의 여유를 둔다.
  test: { testTimeout: 60_000 },
  // Phaser 자체가 1MB를 넘으므로 경고 기준만 올린다.
  build: { chunkSizeWarningLimit: 1600, outDir: NAME[mode] ?? 'dist' },
  plugins: mode === 'online' ? [page('online-page', [HIDDEN])] : [noServer(), ...(mode === 'preview' && command === 'build' ? [page('preview-page', [HIDDEN, SHUT])] : [])],
  };
});
