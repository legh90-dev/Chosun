/**
 * 청운마을을 켠 시험용 빌드(dist-town)를 실제 브라우저에서 조작해 본다.
 * 사용법: npm run test:town            전체
 *         node tests/e2e/town.mjs pc   한 묶음만(npm run build:town 뒤에)
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const PARTS = ['pc', 'npcs', 'touch', 'journey', 'off'];
const part = process.argv[2];
if (!part) {
  const queue = [...PARTS];
  const codes = {};
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) codes[name] = await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', done));
  };
  await Promise.all([worker(), worker(), worker()]);
  const bad = PARTS.filter((name) => codes[name] !== 0);
  console.log(bad.length ? `실패한 묶음: ${bad.join(', ')}` : '모두 통과');
  process.exit(bad.length ? 1 : 0);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
const port = 4240 + PARTS.indexOf(part);
const server = await preview({ build: { outDir: part === 'off' ? 'dist' : 'dist-town' }, preview: { port, host: '127.0.0.1', strictPort: true } });
const URL_ = `http://127.0.0.1:${port}/?debug`;
const browser = await chromium.launch();
const errors = [];

async function enter(page, classId = 'archer') {
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  await page.waitForSelector('#select .stage', { timeout: 20000 });
  if (!(await at('start').count()) && !(await at('name').count())) await at('new').click();
  if (await at('name').count()) {
    await at(`class-${classId}`).click();
    await at('name').fill('마을손님');
    await at('make').click();
  }
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 30000 });
  await page.waitForTimeout(400);
}
async function open(options, classId) {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL_);
  await enter(page, classId);
  return page;
}
const state = (page) => page.evaluate(() => {
  const { world } = window.__game.scene.getScene('Game');
  return { town: world.inTown, zone: world.zone.id, pos: { ...world.player.pos }, monsters: world.monsters.length, near: world.nearNpc?.id ?? null, hp: world.player.hp, max: world.player.maxHp, auto: world.autoHunt.enabled };
});
const stand = (page, id) => page.evaluate((npc) => {
  const { world } = window.__game.scene.getScene('Game');
  const { pos } = world.map.town.npcs.find((n) => n.id === npc);
  world.player.pos = { x: pos.x, y: pos.y + 1.2 };
}, id);
/** 게임 화면 안의 점이 브라우저 화면에서 어디인지 */
const onScreen = (page, x, y) => page.evaluate(([gx, gy]) => {
  const g = window.__game;
  const cam = g.scene.getScene('Game').cameras.main;
  const k = g.canvas.clientWidth / g.canvas.width;
  const box = g.canvas.getBoundingClientRect();
  return [box.left + (gx - cam.worldView.x) * cam.zoom * k, box.top + (gy - cam.worldView.y) * cam.zoom * k];
}, [x, y]);
const D = '#town-dialog';
const travelled = (page, town) => page.waitForFunction((t) => { const s = window.__game.scene.getScene('Game'); return s.world.inTown === t && !s.traveling; }, town, { timeout: 30000 });
const savedZone = (page) => page.evaluate(() => JSON.parse(localStorage.getItem(`chosun-rpg-char-${JSON.parse(localStorage.getItem('chosun-rpg-roster')).last}`)).zone);

try {
  if (part === 'pc') {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    const s = await state(page);
    check('처음 들어가면 청운마을에서 시작한다', s.town && s.monsters === 0, JSON.stringify(s));
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/town-01-gate.png` });
    const missing = await page.evaluate(() => { const { zoneView } = window.__game.scene.getScene('Game'); return zoneView.scenery.filter((o) => o.image && o.image.texture.key === '__MISSING').length + zoneView.tiles.length; });
    check('임시 그림이나 빠진 지면이 없다', missing === 0, String(missing));
    const from = (await state(page)).pos;
    await page.keyboard.down('w');
    await page.keyboard.down('d');
    await page.waitForTimeout(700);
    await page.keyboard.up('w');
    await page.keyboard.up('d');
    const to = (await state(page)).pos;
    check('마을 안을 직접 걸어 다닐 수 있다', Math.hypot(to.x - from.x, to.y - from.y) > 1);
    await page.keyboard.press('q');
    check('마을에서는 자동사냥이 켜지지 않는다', !(await state(page)).auto);
    for (const [name, x, y] of [['plaza', 24.5, 22.5], ['smithy', 35, 20.5], ['store', 14.5, 20], ['inn', 19, 27.5], ['station', 21, 39], ['dojang', 24.5, 12.5]]) {
      await page.evaluate(([px, py]) => { const g = window.__game.scene.getScene('Game'); g.world.player.pos = { x: px, y: py }; const v = g.playerView; v.update(null); g.cameras.main.centerOn(v.sprite.x, v.sprite.y - 46); }, [x, y]);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/town-02-${name}.png` });
    }
  }

  if (part === 'npcs') {
    const page = await open({ viewport: { width: 1280, height: 720 } }, 'swordsman');
    const ids = await page.evaluate(() => window.__game.scene.getScene('Game').world.map.town.npcs.map((n) => n.id));
    check('주민이 여덟 명이다', ids.length === 8, ids.join());
    for (const id of ids) {
      await stand(page, id);
      await page.waitForTimeout(250);
      await page.keyboard.press('Space');
      await page.waitForSelector(`${D}.open`, { timeout: 5000 });
      const text = await page.locator(D).innerText();
      const npc = await page.evaluate((n) => window.__game.scene.getScene('Game').world.map.town.npcs.find((v) => v.id === n), id);
      check(`${npc.role}: 말을 걸면 인사와 할 일이 나온다`, text.includes(npc.name) && text.includes(npc.greeting) && npc.planned.every((p) => text.includes(p)));
      if (['board', 'grocer', 'station'].includes(id)) await page.screenshot({ path: `${OUT}/town-03-${id}.png` });
      await page.locator(`${D} [data-id="talk-close"]`).click();
      check(`${npc.role}: 창이 닫힌다`, !(await page.locator(`${D}.open`).count()));
    }
    const choose = async (id, n) => {
      await stand(page, id);
      await page.waitForTimeout(250);
      await page.keyboard.press('Space');
      await page.locator(`${D} [data-id="talk-${n}"]`).click();
    };
    const menuTab = () => page.evaluate(() => { const m = window.__game.scene.getScene('UI').menu; return m.isOpen ? `${m.tab}/${m.shopTab}` : ''; });
    for (const [id, n, want] of [['pedlar', 0, 'shop/equipment'], ['smith', 0, 'character/'], ['smith', 1, 'shop/sell'], ['grocer', 0, 'shop/goods'], ['grocer', 1, 'shop/sell'], ['master', 0, 'skill/'], ['master', 1, 'shop/book'], ['station', 1, 'zone/']]) {
      await choose(id, n);
      const got = await menuTab();
      check(`${id} ${n}번 일은 ${want} 창을 연다`, got.startsWith(want), got);
      await page.locator('#menu [data-id="close"]').click();
    }
    await stand(page, 'keeper');
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');
    check('혼자 하는 게임에서는 창고지기의 단추가 막혀 있다', await page.locator(`${D} [data-id="talk-0"]`).isDisabled());
    await page.keyboard.press('Escape');
    check('ESC로 닫힌다', !(await page.locator(`${D}.open`).count()));
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.hp = 5; player.mp = 0; });
    await choose('inn', 0);
    const rested = await state(page);
    check('여관에서 쉬면 HP가 가득 찬다', rested.hp === rested.max, `${rested.hp}/${rested.max}`);
    await page.locator(`${D} [data-id="talk-1"]`).click();
    check('여관에서 소식을 듣는다', (await page.locator(`${D} [data-id="talk-text"]`).innerText()).includes('작은 동물의 숲'));
    await page.keyboard.press('Escape');
    await choose('board', 0);
    check('게시판에서 소식을 읽는다', (await page.locator(`${D} .news`).count()) === 3);
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.pos = { x: 24.5, y: 28 }; });
    await page.waitForTimeout(300);
    check('자리를 떠나면 창이 닫힌다', !(await page.locator(`${D}.open`).count()));
  }

  if (part === 'touch') {
    // 갤럭시 탭 S10 FE의 가로 화면 비율(2304x1440)
    const page = await open({ viewport: { width: 1152, height: 720 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.pos = { x: 24.5, y: 20.5 }; });
    await page.waitForTimeout(1500);
    const npc = await page.evaluate(() => window.__game.scene.getScene('Game').world.map.town.npcs.find((n) => n.id === 'board').pos);
    const [x, y] = await onScreen(page, (npc.x - npc.y) * 48, (npc.x + npc.y) * 24 - 45);
    await page.touchscreen.tap(x, y);
    const talked = await page.waitForSelector(`${D}.open`, { timeout: 12000 }).then(() => true, () => false);
    check('주민을 누르면 걸어가 말을 건다', talked, `${Math.round(x)}, ${Math.round(y)}`);
    const small = await page.evaluate((d) => [...document.querySelectorAll(`${d} button:not(.planned)`)].map((b) => b.getBoundingClientRect()).filter((r) => r.height < 36 || r.right > innerWidth || r.bottom > innerHeight || r.left < 0).length, D);
    check('단추가 화면 안에 있고 손가락으로 누를 만한 크기다', small === 0);
    await page.screenshot({ path: `${OUT}/town-04-tablet.png` });
    await page.locator(`${D} [data-id="talk-close"]`).tap();
    await page.waitForTimeout(200);
    const hidden = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return [ui.skillButton, ui.autoButton, ...ui.slotButtons].every((b) => !b.image.visible) && ui.attackButton.image.visible; });
    check('마을에서는 싸움 단추를 치우고 대화 단추만 남긴다', hidden);
    const spot = await page.evaluate(() => { const g = window.__game; const { image } = g.scene.getScene('UI').attackButton; const z = g.scene.getScene('UI').cameras.main.zoom * (g.canvas.clientWidth / g.canvas.width); return [image.x * z, image.y * z]; });
    await page.touchscreen.tap(...spot);
    check('대화 단추로도 말을 건다', await page.waitForSelector(`${D}.open`, { timeout: 4000 }).then(() => true, () => false));
    for (const [width, height] of [[667, 375], [915, 412], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      const box = await page.locator(D).boundingBox();
      check(`${width}x${height}: 이야기 창이 화면 안에 들어온다`, box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, JSON.stringify(box));
      if (width === 667) await page.screenshot({ path: `${OUT}/town-05-phone.png` });
    }
  }

  if (part === 'journey') {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    await stand(page, 'station');
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');
    await page.locator(`${D} [data-id="talk-0"]`).click();
    await travelled(page, false);
    let s = await state(page);
    check('역참에서 떠나온 사냥터로 간다', s.zone === 'forest' && s.monsters > 0, JSON.stringify(s));
    const textures = () => page.evaluate(() => Object.keys(window.__game.textures.list).filter((k) => k.startsWith('atlas-town') || k.startsWith('ground_cheongun')));
    check('떠나면 마을 그림을 메모리에서 내린다', (await textures()).length === 0, (await textures()).join());
    check('사냥터에서는 공격 단추로 돌아온다', await page.evaluate(() => window.__game.scene.getScene('UI').skillButton.image.visible));
    await page.screenshot({ path: `${OUT}/town-06-forest.png` });
    await page.keyboard.press('m');
    await page.locator('#menu [data-id="travel-town"]').click();
    await travelled(page, true);
    check('사냥터 창에서 마을로 돌아온다', (await state(page)).town);
    await page.keyboard.press('m');
    await page.locator('#menu [data-id="zone-field"]').click();
    await page.locator('#menu [data-id="travel"]').click();
    await travelled(page, false);
    check('마을에서 다른 사냥터로 바로 간다', (await state(page)).zone === 'field');
    await page.keyboard.press('m');
    await page.locator('#menu [data-id="travel-town"]').click();
    await travelled(page, true);
    await page.waitForTimeout(300);
    check('마을에 있어도 저장되는 곳은 사냥터다', (await savedZone(page)) === 'field');
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.player.pos = { ...world.map.portals[0].pos }; });
    await travelled(page, false);
    check('마을 문을 나서면 떠나온 사냥터로 간다', (await state(page)).zone === 'field');
    await page.reload();
    await enter(page);
    s = await state(page);
    check('다시 들어오면 마을에서 시작하고 사냥터 기록은 남아 있다', s.town && s.zone === 'field', JSON.stringify(s));
    await page.evaluate(() => window.__game.scene.getScene('Game').travel('forest'));
    await travelled(page, false);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.player.pos = { ...world.map.portals.find((p) => p.to === 'cheongun').pos }; });
    await travelled(page, true);
    check('첫 사냥터의 입구로 나가면 마을이다', (await state(page)).town);
    // 여러 번 오가도 그림이 쌓이지 않아야 한다.
    const count = () => page.evaluate(() => { const g = window.__game; return [Object.keys(g.textures.list).length, g.scene.getScene('Game').children.length]; });
    await page.waitForTimeout(1200);
    const before = await count();
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => window.__game.scene.getScene('Game').travel('forest'));
      await travelled(page, false);
      await page.evaluate(() => window.__game.scene.getScene('Game').travel('cheongun'));
      await travelled(page, true);
    }
    await page.waitForTimeout(1200);
    const after = await count();
    check('네 번 오가도 그림과 물체가 쌓이지 않는다', after[0] <= before[0] + 2 && after[1] <= before[1] + 12, `${before} -> ${after}`);
  }

  if (part === 'off') {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    const s = await state(page);
    check('마을을 켜지 않은 빌드는 예전처럼 사냥터에서 시작한다', !s.town && s.monsters > 0);
    await page.keyboard.press('m');
    check('마을을 켜지 않은 빌드에는 마을 단추가 없다', !(await page.locator('#menu [data-id="travel-town"]').count()));
  }
  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('끝까지 실행한다', false, String(e).slice(0, 400));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
