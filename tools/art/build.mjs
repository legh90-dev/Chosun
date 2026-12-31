/**
 * 게임 이미지를 그려 art/에 저장한다. 그린 뒤 node tools/art/pack.mjs로 묶어야 게임에 반영된다. playwright와 Chromium이 필요하다.
 *   node tools/art/build.mjs                  전체
 *   node tools/art/build.mjs archer ground    일부만. 지면은 ground:temple처럼 하나만 고를 수 있다
 *   node tools/art/build.mjs --preview archer out.png "0,1,2" "0,12"   방향과 칸을 골라 미리보기
 *   node tools/art/build.mjs --preview ground:temple out.png            사냥터 지면 미리보기
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const MONSTERS = [...readFileSync('src/data/monsters.ts', 'utf8').matchAll(/^  (\w+): \{/gm)].map((m) => m[1]);
const MONSTER_DIRS = [0, 1, 2, 6, 7];
const SHEETS = {
  // legs는 달리는 다리만, upper는 공격하는 윗몸만 담는다. 움직이며 공격할 때 겹쳐 그린다
  archer: [['body', 'characters/archer_body'], ['gear', 'characters/archer_bow'], ['legs', 'characters/archer_legs'], ['upper', 'characters/archer_upper']],
  swordsman: [['body', 'characters/swordsman_body'], ['gear', 'characters/swordsman_sword'], ['legs', 'characters/swordsman_legs'], ['upper', 'characters/swordsman_upper']],
  // 활과 검은 몸 위에 겹치는 층만 그린다
  ...Object.fromEntries(['rareBow', 'heroBow', 'legendBow', 'flameBow', 'tigerBow', 'taejoBow', 'rareSword', 'heroSword', 'legendSword', 'flameSword', 'tigerSword', 'chiljido'].map((n) => [n, [['gear', `characters/${n}`]]])),
  // 몬스터는 다섯 방향만 그리고, 서쪽 셋은 게임에서 좌우를 뒤집어 쓴다
  ...Object.fromEntries(MONSTERS.map((n) => [n, [['body', `monsters/${n}`]]])),
};
const RUN = [4, 5, 6, 7, 8, 9, 10, 11], ATTACK = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const ZONES = ['forest', 'field', 'valley', 'blackwood', 'stronghold', 'coast', 'graves', 'wraithvale', 'ghostwood', 'hellgate', 'cheongun', 'jongno', 'sungnyemun', 'hangang', 'yukjo', 'hunryeon'];
/** 지면은 ground 전체 또는 ground:temple처럼 사냥터 하나 */
const GROUNDS = ZONES.map((z) => `ground:${z}`);
const GROUPS = [...GROUNDS, 'props', 'effects', 'ui', 'town', 'townsfolk', 'hanyang', 'hanyangfolk', 'dosung', 'gwana'];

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
    for (const [layer, path] of SHEETS[name]) save(`art/${path}.webp`, await page.evaluate((a) => window.art.sheet(...a), [name, layer, path.startsWith('monsters/') ? MONSTER_DIRS : undefined, { legs: RUN, upper: ATTACK }[layer]]));
  } else {
    const [group, zone] = name.split(':'), dir = zone ? `ground/${zone}` : group === 'props' ? 'environment' : group;
    const images = await page.evaluate((a) => window.art.images(...a), [group, zone]);
    for (const [key, data] of Object.entries(images)) save(`art/${dir}/${key}.webp`, data);
  }
  await page.close();
}
try {
  if (args[0] === '--preview' && GROUPS.includes(args[1])) {
    // 배경은 모두 한 화면에 늘어놓아 본다
    const page = await newPage();
    await page.setViewportSize({ width: 1540, height: 1000 });
    await page.evaluate(async (n) => {
      const images = await window.art.images(...n.split(':'));
      document.body.style.cssText = 'margin:0;background:#4f6a3a';
      const list = window.groundPreview ? [window.groundPreview.toDataURL()] : Object.values(images);
      await Promise.all(list.map((src) => { const i = new Image(); i.src = src; i.style.zoom = window.groundPreview ? 1 : n === 'props' || n === 'town' || n === 'hanyang' ? 0.6 : 0.9; document.body.append(i); return i.decode(); }));
    }, args[1]);
    await page.screenshot({ path: args[2], fullPage: true });
  } else if (args[0] === '--preview') {
    const [, name, out, dirs, slots] = args;
    const list = (s) => s.split(',').map(Number);
    const page = await newPage();
    // 이름을 쉼표로 이으면 한 번에 여럿을 out 뒤에 이름을 붙여 저장한다
    for (const n of name.split(',')) save(name === n ? out : out.replace('.png', `-${n}.png`), await page.evaluate((a) => window.art.sheet(...a), [n, 'both', list(dirs), list(slots), list(slots).length, 'image/png']));
  } else {
    const names = args.length ? args.flatMap((a) => (a === 'ground' ? GROUNDS : a)) : [...Object.keys(SHEETS), ...GROUPS];
    for (const n of names) if (!SHEETS[n] && !GROUPS.includes(n)) throw new Error(`알 수 없는 항목: ${n}`);
    // 서로 독립적이므로 네 개씩 동시에 그린다.
    const queue = [...names];
    await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await make(queue.shift()); }));
  }
} finally {
  await browser.close();
  await server.close();
}
