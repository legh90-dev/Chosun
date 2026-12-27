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

const PARTS = ['pc', 'npcs', 'touch', 'journey', 'off', 'market'];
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
