/**
 * 검객 시제품을 그린다. 게임이 읽는 그림은 바꾸지 않는다. playwright와 Chromium이 필요하다.
 *   node tools/art/prototype.mjs              art/prototypes/swordsman에 대기, 달리기, 공격 시트
 *   node tools/art/prototype.mjs --game 폴더   게임 규격의 온몸, 칼, 다리, 윗몸 시트를 그 폴더에. 복사본에서 게임 화면을 볼 때 쓴다
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const range = (from, count) => Array.from({ length: count }, (_, i) => from + i);
const game = process.argv[2] === '--game';
const out = game ? process.argv[3] : 'art/prototypes/swordsman';
/** [파일, 층, 칸, 한 줄의 칸 수] */
const JOBS = game
  ? [['swordsman_body', 'body', range(0, 32), 16], ['swordsman_sword', 'gear', range(0, 32), 16], ['swordsman_legs', 'legs', range(4, 8), 16], ['swordsman_upper', 'upper', range(12, 12), 16]]
  : [['idle', 'both', range(0, 4), 4], ['run', 'both', range(4, 8), 8], ['attack', 'both', range(12, 6), 6]];

const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch();
const pages = await Promise.all(range(0, 4).map(async () => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error(String(e.stack ?? e)); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/tools/art/index.html`);
  await page.waitForFunction('window.ready');
  return page;
}));
mkdirSync(out, { recursive: true });
try {
  for (const [file, layer, slots, cols] of JOBS) {
    // 방향마다 나눠 동시에 그리고, 칸을 순서대로 이어 붙인다
    const parts = [], queue = range(0, 8);
    await Promise.all(pages.map(async (page) => { for (let d; (d = queue.shift()) !== undefined;) parts[d] = await page.evaluate((a) => window.art.sheet(...a), ['swordsmanNew', layer, [d], slots, slots.length, 'image/png']); }));
    const data = await pages[0].evaluate(async ({ parts, n, cols }) => {
      const c = Object.assign(document.createElement('canvas'), { width: cols * 160, height: Math.ceil((8 * n) / cols) * 160 }), g = c.getContext('2d');
      for (const [d, src] of parts.entries()) {
        const i = new Image(); i.src = src; await i.decode();
        for (let s = 0; s < n; s++) { const at = d * n + s; g.drawImage(i, s * 160, 0, 160, 160, (at % cols) * 160, Math.floor(at / cols) * 160, 160, 160); }
      }
      return c.toDataURL('image/webp', 0.92);
    }, { parts, n: slots.length, cols });
    const buf = Buffer.from(data.split(',')[1], 'base64');
    writeFileSync(`${out}/${file}.webp`, buf);
    console.log(`${out}/${file}.webp  ${(buf.length / 1024) | 0}KB`);
  }
} finally {
  await browser.close();
  await server.close();
}
