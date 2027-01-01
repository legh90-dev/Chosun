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

const PARTS = ['pc', 'npcs', 'touch', 'journey', 'off', 'market', 'map', 'phone', 'tall', 'wide', 'turn', 'fields', 'hud', 'goto', 'pins', 'world', 'sizes', 'hanyang', 'cityview', 'districts', 'routes', 'cityfolk', 'cityfit'];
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
/** 확인할 빌드. TOWN_DIST=dist-preview를 주면 Vercel 프리뷰의 시험판을 같은 항목으로 확인한다 */
const DIST = process.env.TOWN_DIST ?? 'dist-town';
const shut = DIST === 'dist-preview';
const port = 4240 + PARTS.indexOf(part);
const server = await preview({ build: { outDir: part === 'off' ? 'dist' : DIST }, preview: { port, host: '127.0.0.1', strictPort: true } });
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
/**
 * 누른 것이 화면에 뜨기를 기다리는 가장 긴 시간(ms). 무엇이 열리는지를 볼 뿐 빠르기를 재지 않으므로 넉넉히 둔다.
 * 여러 시험을 겹쳐 돌리면 한 장면이 0.3초를 넘어, 누른 것은 모두 먹었는데도 창이 3.5초 뒤에 떴다(docs/v0.17.0-dev15-stability.md).
 */
const SHOWN = 20000;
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
    // 화면이 느리면 게임의 시간도 느리게 간다. 정해진 시간이 아니라 걸은 거리로 기다린다.
    await page.waitForFunction((p) => { const { pos } = window.__game.scene.getScene('Game').world.player; return Math.hypot(pos.x - p.x, pos.y - p.y) > 1.2; }, from, { timeout: 8000 }).catch(() => undefined);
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
      await page.waitForSelector(`${D}.open`, { timeout: SHOWN });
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
    for (const [id, n, want] of [['pedlar', 0, 'pedlar/'], ['pedlar', 1, 'shop/equipment'], ['smith', 0, 'forge/'], ['smith', 1, 'character/'], ['smith', 2, 'shop/sell'], ['board', 0, 'board/'], ['grocer', 0, 'shop/goods'], ['grocer', 1, 'shop/sell'], ['master', 0, 'skill/'], ['master', 1, 'shop/book'], ['station', 2, 'zone/']]) {
      await choose(id, n);
      const got = await menuTab();
      check(`${id} ${n}번 일은 ${want} 창을 연다`, got.startsWith(want), got);
      await page.locator('#menu [data-id="close"]').click();
    }
    await stand(page, 'keeper');
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');
    // 시험판에서는 단추가 열리고 안내가 보인다. 그 안내는 preview.mjs가 확인한다.
    check('혼자 하는 게임에서는 창고지기의 단추가 막혀 있다', shut !== await page.locator(`${D} [data-id="talk-0"]`).isDisabled());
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
    check('게시판에서 소식을 읽는다', (await page.locator(`${D} .news`).count()) === 6);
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
    check('대화 단추로도 말을 건다', await page.waitForSelector(`${D}.open`, { timeout: SHOWN }).then(() => true, () => false));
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
    await page.locator(`${D} button`, { hasText: '돌아가기' }).click();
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
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold = 300; });
    await page.locator('#menu [data-id="zone-field"]').click();
    await page.locator('#menu [data-id="travel"]').click();
    await page.locator('#menu [data-id="ok"]').click();
    await travelled(page, false);
    check('마을에서 다른 사냥터로 삯을 내고 간다', (await state(page)).zone === 'field' && (await page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold)) === 0);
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
    const round = (name, o) => ({ name, x: o.x * k, y: o.y * k, r: (o.displayWidth / 2) * k });
    const { inTown } = g.scene.getScene('Game').world;
    const touch = (name, b) => ({ name, x: b.at?.x * k, y: b.at?.y * k, r: b.reach * k });
    const plain = !ui.more.image.visible, open = plain || ui.menuOpen;
    // 접어 둔 단추는 보지 않는다
    const shown = (name) => (name === '더보기' ? !plain : open || !/^(위|메뉴|물약설정)/.test(name));
    const compact = ui.compact;
    const buttons = [
      round('공격', ui.attackButton.image), ...(inTown ? [] : [round('무공', ui.skillButton.image), round('자동', ui.autoButton.image), ...ui.slotButtons.map((b, i) => round(`칸${i}`, b.image))]),
      ...ui.topButtons.map((b, i) => round(`위${i}`, b.image)), ...ui.menuButtons.map((b, i) => round(`메뉴${i}`, b.image)), ...ui.potionButtons.map((b, i) => round(`물약${i}`, b.button.image)), round('물약설정', ui.potionSetup.image), round('조이스틱', ui.joystick.base), round('더보기', ui.more.image),
    ].filter((b) => shown(b.name));
    const box = (name, o) => { const b = o.getBounds(); return { name, x: b.x * k, y: b.y * k, w: b.width * k, h: b.height * k }; };
    const map = ui.miniMap.parts[0].getBounds();
    const boxes = [box('이름', ui.zoneName), box('배율', ui.expRate), box('골드', ui.gold), ...(compact ? [box('경험치', ui.expShare)] : [box('능력', ui.status), box('상태', ui.plate)])];
    if (compact) boxes.push({ ...box('체력판', ui.shade), inner: true });
    // 미니맵은 마름모이므로 안쪽 절반의 네모로 본다
    boxes.push({ name: '미니맵', x: (map.x + map.width / 4) * k, y: (map.y + map.height / 4) * k, w: (map.width / 2) * k, h: (map.height / 2) * k });
    const bad = [];
    for (const b of buttons) if (b.x - b.r < -1 || b.x + b.r > innerWidth + 1 || b.y - b.r < -1 || b.y + b.r > innerHeight + 1) bad.push(`${b.name} 밖`);
    for (const b of boxes) if (b.x < -1 || b.y < -1 || b.x + b.w > innerWidth + 1 || b.y + b.h > innerHeight + 1) bad.push(`${b.name} 밖`);
    buttons.forEach((a, i) => buttons.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 6) bad.push(`${a.name}-${b.name}`); }));
    for (const b of buttons) for (const q of boxes) { const dx = b.x - Math.max(q.x, Math.min(b.x, q.x + q.w)), dy = b.y - Math.max(q.y, Math.min(b.y, q.y + q.h)); if (Math.hypot(dx, dy) < b.r - 4 && !(b.name === '공격' && inTown)) bad.push(`${b.name}-${q.name}`); }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => { if ([a, b].some((q) => q.inner) && /골드|경험치/.test(a.name + b.name)) return; if (a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2) bad.push(`${a.name}-${b.name}`); }));
    // 누르는 자리: 싸움 단추끼리 겹치지 않고 넉넉한지
    const pads = [touch('공격', ui.attackButton), ...(inTown ? [] : [touch('무공', ui.skillButton), touch('자동', ui.autoButton), ...ui.slotButtons.map((b, i) => touch(`칸${i}`, b))]), ...ui.potionButtons.map((b, i) => touch(`물약${i}`, { at: b.button.at, reach: b.reach }))];
    const clash = [];
    pads.forEach((a, i) => pads.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 1) clash.push(`${a.name}~${b.name}`); }));
    const menuPads = (open ? [...ui.topButtons, ...ui.menuButtons, ui.potionSetup] : [ui.more]).map((b) => b.reach * 2 * k);
    const text = [ui.zoneName, ui.gold, ...(compact ? [ui.expShare, ui.level] : [ui.status]), ...ui.topButtons.map((b) => b.label)].map((t) => (parseFloat(t.style.fontSize) * t.scale * k));
    return { bad: bad.join(' '), clash: clash.join(' '), pad: Math.round(Math.min(...menuPads, ...pads.map((b) => b.r * 2))), attack: Math.round(buttons[0].r * 2), smallest: Math.round(Math.min(...buttons.map((b) => b.r * 2))), text: Math.round(Math.min(...text) * 10) / 10, fill: [g.canvas.clientWidth, g.canvas.clientHeight] };
  });
  const openMap = async (page) => {
    await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.zoom')));
    await page.waitForSelector('#town-map.open', { timeout: SHOWN });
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
    // 새 자리에서 화면이 그려진 뒤에 돌아온다. 그 전에 누를 곳을 셈하면 옛 카메라 자리로 셈하게 된다
    const { loop } = window.__game, from = loop.frame;
    return new Promise((done) => { const timer = setInterval(() => { if (loop.frame > from + 2) { clearInterval(timer); done(); } }, 5); });
  }, [x, y]);
  const byScreen = async (page, name, [width, height]) => {
    await page.waitForTimeout(3200); // 마을 이름이 사라진 뒤에 찍는다
    await place(page, 24.5, 21);
    await page.waitForTimeout(500);
    const h = await hud(page);
    check(`${name}: 마을의 HUD가 화면 안에 있고 겹치지 않는다`, !h.bad && Math.abs(h.fill[0] - width) < 2 && Math.abs(h.fill[1] - height) < 2, JSON.stringify(h));
    if (name.startsWith('휴대폰')) check(`${name}: 누르는 자리는 46px, 글자는 9px보다 크다`, h.pad >= 46 && h.attack >= 70 && h.text >= 9 && !h.clash, `${h.pad} ${h.attack} ${h.text} ${h.clash}`);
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
    await page.locator('#town-map [data-id="map-close"]').tap();
    check('닫기 단추로 닫힌다', !(await page.locator('#town-map.open').count()));
    await page.waitForSelector(`${D}.open`, { timeout: SHOWN });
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
    // 곁에 선 주민의 표시는 일부러 커지므로 아무도 없는 자리에서 잰다
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.stay(); world.player.pos = { x: 24.5, y: 40.5 }; });
    await page.waitForFunction(() => window.__game.scene.getScene('Game').world.nearNpc === null);
    await page.waitForTimeout(300);
    const pins = await page.evaluate(() => { const { miniMap } = window.__game.scene.getScene('UI'); const seen = miniMap.pins.map((p) => ({ x: p.icon.x, y: p.icon.y, w: p.icon.displayWidth })); let gap = 99; seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => (gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y) - a.w)))); return { n: seen.length, gap }; });
    check('미니맵의 여덟 표시가 서로 가리지 않는다', pins.n === 8 && pins.gap > -4, JSON.stringify(pins));
    await goField(page);
    const plain = await page.evaluate(() => { const { miniMap } = window.__game.scene.getScene('UI'); return !miniMap.arrow.visible && miniMap.zoom.visible && miniMap.pins.length === 0 && miniMap.scale === 1; });
    check('사냥터의 미니맵에는 주민의 표시와 방향 화살표가 없다', plain);
    await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.zoom')));
    await page.waitForSelector('#world-map.open');
    check('사냥터의 미니맵을 누르면 마을 지도가 아니라 팔도 지도가 열린다', !(await page.locator('#town-map.open').count()));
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
        await page.mouse.click(...(await uiSpot(page, 'miniMap.zoom')));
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
        const got = await page.waitForSelector(`${D}.open`, { timeout: SHOWN }).then(() => page.evaluate(() => window.__game.scene.getScene('UI').talk.npc?.id), () => 'none');
        if (got !== id) wrong.push(`${id}→${got}`);
        else await page.locator(`${D} [data-id="talk-close"]`).click();
        await page.waitForTimeout(60);
      }
      check(`${name}: 여덟 주민을 누르면 누른 주민과 이야기한다`, wrong.length === 0, wrong.join());
      await goField(page);
      const h = await hud(page);
      check(`${name}: 사냥터의 HUD가 화면 안에 있고 겹치지 않는다`, !h.bad && (!name.startsWith('휴대폰') || !h.clash), JSON.stringify(h));
      const folded = await page.evaluate(() => window.__game.scene.getScene('UI').more.image.visible);
      check(`${name}: 메뉴 단추는 휴대폰에서만 접혀 있다`, folded === name.startsWith('휴대폰'));
      await page.waitForTimeout(2600);
      await page.screenshot({ path: `${OUT}/ui-${width}x${height}-field.png` });
      const press = async (path) => { const s = await uiSpot(page, path); if (pc) await page.mouse.click(...s); else await page.touchscreen.tap(...s); await page.waitForTimeout(150); };
      await press('autoButton.image');
      const auto = (await state(page)).auto;
      await press('autoButton.image');
      await press('skillButton.image');
      const cooled = await page.evaluate(() => window.__game.scene.getScene('Game').world.player.skillCooldown > 0);
      if (folded) {
        await press('more.image');
        const all = await hud(page);
        check(`${name}: 메뉴를 펴도 단추가 화면 안에 있고 겹치지 않는다`, !all.bad, JSON.stringify(all));
        const names = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); const r = [...ui.topButtons, ...ui.menuButtons, ui.potionSetup].map((b) => [b.label.text, b.label.getBounds()]); return r.flatMap(([n, a], i) => r.slice(i + 1).filter(([, b]) => a.x < b.right + 2 && b.x < a.right + 2 && a.y < b.bottom && b.y < a.bottom).map(([m]) => `${n}~${m}`)); });
        check(`${name}: 편 메뉴의 이름이 서로 닿지 않는다`, names.length === 0, names.join());
        await page.screenshot({ path: `${OUT}/ui-${width}x${height}-menu.png` });
      }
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

  if (part === 'hud') {
    const ITEMS = ['attack', 'skill', 'auto', 'hp', 'mp', 'stick', 'menu', 'info'];
    const pick = (page, id) => page.locator(`#hud-panel [data-id="${id}"]`).tap();
    const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('chosun-rpg-hud')));
    const shape = (page) => page.evaluate(() => {
      const ui = window.__game.scene.getScene('UI');
      const box = window.__game.canvas.getBoundingClientRect(), k = ui.cameras.main.zoom * (box.width / window.__game.canvas.width);
      return Object.fromEntries([['attack', ui.attackButton], ['skill', ui.skillButton], ['auto', ui.autoButton], ['hp', ui.potionButtons[0]], ['mp', ui.potionButtons[1]], ['stick', ui.joystick], ['menu', ui.topButtons[0]], ['info', { radius: ui.miniMap.halfWidth }]].map(([n, b]) => [n, Math.round(b.radius * 2 * k * 10) / 10]));
    });
    // 자동 화질이 바뀌면 소수점이 조금 달라질 수 있다
    const same = (a, b, skip = []) => ITEMS.every((i) => skip.includes(i) || Math.abs(a[i] - b[i]) < 0.6);
    const change = async (page, ...ids) => {
      await page.evaluate(() => window.__game.scene.getScene('UI').hudPanel.open());
      for (const id of ids) await pick(page, id);
      await page.locator('#hud-panel [data-id="hud-close"]').tap();
      await page.waitForTimeout(80);
    };
    // 설정 화면에서 실제로 눌러 들어간다
    const page = await open({ viewport: { width: 800, height: 360 }, ...TOUCH });
    await goField(page);
    const tapUi = async (path) => { await page.touchscreen.tap(...(await uiSpot(page, path))); await page.waitForTimeout(150); };
    await tapUi('more.image');
    await tapUi('menuButtons.1.image');
    const settingsSpot = (match) => page.evaluate((m) => {
      const ui = window.__game.scene.getScene('UI'), k = ui.cameras.main.zoom * (window.__game.canvas.clientWidth / window.__game.canvas.width);
      const all = (o) => (o.list ? o.list.flatMap(all) : [o]);
      const t = all(ui.settings.box).find((o) => o.text === m && o.parentContainer.visible);
      const w = t.getWorldTransformMatrix();
      return [w.tx * k, w.ty * k];
    }, match);
    await page.touchscreen.tap(...(await settingsSpot('화면')));
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/hud-settings.png` });
    await page.touchscreen.tap(...(await settingsSpot('HUD 크기와 투명도')));
    await page.waitForTimeout(200);
    check('설정의 화면 탭에서 HUD 조절 창이 열리고 게임은 멈춰 있다', (await page.locator('#hud-panel.open').count()) === 1 && (await page.evaluate(() => window.__game.scene.getScene('Game').paused)));
    const normal = await shape(page);
    await pick(page, 'hud-all-small');
    const small = await shape(page);
    await page.screenshot({ path: `${OUT}/hud-small.png` });
    await pick(page, 'hud-all-large');
    const large = await shape(page);
    check('작게, 보통, 크게를 고르면 모든 단추가 바로 작아지고 커진다', ITEMS.every((i) => small[i] < normal[i] * 0.9 && large[i] > normal[i] * 1.1), JSON.stringify({ small, normal, large }));
    for (const item of ITEMS) {
      await pick(page, 'hud-all-normal');
      await pick(page, `hud-${item}-large`);
      const now = await shape(page);
      check(`${item}: 하나만 골라 키울 수 있다`, now[item] > normal[item] * 1.1 && ITEMS.every((i) => i === item || Math.abs(now[i] - normal[i]) < 0.2), JSON.stringify(now));
    }
    await pick(page, 'hud-clear-50');
    const alpha = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return [ui.attackButton.image.alpha, ui.potionButtons[0].button.image.alpha, ui.miniMap.parts[0].alpha, ui.portrait.alpha]; });
    check('투명도가 바로 바뀐다', alpha.every((a) => Math.abs(a - 0.5) < 0.01), alpha.join());
    await pick(page, 'hud-fold-off');
    check('메뉴 단추를 펼쳐 둘 수 있다', await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return ui.topButtons.every((b) => b.image.visible) && !ui.more.image.visible; }));
    await page.locator('#hud-panel [data-id="hud-close"]').tap();
    const saved = await stored(page);
    const kept = await shape(page);
    check('닫으면 게임이 이어진다', !(await page.evaluate(() => window.__game.scene.getScene('Game').paused)) && !(await page.locator('#hud-panel.open').count()));
    // 새로고침해 다시 들어온다
    await page.reload();
    await page.waitForSelector('#select .stage');
    await page.locator('#select [data-id="start"]').tap();
    await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 30000 });
    await page.waitForTimeout(500);
    const again = await shape(page);
    check('다시 들어와도 HUD 설정이 그대로다', same(again, kept, ['info']) && saved.phone.sizes.info === 'large' && saved.phone.clear === 50 && (await page.evaluate(() => window.__game.scene.getScene('UI').attackButton.image.alpha)) === 0.5, JSON.stringify(again));
    // 같은 브라우저를 태블릿 크기로 바꾸면 태블릿의 설정을 쓴다
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(500);
    const tab = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return [ui.attackButton.size, ui.attackButton.image.alpha]; });
    await change(page, 'hud-all-small');
    const both = await stored(page);
    check('휴대폰과 태블릿의 설정을 따로 기억한다', tab[0] === 1 && tab[1] === 1 && both.tablet.sizes.attack === 'small' && both.phone.clear === 50 && both.tablet.clear === 0, JSON.stringify(tab));
    await page.setViewportSize({ width: 800, height: 360 });
    await page.waitForTimeout(500);
    await change(page, 'hud-reset');
    const back = await shape(page);
    const reset = await stored(page);
    check('기본값으로 되돌린다', same(back, normal, ['info']) && reset.phone.clear === 15 && reset.phone.fold && reset.tablet.sizes.attack === 'small', JSON.stringify(back));
    // 크기마다 화면을 덮는 넓이, 겹침, 작아진 단추를 가장자리에서 눌러도 되는지
    await goField(page).catch(() => undefined);
    for (const [w, h] of [[800, 360], [844, 390], [915, 412], [360, 800], [390, 844], [412, 915], [800, 1280], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(350);
      if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
      const area = {};
      for (const size of ['small', 'normal', 'large']) {
        await change(page, `hud-all-${size}`);
        const r = await hud(page);
        check(`${w}x${h} ${size}: 단추가 화면 안에 있고 겹치지 않는다`, !r.bad && (Math.min(w, h) >= 480 || !r.clash) && r.pad >= 46, JSON.stringify(r));
        const s = await shape(page);
        area[size] = Math.round(['attack', 'skill', 'auto', 'hp', 'mp', 'stick'].reduce((n, i) => n + (Math.PI * s[i] ** 2) / 4, 0) / (w * h) * 1000) / 10;
        if (w === 800 && h === 360) await page.screenshot({ path: `${OUT}/hud-size-${size}.png` });
      }
      check(`${w}x${h}: 작게 할수록 조작 단추가 덮는 넓이가 준다`, area.small < area.normal && area.normal < area.large, JSON.stringify(area));
    }
    await page.setViewportSize({ width: 800, height: 360 });
    await page.waitForTimeout(350);
    await change(page, 'hud-all-small');
    const missed = [];
    for (const [path, done] of [
      ['autoButton', () => window.__game.scene.getScene('Game').world.autoHunt.enabled],
      ['potionButtons.0.button', () => window.__game.scene.getScene('Game').world.potions.config.hp.on],
      ['potionButtons.1.button', () => window.__game.scene.getScene('Game').world.potions.config.mp.on],
      ['skillButton', () => window.__game.scene.getScene('Game').world.player.skillCooldown > 0],
      ['slotButtons.0', () => window.__game.scene.getScene('UI').menu.isOpen],
    ]) {
      // 그림의 바깥, 누르는 자리의 안쪽인 21px 떨어진 곳. 이웃 단추가 없는 위아래 쪽으로도 눌러 본다.
      for (const [dx, dy] of [[0, 0], [15, -15], [-15, 15]]) {
        const [x, y] = await uiSpot(page, `${path}.image`);
        const was = await page.evaluate(done);
        await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.player.skillCooldown = 0; world.player.mp = world.player.stats.maxMp; window.__game.scene.getScene('UI').menu.close(); });
        await page.touchscreen.tap(x + dx, y + dy);
        await page.waitForTimeout(160);
        const now = await page.evaluate(done);
        const toggles = /auto|potion/.test(path);
        if (toggles ? now === was : !now) missed.push(`${path} ${dx},${dy}`);
      }
      await page.evaluate(() => window.__game.scene.getScene('UI').menu.close());
    }
    check('작게 해도 그림 가장자리 바깥까지 정확히 눌린다', missed.length === 0, missed.join(' '));
    // 이동 빠르기는 조이스틱의 크기와 상관없다
    const speeds = [];
    for (const size of ['small', 'large']) {
      await change(page, `hud-all-${size}`);
      speeds.push(await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); const z = ui.cameras.main.zoom; const p = { x: 0, y: 0, downX: ui.joystick.base.x * z, downY: ui.joystick.base.y * z, isDown: true }; ui.joystick.pointer = p; p.x = (ui.joystick.base.x + 300) * z; p.y = ui.joystick.base.y * z; ui.joystick.update(); const { x, y } = ui.controls.touch.stick; ui.joystick.release(); return Math.hypot(x, y); }));
    }
    check('조이스틱의 크기가 달라도 걷는 빠르기는 같다', speeds.every((v) => Math.abs(v - 1) < 1e-9), speeds.join());
    const pc = await open({ viewport: { width: 1366, height: 768 } });
    const pcSame = await pc.evaluate(() => { const ui = window.__game.scene.getScene('UI'); const all = (o) => (o.list ? o.list.flatMap(all) : [o]); return !all(ui.settings.box).some((o) => /HUD/.test(o.text ?? '')) && !ui.more.image.visible && ui.attackButton.size === 1 && ui.attackButton.image.alpha === 1 && ui.plate.visible; });
    check('PC에는 HUD 조절이 없고 HUD가 전과 같다', pcSame);
  }

  const toGo = (page, x, y) => page.evaluate(([px, py]) => { const { world } = window.__game.scene.getScene('Game'); world.stay(); world.player.pos = { x: px, y: py }; window.__game.scene.getScene('UI').talk.close(); }, [x, y]);
  const heading = (page) => page.evaluate(() => window.__game.scene.getScene('Game').world.heading?.id ?? null);
  const talkingTo = (page) => page.evaluate(() => { const { talk } = window.__game.scene.getScene('UI'); return talk.isOpen ? talk.npc.id : null; });
  const arrive = (page, id) => page.waitForFunction((n) => { const { talk } = window.__game.scene.getScene('UI'); return talk.isOpen && talk.npc.id === n; }, id, { timeout: 25000 }).then(() => true, () => false);

  if (part === 'pins') {
    // 미니맵은 넓은 지도를 여는 데에만 쓴다. 주민은 넓은 지도에서 고른다
    const ids = ['board', 'pedlar', 'smith', 'grocer', 'keeper', 'master', 'station', 'inn'];
    const TOWN_MAP = '#town-map.open';
    await Promise.all([['휴대폰 가로', [800, 360]], ['휴대폰 세로', [360, 800]], ['태블릿', [1280, 800]], ['PC', [1366, 768]]].map(async ([name, [width, height]]) => {
      const pc = name === 'PC';
      const page = await open({ viewport: { width, height }, ...(pc ? {} : TOUCH) });
      const press = (x, y) => (pc ? page.mouse.click(x, y) : page.touchscreen.tap(x, y));
      const wrong = [];
      const missed = [];
      for (const [i, id] of ids.entries()) {
        await toGo(page, 24.5, i % 2 ? 36.5 : 22);
        await page.waitForTimeout(150);
        const at = await page.evaluate((n) => window.__game.scene.getScene('Game').world.map.town.npcs.findIndex((v) => v.id === n), id);
        await press(...(await uiSpot(page, `miniMap.pins.${at}.icon`)));
        if (!(await page.waitForSelector(TOWN_MAP, { timeout: SHOWN }).then(() => true, () => false))) missed.push(`${id} 안 열림`);
        await page.waitForTimeout(400);
        if ((await heading(page)) !== null || !(await page.locator(TOWN_MAP).count()) || (await page.locator('#town-map .pin.on').count())) missed.push(`${id} 바로 움직임`);
        // 아이콘과 이름을 번갈아 고른다
        const spot = page.locator(`#town-map [data-id="${i % 2 ? 'map' : 'pin'}-${id}"]`);
        await (pc ? spot.click() : spot.tap());
        const shut = await page.waitForSelector(TOWN_MAP, { state: 'detached', timeout: SHOWN }).then(() => true, () => false);
        await page.waitForTimeout(100);
        const to = (await heading(page)) ?? (await talkingTo(page));
        const chip = await page.evaluate(() => { const { goal, miniMap } = window.__game.scene.getScene('UI'); return goal.text.visible && miniMap.goal.visible ? goal.text.text : ''; });
        if (to !== id) wrong.push(`${id}→${to}`);
        else if ((await heading(page)) && !chip.includes('가는 중')) wrong.push(`${id} 표시 없음`);
        if (!shut) wrong.push(`${id} 지도 안 닫힘`);
        if (i === 2) await page.screenshot({ path: `${OUT}/goto-${width}.png` });
        if (!(await arrive(page, id))) wrong.push(`${id} 도착 못함`);
        else if (!(await page.waitForFunction(() => { const { goal, miniMap } = window.__game.scene.getScene('UI'); return window.__game.scene.getScene('Game').world.heading === null && !goal.text.visible && !miniMap.goal.visible; }, null, { timeout: 1500 }).then(() => true, () => false))) wrong.push(`${id} 선택 남음`);
      }
      check(`${name}: 미니맵의 여덟 표시를 눌러도 걷지 않고 넓은 지도가 열린다`, missed.length === 0, missed.join());
      check(`${name}: 넓은 지도에서 고른 여덟 주민에게 걸어가 이야기 창이 열리고 선택이 풀린다`, wrong.length === 0, wrong.join());
      await page.evaluate(() => window.__game.scene.getScene('UI').talk.close());
      await press(...(await uiSpot(page, 'miniMap.zoom')));
      check(`${name}: 돋보기를 눌러도 넓은 지도가 열린다`, await page.waitForSelector(TOWN_MAP, { timeout: SHOWN }).then(() => true, () => false));
      // 주민이 없는 빈 땅과 자리 이름을 누른다
      const box = await page.locator('#map-view, [data-id="map-view"]').first().boundingBox();
      for (const [x, y] of [[0.03, 0.05], [0.5, 0.97], [0.97, 0.5]]) await press(box.x + box.width * x, box.y + box.height * y);
      await page.waitForTimeout(350);
      const idle = [await heading(page), await page.locator(TOWN_MAP).count(), await page.evaluate(() => [...document.querySelectorAll('#town-map .on')].map((e) => e.outerHTML.slice(0, 90)))];
      check(`${name}: 지도의 빈 곳을 누르면 아무 데도 가지 않고 지도도 그대로다`, idle[0] === null && idle[1] === 1 && idle[2].length === 0, JSON.stringify(idle));
      await page.context().close();
    }));
  }

  if (part === 'world') {
    const at = (page, id) => page.locator(`#world-map [data-id="${id}"]`);
    const shown = (page) => page.evaluate(() => ({ open: !!document.querySelector('#world-map.open'), name: document.querySelector('#world-map [data-id="world-name"]')?.textContent, go: [...document.querySelectorAll('#world-map [data-id^="go-"]')].map((b) => `${b.dataset.id}${b.disabled ? '×' : ''}`), on: document.querySelector('#world-map .name.on')?.dataset.id }));
    const page = await open({ viewport: { width: 1280, height: 800 }, ...TOUCH });
    const { attack } = await page.evaluate(() => ({ attack: window.__game.scene.getScene('Game').world.zone.id }));
    // 떠날 단추가 잠기지 않게 골드를 준다. 역참 관리인에게서 연다
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold = 10000; });
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); const npc = g.world.map.town.npcs.find((n) => n.id === 'station'); g.world.player.pos = { x: npc.pos.x, y: npc.pos.y + 1.2 }; g.talkTo(npc); });
    await page.locator('#town-dialog button', { hasText: '팔도 지도에서 고르기' }).tap();
    await page.waitForSelector('#world-map.open');
    let now = await shown(page);
    check('역참 관리인에게서 팔도 지도를 열면 지금 있는 고장이 골라져 있다', now.name === '경기도' && now.go.join() === 'go-forest', JSON.stringify(now));
    check('마을 지도와 이야기 창은 함께 열리지 않고 게임은 멈춘다', !(await page.locator('#town-map.open').count()) && (await talkingTo(page)) === null && (await page.evaluate(() => window.__game.scene.getScene('Game').paused)));
    check('그림을 모두 받았다', await page.evaluate(async () => { const urls = [...['peninsula', 'northeast', 'hanyang'], ...['hanyang', 'gyeonggi', 'gangwon', 'chungcheong', 'jeolla', 'gyeongsang', 'hwanghae', 'pyeongan', 'hamgyeong', 'jeju', 'north', 'japan'].map((n) => `scene_${n}`)]; return (await Promise.all(urls.map(async (u) => { const i = new Image(); i.src = `assets/world-${u}.webp`; return i.decode().then(() => i.naturalWidth > 0, () => false); }))).every(Boolean); }));
    const seen = {};
    for (const id of ['hanyang', 'gyeonggi', 'gangwon', 'chungcheong', 'jeolla', 'gyeongsang', 'hwanghae', 'pyeongan', 'hamgyeong', 'jeju']) {
      await at(page, `area-${id}`).tap();
      now = await shown(page);
      seen[id] = now.on === `area-${id}` ? now.go.join('+') : '안 골라짐';
    }
    check('한양과 팔도, 제주를 이름으로 고르면 저마다의 사냥터가 나온다', JSON.stringify(seen) === JSON.stringify({ hanyang: 'go-jongno+go-hellgate', gyeonggi: 'go-forest', gangwon: 'go-valley+go-blackwood', chungcheong: 'go-stronghold', jeolla: 'go-field', gyeongsang: 'go-coast', hwanghae: 'go-graves', pyeongan: 'go-wraithvale', hamgyeong: 'go-ghostwood', jeju: '' }), JSON.stringify(seen));
    check('잠긴 제주는 떠날 단추 없이 까닭을 알린다', (await page.locator('#world-map .info').innerText()).includes('아직 뱃길이 열리지 않았습니다'));
    // 이름이 아니라 땅을 누른다: 강릉 근처
    const spot = await page.evaluate(() => { const r = document.querySelector('#world-map .land').getBoundingClientRect(); return [r.left + ((128.75 - 122.2) / 10) * r.width, r.top + ((43.4 - 37.62) / 10.6) * r.height]; });
    await page.touchscreen.tap(...spot);
    check('땅을 눌러도 그 고장이 골라진다', (await shown(page)).name === '강원도');
    const sea = await page.evaluate(() => { const r = document.querySelector('#world-map .land').getBoundingClientRect(); return [r.left + 0.12 * r.width, r.top + 0.75 * r.height]; });
    await page.touchscreen.tap(...sea);
    check('바다를 누르면 고른 고장이 그대로다', (await shown(page)).name === '강원도');
    const size = () => page.evaluate(() => document.querySelector('#world-map .land').offsetWidth);
    const before = await size();
    await at(page, 'world-in').tap();
    const big = await size();
    for (let i = 0; i < 3; i++) await at(page, 'world-out').tap();
    check('크게와 작게 단추로 지도가 커지고, 전체보다 작아지지는 않는다', big > before * 1.3 && (await size()) <= before && (await size()) > 300, `${before}→${big}→${await size()}`);
    // 두 손가락으로 벌린다
    const cdp = await page.context().newCDPSession(page);
    const f = await page.locator('#world-map .view').boundingBox();
    const [cx, cy] = [f.x + f.width / 2, f.y + f.height / 2];
    const two = (d) => [{ id: 1, x: cx - d, y: cy }, { id: 2, x: cx + d, y: cy }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(40) });
    for (const d of [50, 65, 80, 100]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    check('두 손가락을 벌리면 지도가 커진다', (await size()) > before * 1.4, `${await size()}`);
    await at(page, 'world-tab-northeast').tap();
    const far = [];
    for (const id of ['north', 'japan']) { await at(page, `area-${id}`).tap(); far.push(`${(await shown(page)).name}${(await shown(page)).go.length}`); }
    check('북방과 일본은 볼 수 있지만 떠날 수 없다', far.join() === '북방 개척지0,일본 본토0', far.join());
    await at(page, 'area-joseon').tap();
    await at(page, 'world-more').tap();
    check('조선을 고르면 팔도로 돌아간다', (await shown(page)).name === '경기도');
    await at(page, 'area-hanyang').tap();
    await at(page, 'world-more').tap();
    const districts = [];
    for (const id of ['palace', 'office', 'market', 'forge', 'training', 'community', 'storage', 'travel']) { await at(page, `area-${id}`).tap(); if ((await shown(page)).on !== `area-${id}`) districts.push(id); }
    check('한양 도성도에서 여덟 구역을 모두 고를 수 있다', districts.length === 0, districts.join());
    // 떠난다
    await at(page, 'world-tab-peninsula').tap();
    await at(page, 'area-jeolla').tap();
    await at(page, 'go-field').tap();
    await at(page, 'ride-yes').tap();
    check('떠나면 지도가 닫히고 그 사냥터에 닿는다', await page.waitForFunction(() => { const g = window.__game.scene.getScene('Game'); return !g.traveling && !g.world.inTown && g.world.zone.id === 'field'; }, null, { timeout: 15000 }).then(() => true, () => false) && !(await shown(page)).open && attack !== 'field');
    check('떠난 뒤에는 게임이 다시 움직인다', !(await page.evaluate(() => window.__game.scene.getScene('Game').paused)));
    await page.waitForTimeout(500);
    // 사냥터에서 연 지도. 삯을 내고 떠나는 것은 travel.mjs가 확인한다
    await page.evaluate(() => window.__game.scene.getScene('UI').menu.open('zone'));
    await page.locator('#menu [data-id="open-world"], [data-id="open-world"]').first().tap();
    now = await shown(page);
    check('사냥터에서는 지금 있는 고장이 보이고, 지금 있는 사냥터에는 떠날 단추가 없다', now.open && now.name === '전라도' && now.go.length === 0 && (await page.locator('#world-map .info').innerText()).includes('지금 있는 곳'), JSON.stringify(now));
    await at(page, 'world-close').tap();
    check('닫으면 게임이 이어진다', !(await shown(page)).open && !(await page.evaluate(() => window.__game.scene.getScene('Game').paused)));
    await page.context().close();

    const pc = await open({ viewport: { width: 1366, height: 768 } });
    await pc.keyboard.press('b');
    check('PC: B로 팔도 지도를 연다', (await shown(pc)).open);
    await at(pc, 'world-in').click();
    const move = () => pc.evaluate(() => { const v = document.querySelector('#world-map .view'); return [v.scrollLeft, v.scrollTop]; });
    const a = await move();
    const v = await pc.locator('#world-map .view').boundingBox();
    const picked = (await shown(pc)).name;
    await pc.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
    await pc.mouse.down();
    await pc.mouse.move(v.x + v.width / 2 - 20, v.y + v.height / 2 + 90, { steps: 5 });
    await pc.mouse.up();
    const b = await move();
    check('PC: 마우스로 끌면 지도가 움직이고 고장은 바뀌지 않는다', a[1] - b[1] > 60 && (await shown(pc)).name === picked, `${a}→${b}`);
    await pc.evaluate(() => { const g = window.__game; g.scale.refresh(); g.scene.getScene('UI').layout(); });
    check('PC: 화질이 바뀌어 다시 배치되어도 보던 자리가 그대로다', `${await move()}` === `${b}`, `${b}→${await move()}`);
    const w0 = await pc.evaluate(() => document.querySelector('#world-map .land').offsetWidth);
    await pc.mouse.wheel(0, -200);
    await pc.waitForTimeout(100);
    check('PC: 휠로 키운다', (await pc.evaluate(() => document.querySelector('#world-map .land').offsetWidth)) > w0);
    await pc.keyboard.press('n');
    check('PC: 팔도 지도가 열려 있으면 마을 지도는 열리지 않는다', !(await pc.locator('#town-map.open').count()));
    await pc.keyboard.press('Escape');
    check('PC: ESC로 닫는다', !(await shown(pc)).open);
    await pc.keyboard.press('n');
    await pc.locator('#town-map [data-id="map-world"]').click();
    check('마을 지도의 단추로 팔도 지도로 넘어간다', (await shown(pc)).open && !(await pc.locator('#town-map.open').count()) && (await pc.evaluate(() => window.__game.scene.getScene('Game').paused)));
    await pc.mouse.click(2, 2);
    check('바깥을 누르면 닫힌다', !(await shown(pc)).open && !(await pc.evaluate(() => window.__game.scene.getScene('Game').paused)));
    await pc.context().close();
  }

  if (part === 'hanyang') {
    // 청운마을에서 한양으로 가서 시장과 광장의 기능을 쓰고 돌아온다
    const page = await open({ viewport: { width: 1280, height: 800 }, ...TOUCH });
    const game = (fn, arg) => page.evaluate(fn, arg);
    const inPlace = (id) => page.waitForFunction((t) => { const s = window.__game.scene.getScene('Game'); return s.world.map.town?.id === t && !s.traveling; }, id, { timeout: 30000 }).then(() => true, () => false);
    const goods = () => game(() => { const { player } = window.__game.scene.getScene('Game').world; return JSON.stringify([player.level, player.exp, player.gold, player.inventory.items, player.equipment]); });
    const say = async (id) => { await game((n) => { const g = window.__game.scene.getScene('Game'); window.__game.scene.getScene('UI').menu.close(); const npc = g.world.map.town.npcs.find((v) => v.id === n); g.world.player.pos = { x: npc.pos.x, y: npc.pos.y + 1.2 }; g.talkTo(npc); }, id); await page.waitForSelector(`${D}.open`); };
    const button = (text) => page.locator(`${D} button`, { hasText: text });
    const mine = await goods();
    await say('station');
    await button('한양으로 가기').tap();
    check('역참 관리인에게서 한양으로 간다', await inPlace('jongno'));
    await page.waitForTimeout(1200);
    check('한양에 와도 레벨과 돈, 짐과 장비가 그대로다', (await goods()) === mine);
    check('도착하면 구역의 이름이 나온다', await game(() => window.__game.scene.getScene('UI').children.list.some((o) => o.text?.includes('한양 종로') && o.visible)));
    const art = await game(() => { const { zoneView, townView } = window.__game.scene.getScene('Game'); return { broken: [...zoneView.scenery.filter((s) => s.image).map((s) => s.image), ...townView.folk.map((f) => f.image), ...townView.walkers.map((w) => w.image)].filter((i) => !i.texture.key.startsWith('atlas-')).length, ground: zoneView.ground.length, tiles: zoneView.tiles.length }; });
    check('건물, 주민, 행인, 지면이 모두 제 그림으로 나온다', art.broken === 0 && art.ground > 0 && art.tiles === 0, JSON.stringify(art));
    // 상점
    await game(() => { window.__game.scene.getScene('Game').world.player.gold = 5000; });
    const shop = async (id, text, tab) => { await say(id); await button(text).first().tap(); return game((t) => { const { menu, talk } = window.__game.scene.getScene('UI'); return menu.isOpen && menu.tab === 'shop' && menu.shopTab === t && !talk.isOpen; }, tab); };
    check('잡화 점포: 물약과 잡화를 산다', await shop('sundry', '물약과 잡화 사기', 'goods'));
    await page.locator('#menu [data-id="buy"], [data-id="buy"]').first().tap();
    await page.waitForTimeout(200);
    const ok = page.locator('[data-id="confirm"], [data-id="ok"]').first();
    if (await ok.isVisible().catch(() => false)) await ok.tap();
    await page.waitForTimeout(200);
    const paid = await game(() => window.__game.scene.getScene('Game').world.player.gold);
    check('실제로 돈을 내고 산다', paid < 5000, `${paid}냥`);
    check('잡화 점포: 물건 팔기', await shop('sundry', '물건 팔기', 'sell'));
    check('병장기 점포: 장비 사기와 팔기', (await shop('armorer', '무기와 방어구 사기', 'equipment')) && (await shop('armorer', '안 쓰는 장비 팔기', 'sell')));
    check('종이 점포: 무공 비급', await shop('papers', '무공 비급 사기', 'book'));
    const menuTab = async (id, text, tab) => { await say(id); await button(text).tap(); return game((t) => { const { menu } = window.__game.scene.getScene('UI'); return menu.isOpen && menu.tab === t; }, tab); };
    // 혼자 하기에는 서버가 없으므로 게시판, 랭킹, 보따리상 단추가 청운마을과 같은 규칙으로 보이는지 견준다
    const offline = await game(() => { const ui = window.__game.scene.getScene('UI'); return ['board', 'rank', 'pedlar'].map((t) => ui.menu.has(t)); });
    const seen = [];
    for (const [id, tab, text] of [['clerk', 'board', '공지와 자유게시판 보기'], ['herald', 'rank', '전체와 직업별 순위 보기'], ['porter', 'pedlar', '새로 들어온 물건 보기']]) { await say(id); const b = button(text); seen.push((await b.count()) > 0 && !(await b.isDisabled())); void tab; }
    check('게시판, 순위, 보따리상 단추가 쓸 수 있을 때만 열린다', JSON.stringify(seen) === JSON.stringify(offline), JSON.stringify([seen, offline]));
    check('마부: 사냥터 고르기', await menuTab('groom', '사냥터 고르기', 'zone'));
    await say('bellman');
    await button('종소리의 뜻 듣기').tap();
    check('종지기의 이야기를 읽는다', (await page.locator(D).innerText()).includes('인정'));
    await say('broker');
    await button('무기와 방어구').tap();
    check('시장 길잡이가 병장기 점포까지 데려다준다', (await heading(page)) === 'armorer' && (await arrive(page, 'armorer')));
    // 넓은 지도
    const map = async () => { await game(() => { window.__game.scene.getScene('UI').talk.close(); window.__game.scene.getScene('Game').world.stay(); }); await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.zoom'))); await page.waitForSelector('#town-map.open'); await page.waitForTimeout(250); };
    await toGo(page, 17.5, 33.5);
    await map();
    const sheet = await game(() => ({ title: document.querySelector('#town-map [data-id="map-title"]').textContent, pins: document.querySelectorAll('#town-map .pin').length, far: [...document.querySelectorAll('#town-map .list em')].every((e) => /^\d+칸$/.test(e.textContent)), places: [...document.querySelectorAll('#town-map .place')].map((e) => e.textContent), roads: [...document.querySelectorAll('#town-map [data-road]')].filter((l) => l.getAttribute('points').split(' ').length > 3).length }));
    check('넓은 지도에 주민 10명의 자리와 거리, 시설 이름, 걸어갈 길이 나온다', sheet.title === '한양 종로 지도' && sheet.pins === 10 && sheet.far && ['종루', '시전 행랑', '광통교'].every((n) => sheet.places.includes(n)) && sheet.roads === 10, JSON.stringify(sheet));
    await page.screenshot({ path: `${OUT}/hanyang-map.png` });
    const tapTile = async (x, y) => { const p = await game(([tx, ty]) => { const { view } = window.__game.scene.getScene('Game').world.map.town, b = document.querySelector('#town-map .view').getBoundingClientRect(); return [b.left + (((tx - ty) * 48 - view.x) / view.width) * b.width, b.top + (((tx + ty) * 24 - view.y) / view.height) * b.height]; }, [x, y]); await page.touchscreen.tap(...p); return page.locator('#town-map [data-id="map-note"]').textContent(); };
    const still = JSON.stringify((await state(page)).pos);
    const [water, road] = [await tapTile(40, 46.5), await tapTile(24.5, 43.5)];
    check('갈 수 없는 자리와 빈 땅을 누르면 걷지 않고 알려 준다', water.includes('갈 수 없는 자리') && road.includes('주민이 없는 자리') && (await heading(page)) === null && JSON.stringify((await state(page)).pos) === still, `${water} / ${road}`);
    const bright = game(() => new Promise((done) => { const t = setInterval(() => { const on = document.querySelector('#town-map [data-road].on'); if (on) { clearInterval(t); done(on.dataset.road); } }, 10); setTimeout(() => done(null), 3000); }));
    await page.locator('#town-map [data-id="pin-clerk"]').tap();
    check('고른 주민까지의 길이 밝아진다', (await bright) === 'clerk');
    await page.waitForTimeout(600);
    await map();
    await page.locator('#town-map [data-id="map-teller"]').tap();
    await page.waitForTimeout(600);
    check('가는 중에 다른 주민을 고르면 목적지가 바뀐다', (await heading(page)) === 'teller');
    const goal = await uiSpot(page, 'goal.text');
    await page.touchscreen.tap(...goal);
    await page.waitForTimeout(150);
    check('화면 위의 이름표를 누르면 취소된다', (await heading(page)) === null);
    // 종루 아래
    const under = async (x, y) => { await toGo(page, x, y); await page.waitForTimeout(900); await page.waitForFunction(() => { const t = window.__game.scene.getScene('Game').zoneView.scenery.find((s) => s.tower); const now = t.image.alpha, was = window.__bell; window.__bell = now; return was !== undefined && Math.abs(now - was) < 0.002; }, null, { timeout: 8000, polling: 200 }).catch(() => undefined); return game(() => { const g = window.__game.scene.getScene('Game'); const t = g.zoneView.scenery.find((s) => s.tower); const p = { x: (g.world.player.pos.x - g.world.player.pos.y) * 48, y: (g.world.player.pos.x + g.world.player.pos.y) * 24 }; return { over: t.image.depth > p.y, alpha: t.image.alpha }; }); };
    const [below, front] = [await under(17.5, 24.5), await under(17.5, 30.5)];
    check('종루 아래에 서면 종루가 비쳐 보이고, 앞에 서면 또렷하다', below.over && below.alpha < 0.7 && !front.over && front.alpha > 0.95, JSON.stringify([below, front]));
    // 돌아간다
    await game(() => { window.__game.scene.getScene('Game').world.player.pos = { x: 17.5, y: 52.5 }; });
    check('광통교 남쪽 길로 나가면 숭례문이다', await inPlace('sungnyemun'));
    await game(() => { window.__game.scene.getScene('Game').world.player.pos = { x: 3.5, y: 36.5 }; });
    check('숭례문 서쪽 길로 나가면 청운마을이다', await inPlace('cheongun'));
    await page.waitForTimeout(1500);
    const kept = await game(() => { const { zoneView, townView } = window.__game.scene.getScene('Game'); return { broken: [...zoneView.scenery.filter((s) => s.image).map((s) => s.image), ...townView.folk.map((f) => f.image)].filter((i) => !i.texture.key.startsWith('atlas-')).length, npcs: townView.folk.length }; });
    check('청운마을의 주민과 그림이 그대로다', kept.broken === 0 && kept.npcs === 8, JSON.stringify(kept));
    await game(() => { window.__game.scene.getScene('Game').world.player.pos = { x: 44.5, y: 21.5 }; });
    check('청운마을 동쪽 길로 나가면 숭례문이다', await inPlace('sungnyemun'));
    await page.waitForTimeout(700);
    await game(() => { window.__game.scene.getScene('Game').world.player.pos = { x: 28.5, y: 3.5 }; });
    check('숭례문 북쪽 길로 나가면 종로다', await inPlace('jongno'));
    await game(() => window.__game.scene.getScene('UI').worldMap.open(true));
    await page.locator('#world-map [data-id="world-more"]').tap();
    await page.locator('#world-map [data-id="area-market"]').tap();
    check('도성도의 종로 시장에 지금 있다고 나온다', (await page.locator('#world-map .info').innerText()).includes('지금 있는 곳'));
    await page.locator('#world-map [data-id="world-tab-peninsula"]').tap();
    await page.locator('#world-map [data-id="area-gyeonggi"]').tap();
    await page.locator('#world-map [data-id="go-forest"]').tap();
    await travelled(page, false);
    check('한양에서 사냥터로 떠나고, 한양의 그림은 내린다', (await state(page)).zone === 'forest' && !(await game(() => window.__game.textures.exists('atlas-hanyang'))));
    await page.waitForTimeout(300);
    await page.reload();
    await enter(page);
    check('다시 들어오면 첫 마을인 청운마을에서 시작하고 산 물건이 남아 있다', (await game(() => window.__game.scene.getScene('Game').world.map.town?.id)) === 'cheongun' && (await game(() => window.__game.scene.getScene('Game').world.player.gold)) === paid);
  }

  if (part === 'cityview') {
    // 한양이 화면마다 제대로 놓이는지 본다
    const SIZES = [['phone-tall', 390, 844], ['phone-wide', 844, 390], ['tablet-tall', 800, 1280], ['tablet-wide', 1280, 800], ['pc', 1366, 768]];
    const measure = async ([name, width, height]) => {
      const page = await open({ viewport: { width, height }, ...(name === 'pc' ? {} : TOUCH) });
      await page.evaluate(() => void window.__game.scene.getScene('Game').travel('jongno'));
      await page.waitForFunction(() => { const s = window.__game.scene.getScene('Game'); return s.world.map.town?.id === 'jongno' && !s.traveling; });
      await toGo(page, 30.5, 25);
      await page.waitForTimeout(2600);
      await page.screenshot({ path: `${OUT}/hanyang-${name}.png` });
      const wrong = [];
      const hud = await page.evaluate(() => { const g = window.__game, k = g.canvas.clientWidth / g.canvas.width, z = g.scene.getScene('Game').cameras.main.zoom * k; return g.scene.getScene('Game').townView.folk.map((f) => f.role.displayHeight * z); });
      if (Math.min(...hud) < 11) wrong.push(`이름이 작다 ${Math.min(...hud).toFixed(1)}`);
      if (name === 'pc') await page.mouse.click(...(await uiSpot(page, 'miniMap.zoom')));
      else await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.zoom')));
      await page.waitForSelector('#town-map.open');
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/hanyang-${name}-map.png` });
      const m = await page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), out = [], W = innerWidth, H = innerHeight, sheet = box(document.querySelector('#town-map .sheet'));
        if (sheet.left < 0 || sheet.top < 0 || sheet.right > W + 0.5 || sheet.bottom > H + 0.5) out.push('창이 화면 밖');
        const rows = [...document.querySelectorAll('#town-map .list button')].map(box);
        if (rows.length !== 10) out.push(`목록 ${rows.length}`);
        const least = Math.min(...rows.map((r) => r.height));
        if (least < 24) out.push(`목록이 낮다 ${least}`);
        if (rows.some((r) => r.bottom > sheet.bottom || r.right > sheet.right + 0.5)) out.push('목록이 잘림');
        const pins = [...document.querySelectorAll('#town-map .pin img')].map(box);
        pins.forEach((a, i) => pins.slice(i + 1).forEach((b) => { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < a.width * 0.8) out.push(`표시 겹침 ${d.toFixed(0)}`); }));
        const names = [...document.querySelectorAll('#town-map .pin > span')].map((e) => ({ t: e.textContent, r: box(e) }));
        names.forEach((a, i) => names.slice(i + 1).forEach((b) => { const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), v = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 3 && v > 3) out.push(`이름 겹침 ${a.t}/${b.t} ${w.toFixed(0)}×${v.toFixed(0)}`); }));
        for (const e of document.querySelectorAll('#town-map .list b, #map-title')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push(`글자 잘림 ${e.textContent}`);
        return { out, least };
      });
      check(`${name} ${width}×${height}: 한양의 이름표와 넓은 지도가 화면에 맞는다`, !wrong.length && !m.out.length, [...wrong, ...m.out, `목록 ${m.least.toFixed(0)}px`].join());
      // 시장 점포의 창까지
      await page.locator('#town-map [data-id="map-sundry"]').click();
      const talked = await arrive(page, 'sundry');
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${OUT}/hanyang-${name}-talk.png` });
      const fit = await page.evaluate(() => { const r = document.querySelector('#town-dialog').getBoundingClientRect(); return [...document.querySelectorAll('#town-dialog button')].every((b) => { const q = b.getBoundingClientRect(); return q.width === 0 || (q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && q.height >= 30); }) && r.width > 0; });
      check(`${name}: 지도에서 고른 점포에 닿아 창이 화면 안에 열린다`, talked && fit, `${talked} ${fit}`);
      await page.context().close();
    };
    await Promise.all(SIZES.slice(0, 3).map(measure));
    await Promise.all(SIZES.slice(3).map(measure));
  }

  // 도착할 때의 검은 막이 다 걷혀야 손짓을 받는다
  const NEW = ['sungnyemun', 'hangang', 'yukjo', 'hunryeon'];
  const inTown = (page, id, wait = 30000) => page.waitForFunction((t) => { const s = window.__game.scene.getScene('Game'); return s.world.map.town?.id === t && !s.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, id, { timeout: wait }).then(() => true, () => false);
  const goTown = async (page, id) => { await page.evaluate((t) => void window.__game.scene.getScene('Game').travel(t), id); await inTown(page, id); await page.waitForTimeout(400); };
  const unfold = async (page, mouse) => { const at = await uiSpot(page, 'miniMap.zoom'); await (mouse ? page.mouse.click(...at) : page.touchscreen.tap(...at)); await page.waitForSelector('#town-map.open'); await page.waitForTimeout(250); };

  if (part === 'districts') {
    // 구역 사이를 실제로 걸어서 오간다. 위치를 옮겨 놓지 않고 지도에서 고른 뒤 끝까지 걷게 둔다
    const page = await open({ viewport: { width: 1280, height: 800 }, ...TOUCH });
    const game = (fn, arg) => page.evaluate(fn, arg);
    const trail = () => game(() => { const g = window.__game.scene.getScene('Game'); window.__trail = [g.world.map.town.id]; clearInterval(window.__watch); window.__watch = setInterval(() => { const t = g.world.map.town?.id; if (t && !g.traveling && window.__trail.at(-1) !== t) window.__trail.push(t); }, 50); });
    const pick = async (to) => { await unfold(page); await page.locator('#town-map [data-id="map-tab-district"]').tap(); await page.locator(`#town-map [data-id="map-to-${to}"]`).tap(); await page.waitForSelector('#town-map.open', { state: 'detached' }); };
    const walk = async (to, way) => {
      await trail();
      await pick(to);
      const bound = await game(() => window.__game.scene.getScene('Game').world.bound);
      const there = await inTown(page, to, 90000);
      await page.waitForTimeout(250);
      const [seen, after] = await game(() => { const { world } = window.__game.scene.getScene('Game'); return [window.__trail.join('>'), [world.bound, world.goal]]; });
      check(`${way.replaceAll('>', ' → ')} 걸어서 간다`, bound === to && there && seen === way && after.every((v) => v === null), JSON.stringify([bound, seen, after]));
    };
    await walk('sungnyemun', 'cheongun>sungnyemun');
    await walk('hangang', 'sungnyemun>hangang');
    await walk('yukjo', 'hangang>sungnyemun>jongno>yukjo');
    await walk('hunryeon', 'yukjo>jongno>hunryeon');
    await walk('sungnyemun', 'hunryeon>jongno>sungnyemun');
    await walk('cheongun', 'sungnyemun>cheongun');
    // 가는 중에 멈추기
    await pick('hangang');
    await page.waitForTimeout(400);
    const label = await game(() => window.__game.scene.getScene('UI').goal.text.text);
    check('가는 곳과 취소가 화면 위에 나온다', label.includes('한강 나루') && label.includes('취소'), label);
    await page.touchscreen.tap(...(await uiSpot(page, 'goal.text')));
    await page.waitForTimeout(150);
    check('이름표를 누르면 이동이 취소된다', (await game(() => window.__game.scene.getScene('Game').world.bound)) === null);
    // 문 바로 앞에서는 화면이 바뀌는 사이에 손짓이 들어가므로 마을 한가운데에서 잰다
    await toGo(page, 24.5, 22.5);
    await page.waitForTimeout(200);
    await pick('hangang');
    const stick = await uiSpot(page, 'joystick.base');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stick[0], y: stick[1] }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stick[0] + 40, y: stick[1] }] });
    await page.waitForTimeout(250);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    check('조이스틱을 움직이면 이동이 취소된다', (await game(() => window.__game.scene.getScene('Game').world.bound)) === null);
    // 지도 위의 문을 눌러도 간다
    await unfold(page);
    await page.locator('#town-map .door[data-to="sungnyemun"]').tap();
    check('넓은 지도의 문 표시를 눌러도 그 구역으로 간다', await inTown(page, 'sungnyemun', 60000));
    await page.waitForTimeout(400);
    // 건물과 성벽을 뚫지 않는다: 성벽 앞에서 똑바로 북쪽으로 밀어 본다
    const north = async (x, y, ms) => { await toGo(page, x, y); for (const k of ['w', 'd']) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of ['w', 'd']) await page.keyboard.up(k); return (await state(page)).pos.y; };
    const wall = await north(40.5, 31.5, 1800);
    check('성벽은 지나갈 수 없다', wall > 28 && wall < 31, `${wall}`);
    const gate = await north(28.5, 31.5, 2600);
    check('숭례문의 문길은 걸어서 지나갈 수 있다', gate < 25, `${gate}`);
  }

  if (part === 'routes') {
    // 한강 나루의 역참과 나루에서 팔도로 떠난다
    const page = await open({ viewport: { width: 1280, height: 800 }, ...TOUCH });
    const P = '#route-panel';
    const panel = () => page.evaluate(() => ({ open: document.querySelector('#route-panel').classList.contains('open'), on: document.querySelector('#route-panel .tab.on')?.dataset.id, go: [...document.querySelectorAll('#route-panel [data-id^="route-go-"]')].filter((b) => !b.disabled).map((b) => b.dataset.id.slice(9)), lock: [...document.querySelectorAll('#route-panel [data-id^="route-lock-"]')].filter((b) => b.disabled).map((b) => b.dataset.id.slice(11)) }));
    const ask = async (npc, n) => { await unfold(page); await page.locator(`#town-map [data-id="map-${npc}"]`).tap(); const ok = await arrive(page, npc); await page.locator(`${D} [data-id="talk-${n}"]`).tap(); return ok; };
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold = 2000; });
    await goTown(page, 'hangang');
    check('지도에서 역참 관리를 고르면 걸어가 말을 걸고, 이동 화면이 열린다', (await ask('postmaster', 0)) && (await panel()).open);
    const horse = await panel();
    check('역참: 갈 수 있는 고장은 열리고 북방은 준비 중으로 잠긴다', horse.on === 'route-tab-horse' && JSON.stringify(horse.go) === JSON.stringify(['cheongun', 'forest', 'graves', 'wraithvale', 'valley', 'blackwood', 'ghostwood']) && horse.lock.join() === 'north', JSON.stringify(horse));
    check('이동 화면이 열리면 게임이 멈춘다', await page.evaluate(() => window.__game.scene.getScene('Game').paused));
    await page.locator(`${P} [data-id="route-tab-boat"]`).tap();
    const boat = await panel();
    check('나루: 남쪽 세 고장은 열리고 제주와 일본은 준비 중으로 잠긴다', boat.on === 'route-tab-boat' && JSON.stringify(boat.go) === JSON.stringify(['stronghold', 'field', 'coast']) && boat.lock.join() === 'jeju,japan', JSON.stringify(boat));
    await page.locator(`${P} [data-id="route-lock-jeju"]`).tap({ force: true });
    check('잠긴 고장을 눌러도 떠나지 않는다', (await panel()).open && (await state(page)).town);
    await page.locator(`${P} [data-id="route-close"]`).tap();
    check('닫으면 게임이 이어진다', !(await panel()).open && !(await page.evaluate(() => window.__game.scene.getScene('Game').paused)));
    check('뱃사공에게 걸어가 말을 걸면 나루 화면이 열린다', (await ask('ferryman', 0)) && (await panel()).on === 'route-tab-boat');
    await page.locator(`${P} [data-id="route-go-coast"]`).tap();
    await page.locator(`${P} [data-id="ride-yes"]`).tap();
    await travelled(page, false);
    check('배를 타면 삯을 내고 실제로 그 사냥터에 닿는다', (await state(page)).zone === 'coast' && !(await panel()).open && (await page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold)) === 1000);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__game.scene.getScene('Game').travel('cheongun'));
    await travelled(page, true);
    await goTown(page, 'hangang');
    await ask('postmaster', 0);
    await page.locator(`${P} [data-id="route-go-cheongun"]`).tap();
    check('역마로 청운마을에 돌아간다', await inTown(page, 'cheongun'));
    // 화면마다 재기
    await page.context().close();
    for (const [name, w, h] of [['휴대폰 세로', 390, 844], ['작은 휴대폰 세로', 360, 800], ['휴대폰 가로', 844, 390], ['태블릿 가로', 1280, 800], ['PC', 1366, 768]]) {
      const p = await open({ viewport: { width: w, height: h }, ...(name === 'PC' ? {} : TOUCH) });
      await goTown(p, 'hangang');
      const bad = [];
      for (const by of ['horse', 'boat']) {
        await p.evaluate((k) => window.__game.scene.getScene('UI').routes.open(k), by);
        await p.waitForTimeout(250);
        bad.push(...(await p.evaluate(() => {
          const out = [], s = document.querySelector('#route-panel .sheet').getBoundingClientRect(), cards = document.querySelector('#route-panel .cards');
          if (s.left < 0 || s.top < 0 || s.right > innerWidth + 0.5 || s.bottom > innerHeight + 0.5) out.push('창이 화면 밖');
          if (cards.scrollWidth > cards.clientWidth + 1) out.push('옆으로 넘침');
          for (const b of document.querySelectorAll('#route-panel button')) { const r = b.getBoundingClientRect(); if (r.height < 36 && innerWidth !== 1366) out.push(`${b.textContent} ${r.height.toFixed(0)}px`); if (b.scrollWidth > b.clientWidth + 1) out.push(`${b.textContent} 잘림`); }
          cards.scrollTop = 9999;
          const last = [...cards.querySelectorAll('button')].at(-1).getBoundingClientRect();
          if (last.bottom > s.bottom + 1) out.push('마지막 단추에 닿을 수 없음');
          cards.scrollTop = 0;
          return out;
        })));
        await p.screenshot({ path: `${OUT}/routes-${w}x${h}-${by}.png` });
      }
      check(`${name}: 지역 이동 화면이 화면에 맞는다`, !bad.length, bad.join(' / '));
      await p.context().close();
    }
  }

  if (part === 'cityfolk') {
    // 새 구역의 주민 22명과 모두 이야기하고, 할 일 단추가 실제 기능으로 이어지는지 본다
    const page = await open({ viewport: { width: 1280, height: 800 } }, 'swordsman');
    const goods = () => page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return JSON.stringify([player.level, player.exp, player.gold, player.inventory.items, player.equipment]); });
    const before = await goods();
    let met = 0;
    for (const id of NEW) {
      await goTown(page, id);
      const npcs = await page.evaluate(() => window.__game.scene.getScene('Game').world.map.town.npcs.map((n) => ({ id: n.id, name: n.name, greeting: n.greeting, actions: n.actions, planned: n.planned })));
      const wrong = [];
      const say = async (npc) => { await page.evaluate((n) => { const ui = window.__game.scene.getScene('UI'); ui.menu.close(); ui.routes.close(); const g = window.__game.scene.getScene('Game'); g.talkTo(g.world.map.town.npcs.find((v) => v.id === n)); }, npc); await page.waitForSelector(`${D}.open`); };
      for (const npc of npcs) {
        met++;
        await stand(page, npc.id);
        await page.waitForTimeout(200);
        await page.keyboard.press('Space');
        if (!(await page.waitForSelector(`${D}.open`, { timeout: SHOWN }).then(() => true, () => false))) { wrong.push(`${npc.id} 말이 안 걸림`); continue; }
        const text = await page.locator(D).innerText();
        if (!text.includes(npc.name) || !text.includes(npc.greeting) || !npc.planned.every((p) => text.includes(p))) wrong.push(`${npc.id} 내용`);
        for (const [i, a] of npc.actions.entries()) {
          if (['go', 'rest', 'return', 'guide'].includes(a.do)) continue;
          await say(npc.id);
          const b = page.locator(`${D} [data-id="talk-${i}"]`);
          if (!(await b.count())) { wrong.push(`${npc.id}-${i} 단추 없음`); continue; }
          const can = await page.evaluate((t) => t.do !== 'menu' || window.__game.scene.getScene('UI').menu.has(t.tab), a);
          if (!can) { if (await b.isEnabled()) wrong.push(`${npc.id}-${i} 쓸 수 없는데 열림`); continue; }
          await b.click();
          const now = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return { menu: ui.menu.isOpen ? ui.menu.tab : null, routes: ui.routes.isOpen, map: ui.worldMap.isOpen, talk: ui.talk.isOpen ? document.querySelector('#town-dialog').innerText : null }; });
          const ok = a.do === 'menu' ? now.menu === a.tab : a.do === 'routes' ? now.routes : a.do === 'world' ? now.map : a.do === 'request' ? now.talk?.includes('준비 중') : a.do === 'shop' ? now.menu === 'shop' : now.talk !== null;
          if (!ok) wrong.push(`${npc.id}-${i} ${a.do} ${JSON.stringify(now).slice(0, 80)}`);
          if (now.map) await page.locator('#world-map [data-id="world-close"]').click();
        }
        await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); ui.menu.close(); ui.routes.close(); ui.talk.close(); });
      }
      const art = await page.evaluate(() => { const { zoneView, townView } = window.__game.scene.getScene('Game'); return { broken: [...zoneView.scenery.filter((s) => s.image).map((s) => s.image), ...townView.folk.map((f) => f.image), ...townView.walkers.map((w) => w.image)].filter((i) => i.texture.key === '__MISSING' || !i.texture.key.startsWith('atlas-')).map((i) => i.frame.name), walkers: townView.walkers.length, ground: zoneView.ground.length, tiles: zoneView.tiles.length }; });
      check(`${id}: 주민 ${npcs.length}명과 모두 이야기하고 할 일이 저마다의 기능으로 이어진다`, !wrong.length, wrong.join(' / '));
      check(`${id}: 건물, 주민, 행인, 지면이 모두 제 그림으로 나온다`, !art.broken.length && art.walkers > 0 && art.ground > 0 && art.tiles === 0, JSON.stringify(art));
      await page.screenshot({ path: `${OUT}/district-${id}.png` });
    }
    check('새 주민은 모두 22명이다', met === 22, `${met}`);
    check('이야기만으로는 레벨, 돈, 짐, 장비가 바뀌지 않는다', (await goods()) === before);
    await goTown(page, 'yukjo');
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); g.world.player.pos = { x: 28.5, y: 14.5 }; });
    await page.keyboard.down('w');
    await page.keyboard.down('d');
    await page.waitForTimeout(1500);
    await page.keyboard.up('w');
    await page.keyboard.up('d');
    const pos = (await state(page)).pos;
    check('광화문 안쪽 궁궐로는 들어갈 수 없다', pos.y > 11.5, JSON.stringify(pos));
  }

  if (part === 'cityfit') {
    // 새 구역 네 곳의 미니맵, 넓은 지도, 이름표를 화면마다 잰다
    const SIZES = [['phone-tall', 390, 844], ['phone-wide', 844, 390], ['tablet-wide', 1280, 800], ['pc', 1366, 768]];
    const measure = async ([name, width, height]) => {
      const page = await open({ viewport: { width, height }, ...(name === 'pc' ? {} : TOUCH) });
      for (const id of ['cheongun', 'jongno', ...NEW]) {
        await goTown(page, id);
        // 이름표는 카메라가 새 구역에 자리 잡은 다음 장면부터 바르게 놓인다. 시간이 아니라 그려진 장면 수로 기다린다
        await page.evaluate(() => { window.__from = window.__game.loop.frame; });
        await page.waitForFunction(() => window.__game.loop.frame > window.__from + 5);
        // 자동 화질이 해상도를 바꾸면 카메라가 몇 장면에 걸쳐 새 자리로 옮겨 간다. 다섯 장면 내리 멈춰 있을 때 잰다
        await page.waitForFunction(() => {
          const g = window.__game, { x, y, width } = g.scene.getScene('Game').cameras.main.worldView, now = [x, y, width].map((v) => Math.round(v)).join();
          if (window.__view?.at !== now) window.__view = { at: now, from: g.loop.frame };
          return g.loop.frame >= window.__view.from + 5;
        }, null, { timeout: 15000 });
        const clash = await page.evaluate(() => {
          const [g, u] = ['Game', 'UI'].map((k) => window.__game.scene.getScene(k));
          // 두 장면의 글자를 같은 화면 비율(0~1)로 바꾸어 견준다
          // UI의 카메라는 왼쪽 위를 기준으로 확대하는데 worldView는 가운데를 기준으로 셈해 화면의 5~10%가 어긋난다. UI는 화면 크기로 직접 셈한다
          const view = (c) => (c.originX === 0 ? { x: c.scrollX, y: c.scrollY, width: c.width / c.zoom, height: c.height / c.zoom } : c.worldView);
          const on = (scene, t) => { const v = view(scene.cameras.main), r = t.getBounds(); return { text: t.text, l: (r.x - v.x) / v.width, r: (r.right - v.x) / v.width, t: (r.y - v.y) / v.height, b: (r.bottom - v.y) / v.height }; };
          const name = on(u, u.zoneName);
          const near = [...u.banner.map((t) => on(u, t)), ...g.townView.folk.filter((f) => f.role.visible).map((f) => on(g, f.role))];
          return near.filter((o) => Math.min(o.r, name.r) > Math.max(o.l, name.l) && Math.min(o.b, name.b) > Math.max(o.t, name.t)).map((o) => o.text);
        });
        check(`${name} ${width}×${height} ${id}: 미니맵 아래의 지역 이름이 설명이나 주민 이름표와 겹치지 않는다`, clash.length === 0, clash.join(' / '));
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${OUT}/${id}-${name}.png` });
        const head = await page.evaluate(() => { const g = window.__game.scene.getScene('Game'), { miniMap } = window.__game.scene.getScene('UI'); return { pins: miniMap.pins.length, npcs: g.world.map.town.npcs.length, gates: g.world.map.town.gates.filter((v) => v.to).length, name: g.world.map.town.name }; });
        await unfold(page, name === 'pc');
        await page.screenshot({ path: `${OUT}/${id}-${name}-map.png` });
        const m = await page.evaluate((want) => {
          const box = (e) => e.getBoundingClientRect(), out = [], all = (s) => [...document.querySelectorAll(`#town-map ${s}`)], sheet = box(document.querySelector('#town-map .sheet'));
          if (sheet.left < 0 || sheet.top < 0 || sheet.right > innerWidth + 0.5 || sheet.bottom > innerHeight + 0.5) out.push('창이 화면 밖');
          if (document.querySelector('#town-map [data-id="map-title"]').textContent !== `${want.name} 지도`) out.push('제목');
          if (all('.pin').length !== want.npcs || want.pins !== want.npcs) out.push(`주민 ${all('.pin').length}/${want.pins}/${want.npcs}`);
          if (all('.door').length !== want.gates) out.push(`문 ${all('.door').length}`);
          const names = [...all('.pin > span'), ...all('.door b, .door span')].filter((e) => e.textContent).map((e) => ({ t: e.textContent, r: box(e) }));
          names.forEach((a, i) => names.slice(i + 1).forEach((b) => { const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), v = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w > 3 && v > 3) out.push(`이름 겹침 ${a.t}/${b.t}`); }));
          for (const e of [...all('.pin'), ...all('.door')]) { const r = box(e.querySelector('img') ?? e), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.pin, .door'); if (hit !== e) out.push(`${e.dataset.id} 눌리지 않음`); }
          if (all('.list button').some((b) => box(b).height < 24 || box(b).right > sheet.right + 0.5)) out.push('목록');
          return out;
        }, head);
        await page.locator('#town-map [data-id="map-tab-district"]').click();
        await page.waitForTimeout(150);
        const far = await page.evaluate(() => [...document.querySelectorAll('#town-map [data-id^="map-to-"]')].filter((b) => { const r = b.getBoundingClientRect(); return r.height >= 24 && r.right <= innerWidth; }).length);
        if (far !== 5) m.push(`다른 구역 ${far}`);
        await page.locator('#town-map [data-id="map-close"]').click();
        check(`${name} ${width}×${height} ${head.name}: 미니맵과 넓은 지도가 같은 주민과 문을 보이고 화면에 맞는다`, !m.length, m.join(' / '));
      }
      await page.context().close();
    };
    await Promise.all(SIZES.slice(0, 2).map(measure));
    await Promise.all(SIZES.slice(2).map(measure));
  }

  if (part === 'sizes') {
    // 팔도 지도가 화면마다 제대로 놓이는지 잰다
    const SIZES = [[360, 800], [390, 844], [412, 915], [800, 360], [844, 390], [915, 412], [800, 1280], [1280, 800], [1366, 768]];
    const measure = async ([width, height]) => {
      const page = await open({ viewport: { width, height }, ...(width === 1366 ? {} : TOUCH) });
      await page.evaluate(() => window.__game.scene.getScene('UI').worldMap.open(true));
      const bad = [];
      for (const view of ['peninsula', 'northeast', 'hanyang']) {
        await page.locator(`#world-map [data-id="world-tab-${view}"]`).click();
        await page.waitForTimeout(250);
        bad.push(...(await page.evaluate((id) => {
          const out = [];
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          const sheet = box('#world-map .sheet');
          const [frame, info] = [box('#world-map .frame'), box('#world-map .info')];
          if (sheet.left < 0 || sheet.top < 0 || sheet.right > innerWidth || sheet.bottom > innerHeight) out.push('창이 화면을 벗어남');
          if (frame.width < 280 || frame.height < 220) out.push(`지도 ${frame.width}x${frame.height}`);
          if (info.width < 240 || info.height < 220) out.push(`설명 ${info.width}x${info.height}`);
          if (info.left < frame.right && info.top < frame.bottom) out.push('설명이 지도를 가림');
          const names = [...document.querySelectorAll('#world-map .name b')].map((e) => [e.textContent, e.getBoundingClientRect()]);
          names.forEach(([n, a], i) => names.slice(i + 1).forEach(([m, b]) => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${n}-${m} 겹침`); }));
          for (const b of document.querySelectorAll('#world-map :is(nav button, .zoom button, [data-id="world-close"], .main, .wide)')) if (b.getBoundingClientRect().height < 44) out.push(`${b.textContent} 단추가 낮음`);
          if (document.querySelector('#world-map .info').scrollWidth > document.querySelector('#world-map .info').clientWidth) out.push('설명이 옆으로 넘침');
          return out.map((t) => `${id}: ${t}`);
        }, view)));
        await page.screenshot({ path: `${OUT}/world-${width}x${height}-${view}.png` });
      }
      check(`${width}×${height}: 세 지도의 이름이 겹치지 않고 창과 단추가 화면에 맞는다`, bad.length === 0, bad.join(' / '));
      await page.context().close();
    };
    const queue = [...SIZES];
    await Promise.all([0, 1, 2].map(async () => { for (let s = queue.shift(); s; s = queue.shift()) await measure(s); }));
  }

  if (part === 'goto') {
    const page = await open({ viewport: { width: 844, height: 390 }, ...TOUCH });
    const openTownMap = async () => { await page.touchscreen.tap(...(await uiSpot(page, 'miniMap.zoom'))); await page.waitForSelector('#town-map.open'); await page.waitForTimeout(220); };
    const choose = async (sel) => { await openTownMap(); await page.locator(`#town-map [data-id="${sel}"]`).tap(); };
    await toGo(page, 24.5, 22);
    await choose('pin-keeper');
    const lit = await page.evaluate(() => ({ on: document.querySelector('#town-map .pin.on')?.dataset.id, note: document.querySelector('#town-map [data-id="map-note"]').textContent }));
    await page.screenshot({ path: `${OUT}/goto-map.png` });
    check('넓은 지도의 아이콘을 누르면 그 주민이 강조되고 이름이 나온다', lit.on === 'pin-keeper' && lit.note.includes('창고지기') && lit.note.includes('덕삼'), JSON.stringify(lit));
    await page.waitForTimeout(500);
    check('지도가 스스로 닫히고 걷기 시작한다', !(await page.locator('#town-map.open').count()) && (await heading(page)) === 'keeper');
    await page.screenshot({ path: `${OUT}/goto-walk.png` });
    await openTownMap();
    const going = await page.evaluate(() => [document.querySelector('#town-map .pin.going')?.dataset.id, document.querySelector('#town-map [data-id="map-note"]').textContent]);
    check('가는 중에 지도를 열면 목적지가 표시되어 있다', going[0] === 'pin-keeper' && going[1].includes('가는 중'), going.join());
    await page.locator('#town-map [data-id="map-master"]').tap();
    await page.waitForTimeout(400);
    check('가는 중에 다른 주민의 이름을 고르면 목적지가 바뀐다', (await heading(page)) === 'master');
    check('바뀐 주민에게 닿아 이야기 창이 열린다', (await arrive(page, 'master')) && (await heading(page)) === null);
    // 이야기하던 중에 다른 주민을 고른다
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); g.goToNpc(g.world.map.town.npcs.find((n) => n.id === 'board')); });
    await page.waitForTimeout(100);
    check('이야기하던 중에 다른 주민을 고르면 창을 닫고 떠난다', (await talkingTo(page)) === null && (await heading(page)) === 'board');
    // 조이스틱으로 직접 움직인다
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: 150, y: 260 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: 200, y: 260 }] });
    await page.waitForTimeout(250);
    const stopped = await heading(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
    const a = (await state(page)).pos;
    await page.waitForTimeout(300);
    const b = (await state(page)).pos;
    check('조이스틱을 쓰면 자동 이동이 취소되고 다시 걷지 않는다', stopped === null && a.x === b.x && a.y === b.y && !(await page.evaluate(() => window.__game.scene.getScene('UI').goal.text.visible)));
    // 이름표를 눌러 취소
    await toGo(page, 24.5, 36);
    await choose('map-inn');
    await page.waitForTimeout(450);
    await page.touchscreen.tap(...(await uiSpot(page, 'goal.text')));
    await page.waitForTimeout(150);
    check('화면 위의 이름표를 누르면 취소된다', (await heading(page)) === null);
    // 가까우면 바로
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); const { pos } = g.world.map.town.npcs.find((n) => n.id === 'smith'); g.world.player.pos = { x: pos.x, y: pos.y + 1.6 }; });
    const near = (await state(page)).pos;
    await choose('map-smith');
    check('이미 가까우면 걷지 않고 바로 이야기한다', (await arrive(page, 'smith')) && JSON.stringify((await state(page)).pos) === JSON.stringify(near));
    // 가는 중에 가방을 열면 도착해도 창을 닫지 않고 기다린다
    await toGo(page, 24.5, 24);
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); g.goToNpc(g.world.map.town.npcs.find((n) => n.id === 'pedlar')); window.__game.scene.getScene('UI').menu.open('bag'); });
    await page.waitForFunction(() => window.__game.scene.getScene('Game').world.heading === null, null, { timeout: 15000 });
    await page.waitForTimeout(400);
    const waits = (await talkingTo(page)) === null && (await page.evaluate(() => window.__game.scene.getScene('UI').menu.isOpen));
    await page.evaluate(() => window.__game.scene.getScene('UI').menu.close());
    check('가방을 보는 동안 도착하면 가방을 닫은 뒤에 이야기한다', waits && (await arrive(page, 'pedlar')));
    // 길이 없을 때와 걷다가 막혔을 때
    await toGo(page, 24.5, 22);
    await page.evaluate(() => { const { map, player } = window.__game.scene.getScene('Game').world; const real = map.collision.isOpen.bind(map.collision); window.__real = real; const [cx, cy] = [Math.floor(player.pos.x), Math.floor(player.pos.y)]; map.collision.isOpen = (x, y) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== 2 && real(x, y); });
    await choose('map-station');
    await page.waitForTimeout(400);
    const none = await page.evaluate(() => ({ note: document.querySelector('#town-map [data-id="map-note"]').textContent, open: !!document.querySelector('#town-map.open'), to: window.__game.scene.getScene('Game').world.heading }));
    check('길이 없으면 걷지 않고 지도에서 알려 준다', none.note.includes('길이 없습니다') && none.open && none.to === null, JSON.stringify(none));
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.map.collision.isOpen = window.__real; });
    await page.locator('#town-map [data-id="map-close"]').tap();
    await choose('map-station');
    await page.waitForTimeout(700);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); const at = { ...world.player.pos }; world.map.collision.resolve = (p) => { Object.assign(p, at); }; });
    await page.waitForTimeout(3400);
    const stuck = await page.evaluate(() => ({ to: window.__game.scene.getScene('Game').world.heading, text: window.__game.scene.getScene('UI').message.text }));
    check('걷다가 막히면 제자리걸음을 멈추고 알린다', stuck.to === null && stuck.text.includes('막혀') && (await talkingTo(page)) === null, JSON.stringify(stuck));
    // 떠나면 남지 않는다
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); g.goToNpc(g.world.map.town.npcs[0]); void g.travel('forest'); });
    await travelled(page, false);
    check('사냥터로 떠나면 목적지가 남지 않는다', (await heading(page)) === null && !(await page.evaluate(() => window.__game.scene.getScene('UI').goal.text.visible)));
    // PC: 마우스로도 된다
    const pc = await open({ viewport: { width: 1366, height: 768 } });
    await toGo(pc, 24.5, 22);
    await pc.mouse.click(...(await uiSpot(pc, 'miniMap.pins.0.icon')));
    await pc.waitForTimeout(100);
    const opened = await pc.locator('#town-map.open').count();
    const still = await heading(pc);
    await pc.locator('#town-map [data-id="map-smith"]').hover();
    check('PC: 마우스를 올린 주민의 길이 밝아진다', (await pc.locator('#town-map [data-road].on').getAttribute('data-road')) === 'smith');
    await pc.locator('#town-map [data-id="pin-board"]').click();
    await pc.waitForTimeout(400);
    const to = (await heading(pc)) ?? (await talkingTo(pc));
    // 한 프레임 안에 여러 키가 몰려도 저마다 한 번씩만 듣는다
    await pc.evaluate(() => { const ui = window.__game.scene.getScene('UI'); window.__game.scene.getScene('Game').world.stay(); ui.talk.close(); });
    const burst = (keys) => pc.evaluate((list) => { for (const [key, code] of list) for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, keyCode: code, bubbles: true, cancelable: true })); const ui = window.__game.scene.getScene('UI'); return [ui.townMap.isOpen, ui.menu.isOpen]; }, keys);
    const map = await burst([['n', 78]]);
    await pc.waitForTimeout(100);
    const shut = await burst([['Escape', 27], ['n', 78]]);
    await pc.waitForTimeout(100);
    const bag = await burst([['Escape', 27], ['i', 73]]);
    check('빠르게 누른 단축키가 두 번 먹지 않는다', map[0] && shut[0] && !bag[0] && bag[1], JSON.stringify([map, shut, bag]));
    check('PC에서도 미니맵을 누르면 넓은 지도가 열리고, 거기에서 마우스로 고른 주민에게 간다', opened === 1 && still === null && to === 'board', JSON.stringify([opened, still, to]));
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
      await page.waitForSelector('#menu .forged.won', { timeout: SHOWN });
      check(`+${i} 강화에 성공한다`, (await level()) === i && (await text('forge-name')).startsWith(`+${i} `));
      await page.waitForTimeout(500);
    }
    const luck = (v) => page.evaluate((n) => { window.__game.scene.getScene('UI').menu.townViews.forge.host.town.rand = () => n; }, v);
    const held = () => page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return { gold: player.gold, iron: player.inventory.countOf('starIron'), bows: player.inventory.items.filter((i) => i.itemId === 'bow3').map((i) => i.enhancementLevel).join() }; });
    // +4부터는 한 번 더 묻는다
    const strike = async () => { await at('forge-go').tap(); await at('ok').tap(); };
    check('+4부터는 부서질 수 있다고 붉게 알린다', (await text('forge-note')).includes('부서져 사라집니다') && (await text('forge-step')).includes('70%'));
    const calmBag = await held();
    await at('forge-go').tap();
    check('+4를 누르면 바로 두드리지 않고 한 번 더 묻는다', (await text('forge-risk')).includes('영영 사라집니다') && !(await page.locator('#menu .forged.working').count()));
    await page.screenshot({ path: `${OUT}/forge-ask.png` });
    await fits('forge-ask');
    await at('cancel').tap();
    check('그만두면 아무것도 쓰지 않는다', JSON.stringify(await held()) === JSON.stringify(calmBag));
    await luck(0);
    for (let i = 4; i <= 7; i++) {
      await strike();
      await page.waitForSelector(`#menu .forged.won.${i === 7 ? 'great' : 'high'}`, { timeout: SHOWN });
      if (i === 5) await page.screenshot({ path: `${OUT}/forge-high.png` });
      check(`+${i} 강화에 성공하면 단계에 맞는 연출이 나온다`, (await level()) === i && (await text('forge-result')).includes(i === 7 ? '대성공' : '강화 성공'));
    }
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/forge-great.png` });
    check('+7은 최대 강화라고 알리고 강화 단추가 없다', (await text('forge-max')).includes('최대 강화') && !(await at('forge-go').count()) && await at('forge-full').isDisabled());
    await fits('forge-max');
    // 화면을 거치지 않고 규칙을 바로 불러도 막힌다
    const forced = await page.evaluate(async () => { const { player } = window.__game.scene.getScene('Game').world; const b = player.inventory.items.find((i) => i.itemId === 'bow3'); return (await window.__game.scene.getScene('UI').menu.townViews.forge.host.town.forge(b.uid, 7)).result; });
    check('화면을 거치지 않고 +8을 시도해도 되지 않는다', forced === 'max' && (await level()) === 7);
    // 예전에 더 높이 강화한 장비
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.level = 300; player.inventory.items.find((i) => i.itemId === 'bow3').enhancementLevel = 10; player.refreshStats(); });
    await show('smith');
    await at('forge-bow3').tap();
    check('+10 장비는 그대로 보이고, 더 올릴 수 없지만 계속 쓸 수 있다고 알린다', (await text('forge-name')).startsWith('+10 ') && (await text('forge-note')).includes('계속 쓸 수 있습니다') && !(await at('forge-go').count()));
    await page.screenshot({ path: `${OUT}/forge-old.png` });
    const wore = await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; const a = player.stats.attack; const ok = player.inventory.equip(player.inventory.items.find((i) => i.itemId === 'bow3').uid); player.refreshStats(); return { ok, lv: player.inventory.equipped.weapon.enhancementLevel, up: player.stats.attack > a }; });
    check('+10 장비를 입으면 단계와 능력치가 그대로 쓰인다', wore.ok && wore.lv === 10 && wore.up, JSON.stringify(wore));
    // 차고 있는 장비가 부서진다
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.inventory.equipped.weapon.enhancementLevel = 5; player.refreshStats(); });
    await show('smith');
    await at('forge-bow3').tap();
    const [rich, power] = [await held(), await page.evaluate(() => window.__game.scene.getScene('Game').world.player.stats.attack)];
    await luck(0.99);
    await strike();
    check('두드리는 동안에는 결과가 새지 않는다', (await text('forge-name')).startsWith('+5 '));
    await page.waitForSelector('#menu .forged.broken', { timeout: SHOWN });
    await page.screenshot({ path: `${OUT}/forge-break-now.png` });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/forge-break.png` });
    const poor = await held();
    const after = await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return { weapon: player.inventory.equipped.weapon, attack: player.stats.attack }; });
    check('실패하면 장비가 부서져 사라지고 능력치와 재료도 줄어든다', after.weapon === null && after.attack < power && poor.bows === '' && poor.gold < rich.gold && poor.iron < rich.iron && (await text('forge-result')).includes('부서졌습니다'), JSON.stringify([after, rich, poor]));
    check('부서진 뒤에는 다른 장비가 저절로 골라지지 않아 이어 눌러도 강화되지 않는다', !(await at('forge-go').count()) && !(await page.locator('#forge-list .cell.on, [data-id="forge-list"] .cell.on').count()));
    await fits('forge-broken');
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
    check('회원에게는 공지 쓰기가 없고, 혼자 하는 게임에서는 랭킹이 막혀 있다', !(await at('board-write').count()) && (await at('board-rank').isDisabled()) !== shut);
    await fits('notice');
    if (shut) {
      // 시험판에서는 글을 올리고 나누는 묶음이 모두 안내로 바뀐다.
      for (const id of ['free', 'trade', 'rank']) { await at(`board-${id}`).tap(); check(`시험판의 ${id} 묶음에는 안내만 있고 글쓰기가 없다`, (await at('preview-note').count()) === 1 && !(await at('board-write').count())); }
    } else {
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
    }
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
    check('마을을 켜지 않은 빌드에는 마을 단추가 없다', !(await page.locator('[data-id="travel-town"], [data-id="open-world"]').count()));
    await page.keyboard.press('Escape');
    await page.keyboard.press('b');
    await page.waitForTimeout(150);
    check('마을을 켜지 않은 빌드에서는 팔도 지도가 열리지 않는다', !(await page.locator('#world-map.open').count()));
  }
  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('끝까지 실행한다', false, String(e).slice(0, 400));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
