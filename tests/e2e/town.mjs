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

const PARTS = ['pc', 'npcs', 'touch', 'journey', 'off', 'market', 'map', 'phone', 'tall', 'wide', 'turn', 'fields'];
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
  if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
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
    for (const [id, n, want] of [['pedlar', 0, 'pedlar/'], ['pedlar', 1, 'shop/equipment'], ['smith', 0, 'forge/'], ['smith', 1, 'character/'], ['smith', 2, 'shop/sell'], ['board', 0, 'board/'], ['grocer', 0, 'shop/goods'], ['grocer', 1, 'shop/sell'], ['master', 0, 'skill/'], ['master', 1, 'shop/book'], ['station', 1, 'zone/']]) {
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
    await choose('board', 1);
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

  // --- 지도, 주민 표시, 화면 크기 ---
  const TOUCH = { hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
  const uiSpot = (page, path) => page.evaluate((p) => {
    const g = window.__game, ui = g.scene.getScene('UI');
    const o = p.split('.').reduce((v, k) => v[k], ui);
    const k = ui.cameras.main.zoom * (g.canvas.clientWidth / g.canvas.width), box = g.canvas.getBoundingClientRect();
    return [box.left + o.x * k, box.top + o.y * k];
  }, path);
  /** HUD의 단추와 표시가 화면 안에 있고 서로 겹치지 않는지, 단추가 충분히 큰지(CSS px) */
  const hud = (page) => page.evaluate(() => {
    const g = window.__game, ui = g.scene.getScene('UI');
    const k = ui.cameras.main.zoom * (g.canvas.clientWidth / g.canvas.width);
    const { inTown } = g.scene.getScene('Game').world;
    const round = (name, o) => ({ name, x: o.x * k, y: o.y * k, r: (o.displayWidth / 2) * k });
    const buttons = [
      round('공격', ui.attackButton.image), ...(inTown ? [] : [round('무공', ui.skillButton.image), round('자동', ui.autoButton.image), ...ui.slotButtons.map((b, i) => round(`칸${i}`, b.image))]),
      ...ui.topButtons.map((b, i) => round(`위${i}`, b.image)), ...ui.menuButtons.map((b, i) => round(`메뉴${i}`, b.image)), ...ui.potionButtons.map((b, i) => round(`물약${i}`, b.button.image)), round('물약설정', ui.potionSetup.image), round('조이스틱', ui.joystick.base),
    ];
    const box = (name, o) => { const b = o.getBounds(); return { name, x: b.x * k, y: b.y * k, w: b.width * k, h: b.height * k }; };
    const map = ui.miniMap.parts[0].getBounds();
    const boxes = [box('이름', ui.zoneName), box('배율', ui.expRate), box('골드', ui.gold), box('능력', ui.status), { name: '상태', x: 14 * k, y: 12 * k, w: 400 * k, h: 116 * k }];
    // 미니맵은 마름모이므로 안쪽 절반의 네모로 본다
    boxes.push({ name: '미니맵', x: (map.x + map.width / 4) * k, y: (map.y + map.height / 4) * k, w: (map.width / 2) * k, h: (map.height / 2) * k });
    const bad = [];
    for (const b of buttons) if (b.x - b.r < -1 || b.x + b.r > innerWidth + 1 || b.y - b.r < -1 || b.y + b.r > innerHeight + 1) bad.push(`${b.name} 밖`);
    for (const b of boxes) if (b.x < -1 || b.y < -1 || b.x + b.w > innerWidth + 1 || b.y + b.h > innerHeight + 1) bad.push(`${b.name} 밖`);
    buttons.forEach((a, i) => buttons.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 6) bad.push(`${a.name}-${b.name}`); }));
    for (const b of buttons) for (const q of boxes) { const dx = b.x - Math.max(q.x, Math.min(b.x, q.x + q.w)), dy = b.y - Math.max(q.y, Math.min(b.y, q.y + q.h)); if (Math.hypot(dx, dy) < b.r - 4 && !(b.name === '공격' && inTown)) bad.push(`${b.name}-${q.name}`); }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2) bad.push(`${a.name}-${b.name}`); }));
    const text = [ui.zoneName, ui.gold, ui.status, ...ui.topButtons.map((b) => b.label)].map((t) => (parseFloat(t.style.fontSize) * t.scale * k));
    return { bad: bad.join(' '), smallest: Math.round(Math.min(...buttons.map((b) => b.r * 2))), attack: Math.round(buttons[0].r * 2), text: Math.round(Math.min(...text) * 10) / 10, fill: [g.canvas.clientWidth, g.canvas.clientHeight] };
  });
  const openMap = async (page) => {
    await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.parts.0')));
    await page.waitForSelector('#town-map.open', { timeout: 3000 });
    await page.waitForTimeout(250);
  };
  /** 넓은 지도가 화면에 들어오고, 여덟 주민이 게임에서와 같은 자리에 이름과 함께 있는지 */
  const mapCheck = (page) => page.evaluate(() => {
    const inside = (r) => r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    const rect = (s) => document.querySelector(`#town-map ${s}`).getBoundingClientRect();
    const view = rect('.view');
    const { npcs } = window.__game.scene.getScene('Game').world.map.town;
    const wrong = [];
    const pins = npcs.map((n) => {
      const el = document.querySelector(`#town-map [data-id="pin-${n.id}"]`);
      const r = el.getBoundingClientRect(), c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      const want = { x: view.x + (((n.pos.x - n.pos.y) * 48 + 1700) / 3400) * view.width, y: view.y + (((n.pos.x + n.pos.y) * 24 - 120) / 2080) * view.height };
      const tag = el.querySelector('span').getBoundingClientRect();
      if (Math.hypot(c.x - want.x, c.y - want.y) > 2 || !inside(tag) || !el.textContent.includes(n.role) || !el.querySelector('img').src.startsWith('data:')) wrong.push(n.id);
      const row = document.querySelector(`#town-map [data-id="map-${n.id}"]`);
      if (!inside(row.getBoundingClientRect()) || !row.textContent.includes(n.role) || !row.textContent.includes(n.name)) wrong.push(`${n.id} 목록`);
      return { id: n.id, icon: el.querySelector('img').getBoundingClientRect(), tag };
    });
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    pins.forEach((a, i) => pins.forEach((b, j) => { if (i !== j && (hit(a.icon, b.icon) || hit(a.tag, b.tag) || hit(a.tag, b.icon))) wrong.push(`${a.id}×${b.id}`); }));
    const close = rect('.close');
    if (!inside(rect('.sheet')) || !inside(close) || close.width < 44 || close.height < 44) wrong.push('창');
    return { wrong: wrong.join(' '), map: [Math.round(view.width), Math.round(view.height)], me: document.querySelector('#town-map [data-id="map-me"] img').style.transform };
  });
  const place = (page, x, y) => page.evaluate(([px, py]) => {
    const g = window.__game.scene.getScene('Game');
    g.world.player.pos = { x: px, y: py };
    g.playerView.update(null);
    g.cameras.main.centerOn(g.playerView.sprite.x, g.playerView.sprite.y - 46);
  }, [x, y]);
  const byScreen = async (page, name, [width, height]) => {
    await page.waitForTimeout(3200); // 마을 이름이 사라진 뒤에 찍는다
    await place(page, 24.5, 21);
    await page.waitForTimeout(500);
    const h = await hud(page);
    check(`${name}: 마을의 HUD가 화면 안에 있고 겹치지 않는다`, !h.bad && Math.abs(h.fill[0] - width) < 2 && Math.abs(h.fill[1] - height) < 2, JSON.stringify(h));
    if (name.startsWith('휴대폰')) check(`${name}: 단추는 44px, 글자는 10px보다 크다`, h.smallest >= 44 && h.attack >= 88 && h.text >= 10, `${h.smallest} ${h.attack} ${h.text}`);
    await page.screenshot({ path: `${OUT}/ui-${width}x${height}-town.png` });
    const labels = await page.evaluate(() => {
      const g = window.__game, s = g.scene.getScene('Game');
      const k = s.cameras.main.zoom * (g.canvas.clientWidth / g.canvas.width);
      return s.townView.folk.map((f) => ({ px: (parseFloat(f.role.style.fontSize) * f.role.scale) * k, icon: f.icon.displayWidth * k, over: f.role.y < f.at.y - 80 && f.icon.y < f.role.y && f.role.depth > f.image.depth && f.icon.visible, text: f.role.text }));
    });
    check(`${name}: 여덟 주민의 머리 위에 하는 일과 표시가 읽을 만한 크기로 있다`, labels.length === 8 && labels.every((l) => l.over && l.text && l.px >= 12.9 && l.icon >= 24), JSON.stringify(labels[0]));
  };
  const goField = async (page) => {
    await page.evaluate(() => window.__game.scene.getScene('Game').travel('forest'));
    await travelled(page, false);
    await page.waitForTimeout(400);
  };

  if (part === 'map') {
    const page = await open({ viewport: { width: 1152, height: 720 }, ...TOUCH });
    await place(page, 24.5, 21);
    await page.waitForTimeout(300);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.approach(world.map.town.npcs[0]); });
    const frozen = () => page.evaluate(() => { const g = window.__game.scene.getScene('Game'); const { player } = g.world; return JSON.stringify([player.pos, player.hp, player.gold, g.world.inTown, player.inventory.items.length]); });
    await openMap(page);
    const before = await frozen();
    const m = await mapCheck(page);
    check('미니맵을 누르면 넓은 지도에 여덟 주민의 자리와 이름이 보인다', !m.wrong, JSON.stringify(m));
    const images = await page.evaluate(async () => { const i = new Image(); i.src = 'assets/town-map.webp'; await i.decode(); return i.naturalWidth; });
    check('지도 바탕 그림을 불러온다', images === 1360, String(images));
    await page.keyboard.down('d');
    await page.waitForTimeout(700);
    await page.keyboard.up('d');
    check('지도를 보는 동안 캐릭터가 움직이거나 상태가 바뀌지 않는다', (await frozen()) === before);
    await page.keyboard.press('c');
    check('지도를 보는 동안 다른 창이 열리지 않는다', !(await page.locator('#menu.open').count()));
    await page.locator('#town-map [data-id="map-keeper"]').tap();
    check('목록에서 고르면 지도에서 그 주민이 강조된다', (await page.locator('#town-map .pin.on').getAttribute('data-id')) === 'pin-keeper');
    await page.screenshot({ path: `${OUT}/ui-map-chosen.png` });
    await page.locator('#town-map [data-id="map-close"]').tap();
    check('닫기 단추로 닫힌다', !(await page.locator('#town-map.open').count()));
    await page.waitForSelector(`${D}.open`, { timeout: 6000 });
    check('닫으면 하던 일(주민에게 걸어가기)을 이어서 한다', true);
    await page.locator(`${D} [data-id="talk-close"]`).tap();
    await openMap(page);
    const stood = (await state(page)).pos;
    await page.touchscreen.tap(576, 712);
    await page.waitForTimeout(500);
    const now = (await state(page)).pos;
    check('지도 바깥을 누르면 닫히고 그 손짓으로 캐릭터가 움직이지 않는다', !(await page.locator('#town-map.open').count()) && now.x === stood.x && now.y === stood.y && !(await page.evaluate(() => window.__game.scene.getScene('Game').paused)));
    // 바라보는 쪽
    const arrow = () => page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return { angle: ui.miniMap.arrow.rotation, shown: ui.miniMap.arrow.visible }; });
    const face = async (key) => { await page.keyboard.down(key); await page.waitForTimeout(250); const a = await arrow(); await page.keyboard.up(key); return a; };
    const [right, down] = [await face('d'), await face('s')];
    check('미니맵의 화살표가 바라보는 쪽을 가리킨다', right.shown && Math.abs(right.angle) < 0.1 && Math.abs(down.angle - Math.PI / 2) < 0.1, `${right.angle.toFixed(2)} ${down.angle.toFixed(2)}`);
    const pins = await page.evaluate(() => { const { miniMap } = window.__game.scene.getScene('UI'); const seen = miniMap.pins.map((p) => ({ x: p.icon.x, y: p.icon.y, w: p.icon.displayWidth })); let gap = 99; seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => (gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y) - a.w)))); return { n: seen.length, gap }; });
    check('미니맵의 여덟 표시가 서로 가리지 않는다', pins.n === 8 && pins.gap > -4, JSON.stringify(pins));
    await goField(page);
    await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.parts.0')));
    await page.waitForTimeout(200);
    const plain = await page.evaluate(() => { const { miniMap } = window.__game.scene.getScene('UI'); return !miniMap.arrow.visible && !miniMap.zoom.visible && miniMap.pins.length === 0 && miniMap.scale === 1; });
    check('사냥터의 미니맵은 전과 같다', plain && !(await page.locator('#town-map.open').count()));
  }

  if (part === 'phone' || part === 'tall' || part === 'wide') {
    const SIZES = {
      phone: [['휴대폰 가로 800x360', [800, 360]], ['휴대폰 가로 844x390', [844, 390]], ['휴대폰 가로 915x412', [915, 412]]],
      tall: [['휴대폰 세로 360x800', [360, 800]], ['휴대폰 세로 390x844', [390, 844]], ['휴대폰 세로 412x915', [412, 915]], ['태블릿 세로 800x1280', [800, 1280]]],
      wide: [['태블릿 1280x800', [1280, 800]], ['PC 1366x768', [1366, 768]], ['PC 1920x1080', [1920, 1080]]],
    }[part];
    await Promise.all(SIZES.map(async ([name, size]) => {
      const [width, height] = size;
      const pc = name.startsWith('PC');
      const context = await browser.newContext({ viewport: { width, height }, ...(pc ? {} : TOUCH) });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(URL_);
      if (part === 'tall') {
        await page.waitForSelector('#rotate');
        const asked = await page.locator('#rotate').isVisible();
        await page.locator('#rotate-stay').tap();
        check(`${name}: 가로로 돌리라고 권하되 세로로도 이어 갈 수 있다`, asked && !(await page.locator('#rotate').isVisible()));
      }
      await enter(page);
      await byScreen(page, name, size);
      if (pc) {
        await page.mouse.click(...(await uiSpot(page, 'miniMap.parts.0')));
        await page.waitForSelector('#town-map.open');
        await page.keyboard.press('Escape');
        check(`${name}: 마우스로 지도를 열고 ESC로 닫는다`, !(await page.locator('#town-map.open').count()));
        await page.keyboard.press('n');
        await page.waitForSelector('#town-map.open');
        await page.waitForTimeout(200);
      } else await openMap(page);
      const m = await mapCheck(page);
      check(`${name}: 넓은 지도 전체가 화면에 들어오고 이름이 겹치지 않는다`, !m.wrong, JSON.stringify(m));
      await page.screenshot({ path: `${OUT}/ui-${width}x${height}-map.png` });
      await page.locator('#town-map [data-id="map-close"]').click();
      // 여덟 주민을 하나씩 멀찍이서 누른다. 이름표와 표시를 눌러도 되고, 다른 주민이 걸리지 않아야 한다.
      const wrong = [];
      for (const [i, id] of ['board', 'pedlar', 'smith', 'grocer', 'keeper', 'master', 'station', 'inn'].entries()) {
        const p = await page.evaluate((n) => { const f = window.__game.scene.getScene('Game').townView.folk.find((v) => v.npc.id === n); return { x: f.npc.pos.x, y: f.npc.pos.y, at: [[f.at.x, f.at.y - 45], [f.icon.x, f.icon.y], [f.at.x - 55, f.at.y - 60]] }; }, id);
        await place(page, p.x, p.y + 0.9);
        await page.waitForTimeout(130);
        const spot = await onScreen(page, ...p.at[i % 3]);
        if (pc) await page.mouse.click(...spot);
        else await page.touchscreen.tap(...spot);
        const got = await page.waitForSelector(`${D}.open`, { timeout: 3500 }).then(() => page.evaluate(() => window.__game.scene.getScene('UI').talk.npc?.id), () => 'none');
        if (got !== id) wrong.push(`${id}→${got}`);
        else await page.locator(`${D} [data-id="talk-close"]`).click();
        await page.waitForTimeout(60);
      }
      check(`${name}: 여덟 주민을 누르면 누른 주민과 이야기한다`, wrong.length === 0, wrong.join());
      await goField(page);
      const h = await hud(page);
      check(`${name}: 사냥터의 HUD가 화면 안에 있고 겹치지 않는다`, !h.bad, JSON.stringify(h));
      await page.waitForTimeout(2600);
      await page.screenshot({ path: `${OUT}/ui-${width}x${height}-field.png` });
      const press = async (path) => { const s = await uiSpot(page, path); if (pc) await page.mouse.click(...s); else await page.touchscreen.tap(...s); await page.waitForTimeout(150); };
      await press('autoButton.image');
      const auto = (await state(page)).auto;
      await press('autoButton.image');
      await press('skillButton.image');
      const cooled = await page.evaluate(() => window.__game.scene.getScene('Game').world.player.skillCooldown > 0);
      await press('topButtons.0.image');
      const menu = await page.locator('#menu [data-id="zone-forest"]').isVisible();
      check(`${name}: 자동사냥, 무공, 메뉴 단추가 보이는 자리에서 눌린다`, auto && cooled && menu, `${auto} ${cooled} ${menu}`);
      await page.waitForTimeout(300); // 밀려 들어오는 움직임이 끝난 뒤
      const over = await page.evaluate(() => { const r = document.querySelector('#menu').getBoundingClientRect(); return [...document.querySelectorAll('#menu button')].filter((b) => !b.closest('.list')).map((b) => b.getBoundingClientRect()).filter((b) => b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.left < -1).length + (r.right > innerWidth + 1 ? 1 : 0); });
      check(`${name}: 메뉴가 화면 밖으로 나가지 않는다`, over === 0, String(over));
      await context.close();
    }));
  }

  if (part === 'turn') {
    const page = await open({ viewport: { width: 412, height: 915 }, ...TOUCH });
    const turnTo = async (width, height) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      return { ...(await hud(page)), zoom: await page.evaluate(() => { const g = window.__game; const k = g.canvas.clientWidth / g.canvas.width; return [g.scene.getScene('Game').cameras.main.zoom * k, g.scene.getScene('UI').cameras.main.zoom * k].map((v) => +v.toFixed(3)); }) };
    };
    for (const [w, h] of [[412, 915], [915, 412], [412, 915], [800, 1280], [1280, 800], [360, 800], [800, 360]]) {
      const r = await turnTo(w, h);
      check(`${w}x${h}로 돌리면 바로 다시 맞춘다`, !r.bad && Math.abs(r.fill[0] - w) < 2 && Math.abs(r.fill[1] - h) < 2, JSON.stringify(r));
    }
    await openMap(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(500);
    const m = await mapCheck(page);
    check('지도를 연 채 돌려도 지도가 화면에 맞는다', !m.wrong, JSON.stringify(m));
    await page.locator('#town-map [data-id="map-close"]').tap();
    // 전체화면: 크기를 흉내 내지 않은 진짜 창에서 단추로 켜고 끈다
    const windowed = await chromium.launch({ args: ['--window-size=900,640', '--screen-info={1366x768}'] });
    const wide = await (await windowed.newContext({ viewport: null })).newPage();
    wide.on('pageerror', (e) => errors.push(String(e)));
    await wide.goto(URL_);
    await enter(wide);
    const sizes = [];
    for (const on of [false, true, false]) {
      if (sizes.length) await wide.mouse.click(...(await uiSpot(wide, 'menuButtons.2.image')));
      await wide.waitForTimeout(700);
      const h = await hud(wide);
      sizes.push({ ok: !h.bad && (await wide.evaluate(([w, ht]) => Math.abs(innerWidth - w) < 2 && Math.abs(innerHeight - ht) < 2, h.fill)) && (await wide.evaluate(() => document.fullscreenElement?.id === 'game')) === on, fill: h.fill.join('x'), bad: h.bad });
    }
    check('전체화면으로 바꾸고 되돌리면 HUD를 다시 놓는다', sizes.every((v) => v.ok), JSON.stringify(sizes));
    check('시험한 창의 크기가 전체화면에서 실제로 달라졌다', sizes[0].fill !== sizes[1].fill, `${sizes[0].fill} → ${sizes[1].fill}`);
    await windowed.close();
    // 배율이 달라도 규칙은 같다: 같은 시간에 걷는 거리(칸)와 사거리
    const walked = [];
    for (const [w, h] of [[800, 360], [360, 800], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await place(page, 24.5, 21);
      await page.waitForTimeout(500);
      walked.push(await page.evaluate(() => {
        const { world } = window.__game.scene.getScene('Game');
        const from = { ...world.player.pos };
        for (let i = 0; i < 30; i++) world.update(1 / 60, { move: { x: 1, y: 0 }, attack: false, skill: false, slot: null });
        return +Math.hypot(world.player.pos.x - from.x, world.player.pos.y - from.y).toFixed(4);
      }));
    }
    check('화면 크기가 달라도 같은 시간에 걷는 거리가 같다', walked[0] > 0.5 && walked.every((v) => Math.abs(v - walked[0]) < 1e-6), walked.join());
  }

  if (part === 'fields') {
    // 사냥터 열 곳을 휴대폰 가로와 태블릿 가로에서 실제로 돌며 싸운다
    await Promise.all([[844, 390], [1280, 800]].map(async ([width, height]) => {
      const page = await open({ viewport: { width, height }, ...TOUCH });
      await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.level = 950; player.refreshStats(); player.hp = player.maxHp; });
      const zones = await page.evaluate(() => { window.__game.scene.getScene('UI').menu.open('zone'); const ids = [...document.querySelectorAll('#menu [data-id^="zone-"]')].map((e) => e.dataset.id.slice(5)).filter((id) => id !== 'advice'); window.__game.scene.getScene('UI').menu.close(); return ids; });
      check(`${width}x${height}: 사냥터가 열 곳이다`, zones.length === 10, zones.join());
      for (const zone of zones) {
        await page.evaluate((z) => window.__game.scene.getScene('Game').travel(z), zone);
        await page.waitForFunction((z) => { const g = window.__game.scene.getScene('Game'); return g.world.zone.id === z && !g.world.inTown && !g.traveling; }, zone, { timeout: 20000 });
        const r = await page.evaluate(async () => {
          const g = window.__game.scene.getScene('Game'), { world } = g, { player } = world;
          player.hp = player.maxHp;
          const target = world.monsters.filter((m) => m.alive && m.def.rank === 'normal').sort((a, b) => Math.hypot(a.pos.x - player.pos.x, a.pos.y - player.pos.y) - Math.hypot(b.pos.x - player.pos.x, b.pos.y - player.pos.y))[0];
          player.pos = { x: target.pos.x + 1.5, y: target.pos.y };
          const total = () => world.monsters.reduce((n, m) => n + (m.alive ? m.hp : 0), 0);
          const [hp, exp] = [total(), player.exp];
          if (!world.autoHunt.enabled) world.toggleAutoHunt();
          for (let i = 0; i < 25 && total() >= hp && player.exp === exp; i++) await new Promise((d) => setTimeout(d, 200));
          const fought = total() < hp || player.exp !== exp;
          if (world.autoHunt.enabled) world.toggleAutoHunt();
          return { fought, tiles: g.zoneView.tiles.length, alive: player.alive };
        });
        const h = await hud(page);
        check(`${width}x${height} ${zone}: 싸움이 되고 지면이 있으며 HUD가 겹치지 않는다`, r.fought && r.tiles === 0 && !h.bad, `${JSON.stringify(r)} ${h.bad}`);
        if (width === 844) await page.screenshot({ path: `${OUT}/ui-zone-${zone}.png` });
      }
      await page.context().close();
    }));
  }

  if (part === 'market') {
    // 갤럭시 탭 S10 FE의 가로 화면 비율
    const page = await open({ viewport: { width: 1152, height: 720 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const at = (id) => page.locator(`#menu [data-id="${id}"]`);
    const text = (id) => at(id).first().innerText();
    const show = async (id) => {
      if (await page.locator('#menu.open').count()) await at('close').click();
      await stand(page, id);
      await page.waitForTimeout(250);
      await page.keyboard.press('Space');
      await page.locator(`${D} [data-id="talk-0"]`).tap();
      await page.waitForSelector('#menu.open');
    };
    /** 화면 밖으로 나가거나 손가락으로 누르기 어려운 단추 */
    const tight = () => page.evaluate(() => [...document.querySelectorAll('#menu button, #menu input, #menu textarea')].filter((b) => b.offsetParent && !b.closest('.list')).map((b) => [b.dataset.id, b.getBoundingClientRect()]).filter(([, r]) => r.height < 34 || r.width < 34 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1).map(([id, r]) => `${id}:${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)}`).join(' '));
    const wide = () => page.evaluate(() => [...document.querySelectorAll('#menu .list, #menu .info, #menu .tabs, #menu .filters')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className).join());
    const fits = async (name) => {
      for (const [w, ht] of [[1152, 720], [1280, 800], [915, 412], [667, 375]]) {
        await page.setViewportSize({ width: w, height: ht });
        await page.waitForTimeout(250);
        const [t, x] = [await tight(), await wide()];
        check(`${name} ${w}x${ht}: 단추가 화면 안에 있고 누를 만하며 옆으로 넘치지 않는다`, !t && !x, `${t} ${x}`);
        await page.screenshot({ path: `${OUT}/town-10-${name}-${w}.png` });
      }
      await page.setViewportSize({ width: 1152, height: 720 });
      await page.waitForTimeout(200);
    };
    await page.evaluate(() => {
      const { player } = window.__game.scene.getScene('Game').world;
      player.gold = 5_000_000;
      player.inventory.put({ itemId: 'bow3', count: 1, enhancementLevel: 0 });
      player.inventory.put({ itemId: 'armor3', count: 1, enhancementLevel: 7 });
      player.inventory.put({ itemId: 'shoes1', count: 1, enhancementLevel: 0 });
      player.inventory.add('starIron', 200);
      player.inventory.add('hide', 30);
    });

    await show('smith');
    await at('forge-bow3').tap();
    check('대장간: 성공률과 비용, 오를 능력치가 보인다', (await text('forge-step')).includes('100%') && (await text('forge-gold')).includes('가진 것') && (await text('forge-attack')).includes('→'));
    const level = () => page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.items.find((i) => i.itemId === 'bow3').enhancementLevel);
    for (let i = 1; i <= 3; i++) {
      await at('forge-go').tap();
      if (i === 1) check('강화하는 동안 다시 누를 수 없다', await at('forge-go').isDisabled());
      await page.waitForSelector('#menu .forged.won', { timeout: 5000 });
      check(`+${i} 강화에 성공한다`, (await level()) === i && (await text('forge-name')).startsWith(`+${i} `));
      await page.waitForTimeout(500);
    }
    await page.evaluate(() => { window.__game.scene.getScene('UI').menu.townViews.forge.host.town.rand = () => 0.99; });
    await at('forge-go').tap();
    await page.waitForSelector('#menu .forged.lost', { timeout: 5000 });
    check('실패하면 단계가 그대로라고 알린다', (await level()) === 3 && (await text('forge-result')).includes('그대로'));
    await fits('forge');
    await at('forge-shoes1').tap();
    check('오를 능력치가 없는 장비에는 강화 단추가 없다', !(await at('forge-go').count()));

    await show('pedlar');
    await page.waitForSelector('#menu [data-id="pedlar-list"] .entry');
    check('보따리상: 남은 시간이 줄어든다', /시간 \d\d분 \d\d초/.test(await text('pedlar-left')));
    const [t1] = [await text('pedlar-left'), await page.waitForTimeout(1600)];
    check('남은 시간이 초마다 바뀐다', (await text('pedlar-left')) !== t1);
    const gold = () => page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold);
    const before = await gold();
    await at('pedlar-1').tap();
    await at('pedlar-buy').tap();
    await page.locator('#menu [data-id="ok"]').first().tap();
    await page.waitForFunction((g) => window.__game.scene.getScene('Game').world.player.gold < g, before);
    check('사면 남은 수가 준다', (await text('pedlar-stock')).includes('39 / 40') && (await text('pedlar-mine')).includes('1 / 10'));
    await fits('pedlar');
    await page.reload();
    await enter(page);
    await show('pedlar');
    await page.waitForSelector('#menu [data-id="pedlar-stock"]');
    check('다시 들어와도 재고와 산 수가 그대로다', (await text('pedlar-stock')).includes('39 / 40') && (await text('pedlar-mine')).includes('1 / 10'));

    await show('board');
    await page.waitForSelector('#menu .post-line');
    check('게시판: 중요 공지가 맨 위에 있고 내용이 보인다', (await page.locator('#menu .post-line').first().innerText()).includes('중요') && (await text('post-text')).length > 5);
    check('회원에게는 공지 쓰기가 없고, 혼자 하는 게임에서는 랭킹이 막혀 있다', !(await at('board-write').count()) && (await at('board-rank').isDisabled()));
    await fits('notice');
    await at('board-free').tap();
    await at('board-write').tap();
    await at('post-title').tap();
    await page.keyboard.type('같이 사냥해요');
    await at('post-body').tap();
    await page.keyboard.type('wasd 1 2 3 을 눌러도 글자로만 적힌다');
    await page.waitForTimeout(1200);
    check('쓰는 동안 글자가 끊기거나 창이 닫히지 않는다', (await at('post-body').inputValue()) === 'wasd 1 2 3 을 눌러도 글자로만 적힌다' && (await page.evaluate(() => document.activeElement.dataset.id)) === 'post-body');
    await fits('write');
    await at('post-send').tap();
    await page.waitForSelector('#menu [data-id="post-head"]');
    check('쓴 글이 바로 열린다', (await text('post-head')).includes('같이 사냥해요') && (await text('post-by')).includes('마을손님'));
    await at('post-edit').tap();
    await at('post-title').fill('같이 사냥해요 (고침)');
    await at('post-send').tap();
    await page.waitForFunction(() => document.querySelector('#menu [data-id="post-head"]')?.textContent.includes('(고침)'));
    check('고친 글에는 고친 때가 보인다', (await text('post-by')).includes('고침'));
    await at('board-search').tap();
    await page.keyboard.type('없는말');
    await page.waitForSelector('#menu [data-id="board-note"]');
    check('찾는 글이 없으면 알려 주고, 검색 칸의 자리를 잃지 않는다', (await text('board-note')).includes('찾는 글이 없습니다') && (await page.evaluate(() => document.activeElement.dataset.id)) === 'board-search');
    await at('board-search').fill('사냥');
    await page.waitForSelector('#menu .post-line');
    await page.locator('#menu .post-line').first().tap();
    await at('post-delete').tap();
    await at('ok').tap();
    await page.waitForFunction(() => !document.querySelector('#menu .post-line'));
    check('지우면 목록에서 사라진다', true);
    await at('board-trade').tap();
    await at('board-write').tap();
    await at('sell-armor3').tap();
    check('아이템을 고르면 제목을 채워 준다', (await at('post-title').inputValue()).startsWith('+7 '));
    await at('post-send').tap();
    check('값을 적지 않으면 올리지 않는다', (await at('post-send').count()) === 1);
    await at('post-price').fill('120,000');
    await fits('offer');
    await at('post-send').tap();
    await page.waitForSelector('#menu [data-id="post-item"]');
    check('판매 글에 단계와 희망 가격이 보인다', (await text('post-item')).includes('+7 ') && (await text('post-item')).includes('120,000냥') && (await text('post-item')).includes('판매 중'));
    await fits('trade');
    await at('post-sold').tap();
    await at('ok').tap();
    await page.waitForFunction(() => document.querySelector('#menu [data-id="post-item"]')?.textContent.includes('판매 완료'));
    check('판매 완료로 바꾸면 고칠 수 없다', !(await at('post-sold').count()) && !(await at('post-edit').count()));
    await at('close').tap();
    await page.keyboard.press('i');
    check('가방의 칸에 강화 단계가 보인다', (await page.locator('#menu .cell .plus').allInnerTexts()).includes('+7'));
    await page.screenshot({ path: `${OUT}/town-11-bag.png` });
  }

  if (part === 'off') {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    const s = await state(page);
    check('마을을 켜지 않은 빌드는 예전처럼 사냥터에서 시작한다', !s.town && s.monsters > 0);
    check('마을을 켜지 않은 빌드에는 강화, 보따리상, 게시판이 없다', await page.evaluate(() => { const { menu } = window.__game.scene.getScene('UI'); return menu.townViews === null && window.__game.scene.getScene('Game').town === null; }));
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
