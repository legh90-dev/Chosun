/**
 * 게임 이미지를 그려 art/에 저장한다. 그린 뒤 node tools/art/pack.mjs로 묶어야 게임에 반영된다. playwright와 Chromium이 필요하다.
 *   node tools/art/build.mjs                  전체
 *   node tools/art/build.mjs archer ground    일부만
 *   node tools/art/build.mjs --preview archer out.png "0,1,2" "0,12"   방향과 칸을 골라 미리보기
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHEETS = {
  archer: [['body', 'characters/archer_body'], ['gear', 'characters/archer_bow']],
  dhole: [['body', 'monsters/dhole']], wraith: [['body', 'monsters/wraith']], dokkaebi: [['body', 'monsters/dokkaebi']],
};
const GROUPS = ['ground', 'props', 'effects', 'ui'];

const args = process.argv.slice(2);
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/tools/art/index.html`;
const browser = await chromium.launch();
const newPage = async () => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(String(e.stack ?? e)));
  await page.goto(base);
  await page.waitForFunction('window.ready');
  return page;
};
const save = (path, dataUrl) => {
  mkdirSync(dirname(path), { recursive: true });
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  writeFileSync(path, buf);
  console.log(`${path}  ${(buf.length / 1024) | 0}KB`);
};
async function make(name) {
  const page = await newPage();
  if (SHEETS[name]) {
    for (const [layer, path] of SHEETS[name]) save(`art/${path}.webp`, await page.evaluate(([n, l]) => window.art.sheet(n, l), [name, layer]));
  } else {
    const images = await page.evaluate((n) => window.art.images(n), name);
    for (const [key, data] of Object.entries(images)) save(`art/${name === 'effects' || name === 'ui' ? name : 'environment'}/${key}.webp`, data);
  }
  await page.close();
}
try {
  if (args[0] === '--preview' && GROUPS.includes(args[1])) {
    // 배경은 모두 한 화면에 늘어놓아 본다
    const page = await newPage();
    await page.setViewportSize({ width: 1540, height: 1000 });
    await page.evaluate(async (n) => {
      const images = await window.art.images(n);
      document.body.style.cssText = 'margin:0;background:#4f6a3a';
      const list = window.groundPreview && n === 'ground' ? [window.groundPreview.toDataURL()] : Object.values(images);
      await Promise.all(list.map((src) => { const i = new Image(); i.src = src; i.style.zoom = n === 'ground' ? 1 : n === 'props' ? 0.6 : 0.9; document.body.append(i); return i.decode(); }));
    }, args[1]);
    await page.screenshot({ path: args[2], fullPage: true });
  } else if (args[0] === '--preview') {
    const [, name, out, dirs, slots] = args;
    const list = (s) => s.split(',').map(Number);
    const page = await newPage();
    save(out, await page.evaluate((a) => window.art.sheet(...a), [name, 'both', list(dirs), list(slots), list(slots).length, 'image/png']));
  } else {
    const names = args.length ? args : [...Object.keys(SHEETS), ...GROUPS];
    for (const n of names) if (!SHEETS[n] && !GROUPS.includes(n)) throw new Error(`알 수 없는 항목: ${n}`);
    // 서로 독립적이므로 네 개씩 동시에 그린다.
    const queue = [...names];
    await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await make(queue.shift()); }));
  }
} finally {
  await browser.close();
  await server.close();
}
