/**
 * 여러 크기의 휴대폰과 태블릿에서 창을 모두 열어 보고, 단추가 화면 밖에 있거나 가려지거나 너무 작거나 글자가 넘치는 곳을 찾는다.
 * 사용법: npm run test:fit              모두
 *         node tests/e2e/fit.mjs 568x320   한 크기만(dist-preview가 있어야 한다)
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const SIZES = ['568x320', '640x360', '844x390', '915x412', '320x568', '360x740', '412x915', '768x1024', '1280x800'];
const part = process.argv[2];
if (!part) {
  const queue = [...SIZES];
  const bad = [];
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) if (await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', done))) bad.push(name);
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(bad.length ? `실패한 크기: ${bad.join(', ')}` : '모두 통과');
  process.exit(bad.length ? 1 : 0);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
const [width, height] = part.split('x').map(Number);
const phone = Math.min(width, height) < 480;
const port = 4320 + Math.max(0, SIZES.indexOf(part));
const server = await preview({ build: { outDir: 'dist-preview' }, preview: { port, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [fit ${part}] ${name}${!ok && detail ? `  (${detail})` : ''}`);
};
/** 손가락으로 누를 수 있다고 보는 가장 작은 변(px). 설정 창은 폭 320px에서 더 키울 자리가 없어 28px까지 본다 */
const LEAST = 32;

/** HTML로 그린 창에서 잘못된 곳 */
const inDom = (least) => {
  const out = [];
  const name = (e) => `${e.dataset.id ?? e.className ?? e.tagName} "${(e.innerText ?? '').replace(/\s+/g, ' ').slice(0, 16)}"`;
  const scroller = (e) => {
    for (let p = e.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/auto|scroll/.test(s.overflowY + s.overflowX) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p.getBoundingClientRect();
    }
    return null;
  };
  // 지도 위의 표시는 목록으로도 고를 수 있고, 준비 중인 단추는 눌리지 않는다.
  // 마을 지도의 목록은 아래에서 따로 잰다.
  const skip = '#town-map .list button, [data-id^="pin-"], [data-id^="door-"], [data-id^="area-"], [disabled], #rotate *';
  // 창 안에 확인 창이 떠 있으면 뒤쪽은 일부러 가린 것이므로 확인 창만 본다.
  const dialog = document.querySelector('#menu.open .dialog');
  for (const e of (dialog ?? document).querySelectorAll(dialog ? 'button, input' : '#game :is(button, input, select, textarea)')) {
    if (e.matches(skip) || (!e.offsetParent && getComputedStyle(e).position !== 'fixed') || getComputedStyle(e).visibility === 'hidden') continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const box = scroller(e);
    if (!box && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push(`화면 밖 ${name(e)}`);
    if (Math.min(r.width, r.height) < least) out.push(`작음 ${name(e)} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if ((!box || (x > box.left && x < box.right && y > box.top && y < box.bottom)) && x > 0 && y > 0 && x < innerWidth && y < innerHeight) {
      const top = document.elementFromPoint(x, y);
      if (top && !e.contains(top) && !top.contains(e)) out.push(`가려짐 ${name(e)} ← ${name(top)}`);
    }
    if (e.tagName !== 'BUTTON' || !e.innerText.trim() || e.matches('.cell')) continue;
    const range = document.createRange();
    range.selectNodeContents(e);
    const t = range.getBoundingClientRect();
    if (t.width > r.width + 1 || t.height > r.height + 2) out.push(`글자 넘침 ${name(e)} ${t.width.toFixed(0)}x${t.height.toFixed(0)} > ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
  }
  return [...new Set(out)];
};
/** 캔버스에 그린 HUD와 창에서 잘못된 곳. root를 주면 그 창만 본다 */
const inCanvas = ([root, least]) => {
  const ui = window.__game.scene.getScene('UI'), k = window.__game.canvas.getBoundingClientRect().width / ui.cameras.main.worldView.width, out = [];
  const shown = (o) => { for (let p = o; p; p = p.parentContainer) if (!p.visible || p.alpha < 0.05) return false; return true; };
  const walk = (list) => {
    for (const o of list) {
      if (!shown(o)) continue;
      if (o.list) walk(o.list);
      const b = o.getBounds?.();
      if (!b?.width) continue;
      const [l, t, r, m] = [b.x, b.y, b.right, b.bottom].map((v) => v * k);
      const what = `${o.text || o.name || o.texture?.key || o.type}`.slice(0, 20);
      if (o.type === 'Text' && o.text && (l < -1 || t < -1 || r > innerWidth + 1 || m > innerHeight + 1)) out.push(`글자가 화면 밖 ${what}`);
      if (root && o.input?.enabled && o.type !== 'Text' && r - l < innerWidth * 0.95 && (r - l < least || m - t < least)) out.push(`작음 ${what} ${(r - l).toFixed(0)}x${(m - t).toFixed(0)}`);
    }
  };
  walk(root ? [ui[root].box] : ui.children.list);
  return [...new Set(out)];
};

try {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/?debug`);
  await page.waitForSelector('#select .stage', { timeout: 40000 });
  if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
  const at = (id) => page.locator(`[data-id="${id}"]`);
  if (!(await at('name').count())) await at('new').tap();
  await at('class-swordsman').tap();
  await at('name').fill('화면점검손님열글자');
  await at('make').tap();
  await at('start').tap();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });
  const run = (code) => page.evaluate(`((ui, g) => { ${code} })(window.__game.scene.getScene('UI'), window.__game.scene.getScene('Game'))`);
  // 글자가 가장 길어지는 때를 본다.
  await run(`const p = g.world.player; p.level = 640; p.gold = 123456789; p.refreshStats(); for (const [id, n] of [['t5_sword_hero', 1], ['t6_ring_hero', 1], ['hpPotion', 50]]) p.inventory.add(id, n);`);
  await page.waitForTimeout(400);
  const look = async (name, open, close, root) => {
    await run(open);
    await page.waitForTimeout(110);
    const bad = [...await page.evaluate(inDom, LEAST), ...(root === undefined ? [] : await page.evaluate(inCanvas, [root, root === 'settings' ? 28 : LEAST]))];
    check(name, bad.length === 0, bad.slice(0, 5).join(' / '));
    if (bad.length) await page.screenshot({ path: `${OUT}/fit-${part}-${name.replace(/\W/g, '') || name}.png` });
    if (close) await run(close);
  };
  await look('마을의 HUD', '', '', null);
  for (const tab of ['character', 'skill', 'bag', 'zone', 'rank', 'forge', 'pedlar', 'board']) await look(`메뉴 ${tab}`, `ui.menu.open('${tab}');`, 'ui.menu.close();');
  for (const tab of ['equipment', 'book', 'goods', 'sell']) await look(`상점 ${tab}`, `ui.menu.openShop('${tab}');`, 'ui.menu.close();');
  await look('메뉴 안의 확인 창', `ui.menu.open('bag'); ui.menu.confirm('여러 개를 팔까요?', [], '모두 판매', () => undefined);`, 'ui.menu.close();');
  for (const id of await page.evaluate(() => window.__game.scene.getScene('Game').world.map.town.npcs.map((n) => n.id))) {
    await look(`대화 ${id}`, `const npc = g.world.map.town.npcs.find((v) => v.id === '${id}'); g.world.player.pos = { x: npc.pos.x, y: npc.pos.y + 1.2 }; g.talkTo(npc);`, 'ui.talk.close();');
  }
  await look('마을 지도', 'ui.townMap.open();', '');
  const rows = await page.locator('#town-map .list button').evaluateAll((all) => all.map((b) => { const [n, s] = [b.querySelector('b'), b.querySelector('small')].map((e) => e?.getBoundingClientRect()); return { h: b.getBoundingClientRect().height, apart: !s || n.bottom <= s.top + 1 }; }));
  check('마을 지도의 목록에서 이름과 부제가 겹치지 않고 줄마다 누를 만큼 높다', rows.length > 3 && rows.every((r) => r.apart && r.h >= (width > height && height >= 360 && phone ? 24 : LEAST)), JSON.stringify(rows.slice(0, 2)));
  const last = page.locator('#town-map .list button').last();
  await last.scrollIntoViewIfNeeded();
  check('목록의 마지막 주민까지 밀어서 누를 수 있다', await last.evaluate((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
  await run('ui.townMap.close();');
  await look('팔도 지도', 'ui.worldMap.open(true);', 'ui.worldMap.close();');
  for (const by of ['horse', 'boat']) await look(`지역 이동 ${by}`, `ui.routes.open('${by}');`, 'ui.routes.close();');
  await look('HUD 조절', 'ui.hudPanel.open();', 'ui.hudPanel.close();');
  await look('자동 물약', 'ui.potionPanel.open();', '', 'potionPanel');
  const tap = async (root, name) => {
    const p = await page.evaluate(([r, n]) => { const ui = window.__game.scene.getScene('UI'), m = ui[r].box.list.find((o) => o.name === n).getWorldTransformMatrix(), q = window.__game.canvas.getBoundingClientRect(), k = q.width / ui.cameras.main.worldView.width; return { x: q.x + m.tx * k, y: q.y + m.ty * k }; }, [root, name]);
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(150);
  };
  const potion = () => page.evaluate(() => window.__game.scene.getScene('Game').world.potions.config.mp.on);
  const was = await potion();
  await tap('potionPanel', 'potion-mp-on');
  check('커진 물약 창의 줄을 손가락으로 누르면 그 줄이 바뀐다', (await potion()) !== was);
  await run('ui.potionPanel.close();');
  await run('ui.settings.open();');
  const tabs = await page.evaluate(() => window.__game.scene.getScene('UI').settings.box.list.map((o) => o.name).filter((n) => /tab/.test(n)));
  await look('설정', '', '', 'settings');
  check('설정의 갈래를 찾는다', tabs.length >= 5, tabs.join());
  for (const t of tabs) { await tap('settings', t); await look(`설정 ${t}`, '', '', 'settings'); }
  await run('ui.settings.close();');
  await look('종료 확인', 'ui.exit.open();', 'ui.exit.close();');
  await look('펼친 메뉴 단추', 'ui.menuOpen = true; ui.layout();', 'ui.menuOpen = false; ui.layout();', null);
  await look('쓰러진 화면', 'ui.death.show(); ui.tweens.killAll(); ui.death.root.setAlpha(1);', 'ui.death.hide();', null);
  await run(`void g.travel('hellgate');`);
  await page.waitForFunction(() => !window.__game.scene.getScene('Game').traveling, null, { timeout: 30000 });
  await run('g.world.toggleAutoHunt(); g.world.summonBoss(g.world.zone.lord.type);');
  await page.waitForTimeout(900);
  await look('보스가 나온 사냥터의 HUD', '', '', null);
  // 창을 연 채로 돌려도 화면에 맞아야 한다.
  if (phone) {
    await run(`ui.menu.open('bag');`);
    await page.setViewportSize({ width: height, height: width });
    await page.waitForTimeout(500);
    if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
    await look('메뉴를 연 채 기기를 돌렸을 때', '', 'ui.menu.close();');
  }
  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) {
  check('끝까지 실행한다', false, String(e).slice(0, 300));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
