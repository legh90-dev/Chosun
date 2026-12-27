/**
 * 공식 디자인 시제품을 그린다. 게임이 읽는 그림은 바꾸지 않는다. playwright와 Chromium이 필요하다.
 *   node tools/art/prototype.mjs swordsman            art/prototypes/swordsman에 동작마다 한 장(칼 포함)
 *   node tools/art/prototype.mjs archer               art/prototypes/archer에 동작마다 한 장(활 포함)
 *   node tools/art/prototype.mjs swords               art/prototypes/swordsman/grades에 등급 무기 다섯 종(몸에 든 모습, 대기와 공격)
 *   node tools/art/prototype.mjs icons                art/prototypes/icons에 초상과 아이콘
 *   node tools/art/prototype.mjs --game 폴더 [이름...]  게임 규격의 시트를 그 폴더에. 복사본에서 게임 화면을 볼 때 쓴다
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const range = (from, count) => Array.from({ length: count }, (_, i) => from + i);
const args = process.argv.slice(2), game = args[0] === '--game';
const MOTIONS = [['idle', 0, 4], ['run', 4, 8], ['attack', 12, 6], ['skill', 18, 6], ['hit', 24, 2], ['death', 26, 6]];
const GRADES = { rareSword: 'rareHwando', heroSword: 'heroHwando', legendSword: 'legendHwando', flameSword: 'flameHwando', tigerSword: 'tigerHwando' };
const body = (name, actor, gear) => [[`${name}_body`, actor, 'body', range(0, 32), 16], [`${name}_${gear}`, actor, 'gear', range(0, 32), 16], [`${name}_legs`, actor, 'legs', range(4, 8), 16], [`${name}_upper`, actor, 'upper', range(12, 12), 16]];
const motions = (dir, actor) => MOTIONS.map(([n, from, count]) => [`${dir}/${n}`, actor, 'both', range(from, count), count]);
/** [파일, 배우, 층, 칸, 한 줄의 칸 수] */
const GAME = { swordsman: body('swordsman', 'swordsmanNew', 'sword'), archer: body('archer', 'archerNew', 'bow'), swords: Object.entries(GRADES).map(([file, actor]) => [file, actor, 'gear', range(0, 32), 16]) };
const SHOW = { swordsman: motions('swordsman', 'swordsmanNew'), archer: motions('archer', 'archerNew'), swords: Object.entries(GRADES).map(([file, actor]) => [`swordsman/grades/${file}`, actor, 'both', [...range(0, 1), ...range(12, 6)], 7]) };
const out = game ? args[1] : 'art/prototypes', set = game ? GAME : SHOW, names = args.slice(game ? 2 : 0);
const icons = !names.length || names.includes('icons'), sheets = names.filter((n) => n !== 'icons');
if (sheets.some((n) => !set[n])) throw new Error(`알 수 없는 이름: ${names}. ${Object.keys(set)} 가운데 고른다`);
const JOBS = (names.length ? sheets : Object.keys(set)).flatMap((n) => set[n]);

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
const save = (path, url) => {
  const buf = Buffer.from(url.split(',')[1], 'base64');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
  console.log(`${path}  ${(buf.length / 1024) | 0}KB`);
};
try {
  if (icons) for (const [name, url] of Object.entries(await pages[0].evaluate(() => window.art.images('heroIcons')))) save(`${out}/${game ? '../ui' : 'icons'}/${name}.webp`, url);
  for (const [file, actor, layer, slots, cols] of JOBS) {
    // 방향마다 나눠 동시에 그리고, 칸을 순서대로 이어 붙인다
    const parts = [], queue = range(0, 8);
    await Promise.all(pages.map(async (page) => { for (let d; (d = queue.shift()) !== undefined;) parts[d] = await page.evaluate((a) => window.art.sheet(...a), [actor, layer, [d], slots, slots.length, 'image/png']); }));
    const data = await pages[0].evaluate(async ({ parts, n, cols }) => {
      const c = Object.assign(document.createElement('canvas'), { width: cols * 160, height: Math.ceil((8 * n) / cols) * 160 }), g = c.getContext('2d');
      for (const [d, src] of parts.entries()) {
        const i = new Image(); i.src = src; await i.decode();
        for (let s = 0; s < n; s++) { const at = d * n + s; g.drawImage(i, s * 160, 0, 160, 160, (at % cols) * 160, Math.floor(at / cols) * 160, 160, 160); }
      }
      return c.toDataURL('image/webp', 0.92);
    }, { parts, n: slots.length, cols });
    save(`${out}/${file}.webp`, data);
  }
} finally {
  await browser.close();
  await server.close();
}
