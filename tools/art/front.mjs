/**
 * 첫 화면(로그인, 가입, 캐릭터 선택)과 공유 미리보기의 그림을 그린다. 전투에 쓰는 그림과는 따로 둔다.
 * 두 직업의 전신은 공식 원화에서 만든 것(select.py)을 그대로 옮긴다.
 *   node tools/art/front.mjs                      전체를 제자리에 저장
 *   node tools/art/front.mjs --preview 폴더 이름   하나만 PNG로 그려 본다
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const PLACE = { og: ['public/og.png', 'image/png'] };
const args = process.argv.slice(2), look = args[0] === '--preview';
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(String(e.stack ?? e)));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/tools/art/front/index.html`);
  await page.waitForFunction('window.ready');
  const names = look ? args.slice(2) : args.length ? args : await page.evaluate(() => window.front.names);
  // 전신은 이름을 고르지 않았을 때 함께 옮긴다
  if (!look && !args.length) for (const job of ['swordsman', 'archer']) copyFileSync(`art/characters/select/${job}.webp`, `src/assets/front/${job}.webp`);
  for (const name of names) {
    const [path, type] = look ? [join(args[1], `${name}.png`), 'image/png'] : PLACE[name] ?? [`src/assets/front/${name}.webp`, 'image/webp'];
    const url = await page.evaluate(([n, t]) => window.front.make(n, t), [name, type]);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
    // 메신저는 큰 그림을 받지 않으므로 색을 256가지로 줄인다(파이썬의 Pillow가 필요하다)
    if (name === 'og' && !look) execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\np = sys.argv[1]\nImage.open(p).convert("RGB").quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True)', path]);
    console.log(path);
  }
} finally {
  await browser.close();
  await server.close();
}
