import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * vite build               기기에 저장하는 혼자 하는 게임(dist)
 * vite build --mode online 로그인해서 하는 지인용 게임(dist-online). 서버 주소는 .env.online에 있다
 * vite build --mode town   마을을 켠 시험용 게임(dist-town). 운영에는 올리지 않는다
 */
export default defineConfig(({ mode }) => {
  // 주소가 빠지면 혼자 하는 게임이 온라인 주소에 올라가 버리므로 빌드를 멈춘다.
  if (mode === 'online' && !(loadEnv(mode, '.').VITE_ONLINE_URL && loadEnv(mode, '.').VITE_ONLINE_KEY)) throw new Error('.env.online에 VITE_ONLINE_URL과 VITE_ONLINE_KEY가 필요합니다');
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
  build: { chunkSizeWarningLimit: 1600, outDir: mode === 'online' ? 'dist-online' : mode === 'town' ? 'dist-town' : 'dist' },
  plugins: mode === 'online' ? [{
    name: 'online-page',
    // 검색에 나오지 않게 한다. 접근을 막는 것은 로그인이다.
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' as const }],
  }] : [],
  };
});
