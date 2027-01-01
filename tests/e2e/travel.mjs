/**
 * 사냥터에서 미니맵을 눌러 팔도 지도로 바로 떠나 본다(인터넷 없는 시험용 빌드 dist-town).
 * 사용법: npm run test:travel-map            전체
 *         node tests/e2e/travel.mjs flow     한 묶음만
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const PARTS = ['flow', 'same', 'auto', 'fail', '568x320', '844x390', '390x844', '800x1280', '1280x800', '1366x768'];
const part = process.argv[2];
if (!part) {
  const queue = [...PARTS];
  const bad = [];
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) if (await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', done))) bad.push(name);
  };
  await Promise.all([worker(), worker(), worker()]);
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
const port = 4400 + PARTS.indexOf(part);
const server = await preview({ build: { outDir: 'dist-town' }, preview: { port, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const M = '#world-map';

async function open(width, height, touch = true, gold = 5000) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${port}/?debug`);
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  await page.waitForSelector('#select .stage', { timeout: 30000 });
  if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
  if (!(await at('name').count())) await at('new').click();
  await at('class-archer').click();
  await at('name').fill('길손');
  await at('make').click();
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.evaluate((g) => { const s = window.__game.scene.getScene('Game'); s.world.player.gold = g; void s.travel('forest'); }, gold);
  await landed(page, 'forest');
  return page;
}
const landed = (page, zone) => page.waitForFunction((z) => { const s = window.__game.scene.getScene('Game'); return !s.world.inTown && s.world.zone.id === z && !s.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, zone, { timeout: 30000 });
const now = (page) => page.evaluate(() => {
  const s = window.__game.scene.getScene('Game');
  const { world } = s;
  const saved = JSON.parse(localStorage.getItem(`chosun-rpg-char-${JSON.parse(localStorage.getItem('chosun-rpg-roster')).last}`));
  return { zone: world.zone.id, gold: world.player.gold, savedGold: saved.gold, savedZone: saved.zone, auto: world.autoHunt.enabled, paused: s.paused, traveling: s.traveling, curtain: window.__game.scene.getScene('UI').curtain.visible, monsters: world.monsters.length };
});
const press = async (page, touch, loc) => (touch ? loc.tap() : loc.click());
const mapSpot = (page) => page.evaluate(() => {
  const ui = window.__game.scene.getScene('UI');
  const { zoom } = ui.miniMap;
  const m = zoom.getWorldTransformMatrix();
  const cam = ui.cameras.main;
  const g = window.__game;
  const k = g.canvas.clientWidth / g.canvas.width;
  const box = g.canvas.getBoundingClientRect();
  return [box.left + m.tx * cam.zoom * k, box.top + m.ty * cam.zoom * k];
});
const openMap = async (page, touch = true) => {
  const spot = await mapSpot(page);
  await (touch ? page.touchscreen.tap(...spot) : page.mouse.click(...spot));
  await page.waitForSelector(`${M}.open`, { timeout: 5000 });
};
const at = (page, id) => page.locator(`${M} [data-id="${id}"]`);

try {
  if (part === 'flow') {
    const page = await open(1280, 800);
    await openMap(page);
    const text = await page.locator(`${M} .sheet`).innerText();
    check('미니맵을 누르면 지금 있는 고장이 골라진 팔도 지도가 열리고 가진 골드가 보인다', text.includes('경기도') && text.includes('지금 있는 곳') && text.includes('가진 골드 5,000냥'));
    await at(page, 'area-gyeongsang').tap();
    const info = await page.locator(`${M} .info`).innerText();
    check('고른 고장에 권장 레벨, 주요 몬스터, 보스, 이동 비용이 보인다', ['권장 레벨 501~600', '이동 비용 1,000냥', '보통'].every((t) => info.includes(t)) && /준보스/.test(info) && info.includes('침략군 적장'), info.replace(/\s+/g, ' ').slice(0, 260));
    await page.screenshot({ path: `${OUT}/travel-01-map.png` });
    await at(page, 'go-coast').tap();
    const ask = await at(page, 'ride-ask').innerText();
    check('떠나기 전에 비용과 남는 골드, 레벨이 모자라다는 것을 알려 준다', ['1,000냥', '4,000냥', '떠날까요', '낮은'].every((t) => ask.includes(t)), ask.replace(/\s+/g, ' '));
    await page.screenshot({ path: `${OUT}/travel-02-ask.png` });
    await at(page, 'ride-no').tap();
    check('취소하면 지도로 돌아오고 아무것도 바뀌지 않는다', !(await at(page, 'ride-ask').count()) && (await now(page)).gold === 5000);
    await at(page, 'go-coast').tap();
    await page.evaluate(() => window.__game.scene.getScene('UI').goBack());
    check('뒤로가기는 묻는 창부터 닫는다', !(await at(page, 'ride-ask').count()) && (await page.locator(`${M}.open`).count()) === 1);
    await at(page, 'go-coast').tap();
    // 같은 순간에 여러 번 눌러도 한 번만 떠난다.
    await page.evaluate(() => { const b = document.querySelector('#world-map [data-id="ride-yes"]'); for (let i = 0; i < 6; i++) b.click(); });
    await landed(page, 'coast');
    await page.waitForTimeout(600);
    const s = await now(page);
    check('여러 번 눌러도 삯은 한 번만 나가고 저장된 기록도 같다', s.gold === 4000 && s.savedGold === 4000 && s.savedZone === 'coast' && !s.curtain && !s.paused, JSON.stringify(s));
    check('도착한 곳의 이름과 몬스터로 바뀐다', s.monsters > 0 && (await page.evaluate(() => window.__game.scene.getScene('UI').zoneName.text)) === '왜구와 해안의 침략자');
    await openMap(page);
    await at(page, 'area-jeju').tap();
    check('잠긴 곳은 떠날 단추와 비용이 없다', !(await page.locator(`${M} [data-id^="go-"]`).count()) && !(await page.locator(`${M} .fare`).count()));
    await at(page, 'area-gyeonggi').tap();
    check('마을은 비용 없이 돌아간다', (await at(page, 'fare-cheongun').innerText()) === '비용 없음');
    await at(page, 'go-cheongun').tap();
    await page.waitForFunction(() => { const g = window.__game.scene.getScene('Game'); return g.world.inTown && !g.traveling; }, null, { timeout: 30000 });
    check('마을로 돌아가도 골드가 줄지 않는다', (await now(page)).gold === 4000);
    await page.evaluate(() => window.__game.scene.getScene('UI').worldMap.open());
    await at(page, 'area-gyeongsang').tap();
    check('마을 안에서 편 지도는 전과 같이 보기만 하고 역참을 알려 준다', !(await page.locator(`${M} [data-id^="go-"]`).count()) && (await at(page, 'world-hint').innerText()).includes('역참'));
  }
  if (part === 'same') {
    // 메뉴, 역참, 나루가 지도와 같은 값을 받고, 마을로 가는 길과 떠나온 곳으로 돌아가는 길은 값이 없다
    const page = await open(1280, 800);
    const menu = (id) => page.locator(`#menu [data-id="${id}"]`);
    const route = (id) => page.locator(`#route-panel [data-id="${id}"]`);
    const town = async (id) => { await page.evaluate((t) => void window.__game.scene.getScene('Game').travel(t), id); await page.waitForFunction((t) => { const g = window.__game.scene.getScene('Game'); return g.world.map.town?.id === t && !g.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, id, { timeout: 30000 }); };
    // 떠날 때마다 어느 화면에서 떠났다고 알리는지 적어 둔다
    await page.evaluate(() => { const s = window.__game.scene.getScene('Game'), ride = s.ride.bind(s); window.ways = []; s.ride = (to, price, by) => { window.ways.push(`${by}:${to}`); return ride(to, price, by); }; });
    const zones = () => page.evaluate(() => window.__game.scene.getScene('UI').menu.open('zone'));
    await zones();
    await menu('zone-coast').tap();
    check('사냥터 메뉴에 지도와 같은 값이 보인다', (await menu('travel-fare').innerText()).includes('이동 비용 1,000냥 · 보통'), await menu('travel-fare').innerText());
    await menu('travel').tap();
    await page.screenshot({ path: `${OUT}/travel-04-menu.png` });
    await menu('cancel').tap();
    check('메뉴에서 취소하면 그대로다', (await now(page)).gold === 5000 && (await now(page)).zone === 'forest');
    await menu('travel').tap();
    await page.evaluate(() => { const b = document.querySelector('#menu [data-id="ok"]'); for (let i = 0; i < 6; i++) b.click(); });
    await landed(page, 'coast');
    check('메뉴에서 떠나도 값은 한 번만 나간다', (await now(page)).gold === 4000, JSON.stringify(await now(page)));
    await town('cheongun');
    check('마을로 돌아가는 것은 값이 없다', (await now(page)).gold === 4000);
    await zones();
    await menu('zone-coast').tap();
    check('떠나온 사냥터로 돌아가는 것은 값이 없다고 적혀 있다', (await menu('travel-fare').innerText()).startsWith('비용 없음') && (await menu('travel').innerText()).includes('돌아가기'));
    await menu('travel').tap();
    await landed(page, 'coast');
    check('돌아가도 골드가 줄지 않는다', (await now(page)).gold === 4000);
    await town('cheongun');
    await page.evaluate(() => window.__game.scene.getScene('UI').worldMap.open(true));
    await at(page, 'area-jeolla').tap();
    check('역참의 지도도 값을 보인다', (await at(page, 'fare-field').innerText()).includes('이동 비용 150냥') && (await at(page, 'go-field').innerText()) === '말 타고 가기', await at(page, 'fare-field').innerText());
    await at(page, 'go-field').tap();
    await at(page, 'ride-yes').tap();
    await landed(page, 'field');
    check('역참에서 떠나도 값을 낸다', (await now(page)).gold === 3850);
    await town('jongno');
    for (const [by, to, left] of [['boat', 'stronghold', 3400], ['horse', 'valley', 3200]]) {
      await page.evaluate((b) => window.__game.scene.getScene('UI').routes.open(b), by);
      await route(`route-go-${to}`).tap();
      if (by === 'boat') {
        await page.screenshot({ path: `${OUT}/travel-05-route.png` });
        await page.evaluate(() => window.__game.scene.getScene('UI').goBack());
        check('나루에서 뒤로가기는 묻는 창부터 닫는다', (await route('ride-ask').count()) === 0 && (await page.evaluate(() => window.__game.scene.getScene('UI').routes.isOpen)));
        await route(`route-go-${to}`).tap();
      }
      await route('ride-yes').tap();
      await landed(page, to);
      check(`${by}: 떠나면 지도와 같은 값을 낸다`, (await now(page)).gold === left, `${(await now(page)).gold}`);
      await town('jongno');
    }
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold = 10; window.__game.scene.getScene('UI').routes.open('horse'); });
    check('모자라면 역참의 단추도 잠긴다', await route('route-go-wraithvale').isDisabled());
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); g.world.player.gold = 5000; window.__game.scene.getScene('UI').routes.close(); void g.travel('valley'); });
    await landed(page, 'valley');
    await openMap(page);
    await at(page, 'area-gyeongsang').tap();
    await at(page, 'go-coast').tap();
    await at(page, 'ride-yes').tap();
    await landed(page, 'coast');
    const ways = (await page.evaluate(() => window.ways)).filter((w) => !w.startsWith('menu') || w === 'menu:coast');
    check('사냥터 메뉴, 역참, 나루, 팔도 지도가 저마다의 수단을 알린다', [...new Set(ways)].join() === 'menu:coast,station:field,ferry:stronghold,station:valley,map:coast', ways.join());
  }
  if (part === 'auto') {
    const page = await open(1280, 800, true, 1e6);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); Object.defineProperty(world.player, 'vulnerable', { get: () => false }); world.toggleAutoHunt(); });
    await page.waitForTimeout(6000);
    const before = await now(page);
    await openMap(page);
    await at(page, 'area-jeolla').tap();
    await at(page, 'go-field').tap();
    await at(page, 'ride-yes').tap();
    await landed(page, 'field');
    const after = await now(page);
    check('자동사냥 중에 떠나도 줍던 것을 챙기고 삯만 나간다', after.gold >= before.gold - 300 && after.zone === 'field', `${before.gold}→${after.gold}`);
    await page.waitForTimeout(6000);
    const r = await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); const a = world.autoHunt; return { on: a.enabled, state: a.state, far: Math.hypot(a.anchor.x - world.map.playerStart.x, a.anchor.y - world.map.playerStart.y) }; });
    check('자동사냥은 새 사냥터에서 이어지고 기준점은 도착한 곳이다', r.on && r.state !== 'off' && r.far < 1, JSON.stringify(r));
  }
  if (part === 'fail') {
    const page = await open(1280, 800, true, 999);
    await openMap(page);
    await at(page, 'area-gyeongsang').tap();
    check('골드가 모자라면 단추가 눌리지 않고 얼마가 모자란지 알려 준다', (await at(page, 'go-coast').isDisabled()) && (await at(page, 'fare-coast').innerText()).includes('1냥 모자람') && (await at(page, 'go-coast').innerText()) === '골드 부족');
    await page.screenshot({ path: `${OUT}/travel-03-short.png` });
    await at(page, 'world-close').tap();
    const forced = await page.evaluate(async () => { const s = window.__game.scene.getScene('Game'); return [await s.ride('coast', 1000), await s.ride('coast', 0), await s.ride('forest', 0)]; });
    await page.waitForTimeout(600);
    let s = await now(page);
    check('화면을 거치지 않고 떠나려 해도 규칙이 막고 골드는 그대로다', forced.join() === 'gold,changed,same' && s.zone === 'forest' && s.gold === 999 && !s.traveling && !s.curtain, `${forced} ${JSON.stringify(s)}`);
    const offline = await page.evaluate(async () => { const g = window.__game.scene.getScene('Game'); g.world.player.gold = 5000; const { services } = g; Object.defineProperty(g, 'services', { configurable: true, get: () => ({ ride: () => Promise.reject(new Error('끊김')) }) }); const r = await g.ride('coast', 1000); Object.defineProperty(g, 'services', { configurable: true, get: () => services }); return r; });
    await page.waitForTimeout(600);
    s = await now(page);
    check('서버에 닿지 않으면 있던 곳에서 이어 가고 골드도 그대로다', offline === 'offline' && s.zone === 'forest' && s.gold === 5000 && !s.traveling && !s.curtain && s.monsters > 0, JSON.stringify(s));
    const again = await page.evaluate(() => window.__game.scene.getScene('Game').ride('coast', 1000));
    await landed(page, 'coast');
    check('그 뒤에 다시 떠날 수 있다', again === 'ok' && (await now(page)).gold === 4000);
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.invulnerable = 0; player.hp = 0; });
    await page.waitForTimeout(1200);
    await page.touchscreen.tap(...(await mapSpot(page)));
    await page.waitForTimeout(300);
    const dead = await page.evaluate(() => window.__game.scene.getScene('Game').ride('field', 300));
    check('쓰러져 있을 때는 지도가 열리지 않고 떠날 수도 없다', !(await page.locator(`${M}.open`).count()) && dead === 'dead' && (await now(page)).gold === 4000, dead);
    // 삯을 물어보는 동안에는 게임이 멈춰 있어 그사이에 쓰러질 수 없다
    const held = await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game'), { player } = g.world, { services } = g;
      player.hp = player.maxHp; player.gold = 4000;
      let answer;
      Object.defineProperty(g, 'services', { configurable: true, get: () => ({ ride: () => new Promise((r) => { answer = r; }) }) });
      const asked = g.ride('field', 300);
      await new Promise((r) => { const t = setInterval(() => { if (answer) { clearInterval(t); r(); } }, 20); });
      const { update } = g.world;
      let ticks = 0;
      g.world.update = (...a) => { ticks++; return update.apply(g.world, a); };
      await new Promise((r) => setTimeout(r, 1500));
      const second = await g.ride('forest', 60);
      answer({ result: 'offline' });
      await asked;
      g.world.update = update;
      Object.defineProperty(g, 'services', { configurable: true, get: () => services });
      return { ticks, second, alive: player.alive };
    });
    check('삯을 낼지 서버에 묻는 동안에는 게임이 멈춰 쓰러지지 않고, 또 떠날 수도 없다', held.ticks === 0 && held.second === 'busy' && held.alive, JSON.stringify(held));
  }
  if (/^\d/.test(part)) {
    const [w, hh] = part.split('x').map(Number);
    const touch = part !== '1366x768';
    const page = await open(w, hh, touch);
    await openMap(page, touch);
    await press(page, touch, at(page, 'area-gyeongsang'));
    await at(page, 'go-coast').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/travel-${part}-map.png` });
    const big = async (id) => { const b = await at(page, id).boundingBox(); return b && b.height >= 40 && b.width >= 40 && b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 1 && b.y + b.height <= hh + 1; };
    check('이동하기 단추가 화면 안에 있고 누르기에 넉넉하다', await big('go-coast'));
    await press(page, touch, at(page, 'go-coast'));
    await page.screenshot({ path: `${OUT}/travel-${part}-ask.png` });
    await at(page, 'ride-yes').scrollIntoViewIfNeeded();
    check('확인 창의 두 단추도 화면 안에 있다', (await big('ride-yes')) && (await big('ride-no')));
    await press(page, touch, at(page, 'ride-yes'));
    await landed(page, 'coast');
    check('그 크기에서도 떠난다', (await now(page)).gold === 4000);
  }
  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('시험을 끝까지 마쳤다', false, String(e.stack).slice(0, 700));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
