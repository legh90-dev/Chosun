/**
 * 온라인 게임의 전체 흐름을 브라우저로 확인한다. 서버는 진짜 PostgreSQL과 우리 규칙이고, Supabase 자체는 아니다.
 * 사용법: npm run test:online
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [online] ${name}${detail ? `  (${detail})` : ''}`);
};
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'chosun-online-'));
process.env.VITE_ONLINE_URL = 'http://127.0.0.1:25480';
process.env.VITE_ONLINE_KEY = 'test-public-key';
const db = await startDb(25434);
const http = await startHttp(db, 25480);
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25481, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const URL_ = 'http://127.0.0.1:25481/?debug';
const errors = [];
const { control } = http;
/** 화면 방향을 바꾸는 기능의 흉내. 'turn'은 되는 기기, 'refuse'는 거절하는 기기, 'none'은 아이폰처럼 기능이 없는 기기 */
const portrait = async (kind) => {
  const page = await (await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.exposeFunction('__turn', () => page.setViewportSize({ width: 915, height: 412 }));
  await page.addInitScript((k) => {
    ScreenOrientation.prototype.lock = k === 'none' ? undefined : async (to) => {
      window.__locked = [to, document.fullscreenElement?.id];
      if (k === 'refuse') throw new DOMException('no', 'NotSupportedError');
      await window.__turn();
    };
  }, kind);
  await page.goto(URL_);
  await page.locator('#login').waitFor({ state: 'attached', timeout: 40000 });
  return page;
};
const row = async (name) => (await db.pool.query('select * from public.characters where name = $1 and deleted_at is null', [name])).rows[0];
const device = async (options, hash = '') => {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL_ + hash);
  return page;
};
const at = (page, id) => page.locator(`[data-id="${id}"]`);
const fill = async (page, values) => {
  for (const [id, v] of Object.entries(values)) await at(page, `login-${id}`).fill(v);
  await at(page, 'login-ok').click();
};
const inGame = (page) => page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });
const player = (page) => page.evaluate(() => {
  const { player: p, zone } = window.__game.scene.getScene('Game').world;
  return { name: p.name, level: p.level, gold: p.gold, bag: p.inventory.items.length, points: { ...p.attributes }, zone: zone.id };
});
/** 서버 기록의 골드를 시험에 쓸 만큼으로 바꾼다. 기기가 아니라 DB에서 바꾸는 것이다 */
const fund = (name, gold) => db.pool.query(`update public.characters set gold = $2::bigint, state = state || jsonb_build_object('gold', $2::bigint) where name = $1`, [name, gold]);
/** 상점에서 HP 물약을 산다. 화면의 단추가 부르는 것과 같은 함수다 */
const buy = (page, count) => page.evaluate((n) => {
  const { world } = window.__game.scene.getScene('Game');
  const offer = world.shop.offers('goods').fixed.find((o) => o.itemId === 'hpPotion');
  return world.shop.buy(offer, n) === 'ok' ? offer.price * n : -1;
}, count);
const goldOf = async (name) => Number((await row(name)).gold);
const until = async (test, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await test()) return true;
  return false;
};
const PHONE = { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true };
const TABLET = { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true };

try {
  // --- 가입 ---
  const linked = await device(PHONE, '#invite=ABCD-EFGH-JKMN');
  await at(linked, 'login-again').waitFor({ timeout: 40000 });
  check('전에 보낸 초대 링크로 열어도 가입 화면이 나오고 코드는 묻지 않는다', (await linked.locator('#login input').count()) === 3);
  await linked.context().close();
  const phone = await device(PHONE);
  await at(phone, 'login-other').click({ timeout: 40000 });
  check('가입 화면은 아이디, 비밀번호, 비밀번호 확인만 묻고 누구나 가입할 수 있다고 알린다', (await phone.locator('#login input').evaluateAll((all) => all.map((i) => i.name).join())) === 'id,password,again' && (await phone.locator('#login').textContent()).includes('누구나') && !(await phone.locator('#login').textContent()).includes('초대'));
  check('검색에 나오지 않게 하는 표시가 있다', (await phone.locator('meta[name="robots"]').getAttribute('content')) === 'noindex, nofollow');
  await phone.screenshot({ path: `${OUT}/online-join-phone.png` });
  const visible = await phone.evaluate(() => {
    const s = document.querySelector('#login .stage');
    return [...document.querySelectorAll('#login input, #login button')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 40 && r.bottom <= innerHeight; }) && s.scrollWidth <= s.clientWidth + 1;
  });
  check('작은 휴대폰에서도 입력란과 단추가 화면을 넘치지 않고 누를 만큼 크다', visible);
  await fill(phone, { id: 'hong_gd', password: 'password1', again: 'password2' });
  check('비밀번호 확인이 다르면 알린다', (await at(phone, 'login-warn').textContent()).includes('다릅니다'));
  await db.pool.query(`with u as (insert into auth.users (email) values ('taken_id@players.chosun-rpg.invalid') returning id) insert into public.profiles (id, login_id) select id, 'taken_id' from u`);
  const signups = [];
  phone.on('request', (r) => r.url().includes('/functions/v1/signup') && r.method() === 'POST' && signups.push(r.url()));
  await fill(phone, { id: 'ab', again: 'password1' });
  check('아이디 규칙에 맞지 않으면 보내기 전에 알린다', (await at(phone, 'login-warn').textContent()).includes('4~16자') && signups.length === 0);
  await fill(phone, { id: 'taken_id' });
  check('안내에 동의하지 않으면 가입을 보내지 않는다', (await at(phone, 'login-warn').textContent()).includes('동의') && signups.length === 0);
  await at(phone, 'login-terms').click();
  check('이용 안내와 개인정보 안내를 읽을 수 있다', (await at(phone, 'terms').textContent()).includes('개인정보 안내'));
  await at(phone, 'terms-close').click();
  await at(phone, 'login-agree').click();
  await at(phone, 'login-ok').click();
  check('이미 있는 아이디는 알리고 다시 적게 한다', await until(async () => (await at(phone, 'login-warn').textContent()).includes('이미 쓰고')));
  await fill(phone, { id: 'hong_gd' });
  await phone.waitForSelector('#select .stage', { timeout: 20000 });
  check('가입하면 바로 캐릭터 화면으로 들어간다', (await phone.locator('#select .account').textContent()).includes('hong_gd'));

  // --- 가로로 시작하기 ---
  const turning = await portrait('turn');
  check('세로로 열면 안내와 가로로 시작하기 단추가 보인다', (await turning.locator('#rotate').isVisible()) && (await turning.locator('#rotate-start').isVisible()));
  await turning.screenshot({ path: `${OUT}/online-rotate.png` });
  await turning.locator('#rotate-start').tap();
  check('누르면 전체화면이 된 뒤 가로로 바뀌고 안내가 사라진다', await until(async () => !(await turning.locator('#rotate').isVisible())) && (await turning.evaluate(() => window.__locked.join())) === 'landscape,game');
  check('바뀐 뒤 로그인 화면과 게임 화면이 가로에 맞는다', await until(() => turning.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); const l = document.querySelector('[data-id="login-ok"]').getBoundingClientRect(); return Math.abs(c.width - innerWidth) < 2 && Math.abs(c.height - innerHeight) < 2 && l.width > 0 && l.right <= innerWidth; })));
  await turning.context().close();
  const refusing = await portrait('refuse');
  await refusing.locator('#rotate-start').tap();
  check('기기가 거절하면 전체화면을 나가고 돌려 달라는 안내만 남는다', await until(async () => !(await refusing.locator('#rotate-start').isVisible()) && (await refusing.locator('#rotate').isVisible()) && (await refusing.evaluate(() => !document.fullscreenElement && !!window.__locked))));
  await refusing.context().close();
  const iphone = await portrait('none');
  check('기능이 없는 기기에는 단추 없이 안내만 보인다', (await iphone.locator('#rotate').isVisible()) && !(await iphone.locator('#rotate-start').isVisible()));
  check('홈 화면에 추가하면 가로로 열리도록 알린다', await iphone.evaluate(async () => { const url = document.querySelector('link[rel=manifest]').href; const m = await (await fetch(url)).json(); const sizes = await Promise.all(m.icons.map(async (i) => { const b = await createImageBitmap(await (await fetch(new URL(i.src, url))).blob()); return `${b.width}x${b.height}` === i.sizes; })); return m.orientation === 'landscape' && m.display === 'fullscreen' && sizes.every(Boolean); }));
  await iphone.context().close();

  // --- 캐릭터 ---
  await at(phone, 'class-swordsman').click();
  await at(phone, 'name').fill('검은매');
  await at(phone, 'make').click();
  await at(phone, 'start').waitFor();
  await phone.screenshot({ path: `${OUT}/online-select-phone.png` });
  check('만든 캐릭터가 서버에 있다', (await row('검은매'))?.class_id === 'swordsman');
  check('기기에는 캐릭터 기록을 남기지 않는다', await phone.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('chosun-rpg-'))));
  await at(phone, 'start').click();
  await inGame(phone);
  check('서버가 진열한 상품이 보인다', await phone.evaluate(() => window.__game.scene.getScene('Game').world.shop.random.length > 0));
  check('온라인에서는 마을에서 시작한다', await phone.evaluate(() => window.__game.scene.getScene('Game').world.inTown));
  // 태블릿에서는 마을의 큰 미니맵이 상점 단추 옆까지 온다. 단추의 오른쪽 끝을 눌러도 지도가 아니라 상점이 열려야 한다.
  await phone.setViewportSize({ width: 1024, height: 768 });
  await phone.waitForTimeout(500);
  const edge = await phone.evaluate(() => { const ui = window.__game.scene.getScene('UI'); const b = ui.topButtons.map((o) => o.image).find((i) => i.name === 'uiMenuShop'); const box = window.__game.canvas.getBoundingClientRect(); const z = ui.cameras.main.zoom * box.width / window.__game.scale.width; return [box.left + (b.x + b.displayWidth * 0.45) * z, box.top + b.y * z]; });
  await phone.touchscreen.tap(...edge);
  check('마을에서도 상점 단추의 끝을 누르면 상점이 열린다', await until(() => phone.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return ui.menu.isOpen && !ui.townMap.isOpen; }), 4000));
  await phone.evaluate(() => { const ui = window.__game.scene.getScene('UI'); ui.menu.close(); ui.townMap.close(); });
  await phone.setViewportSize(PHONE.viewport);
  await phone.evaluate(() => void window.__game.scene.getScene('Game').travel('forest'));
  await phone.waitForFunction(() => { const g = window.__game.scene.getScene('Game'); return !g.world.inTown && !g.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, null, { timeout: 30000 });
  await phone.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.autoHunt.enabled) world.toggleAutoHunt(); });
  const hunted = await until(async () => { const { level, state } = await row('검은매'); return level > 1 || state.exp > 0; }, 75000);
  const { level, state } = await row('검은매');
  check('실제로 사냥하면 서버에 경험치가 쌓인다', hunted, `레벨 ${level}, 경험치 ${state.exp}, 처치 ${state.progress.forest.kills}`);
  check('정상 사냥에서 거절된 것이 없다', (await db.pool.query('select count(*)::int as n from private.play_rejects')).rows[0].n === 0);
  await fund('검은매', 100000);

  // --- 랭킹 ---
  const { rows: [{ id: rival }] } = await db.pool.query(`with u as (insert into auth.users (email) values ('rival_id@players.chosun-rpg.invalid') returning id) insert into public.profiles (id, login_id) select id, 'rival_id' from u returning id`);
  await db.pool.query(`insert into public.characters (owner, name, class_id, level, state) select $1, '맞수' || g, case when g % 2 = 0 then 'archer' else 'swordsman' end, 1000 - g, jsonb_build_object('exp', g) from generate_series(1, 60) g`, [rival]);
  const lines = (page) => page.locator('[data-id="rank-list"] .rank').allTextContents();
  const asked = [];
  phone.on('request', (r) => { if (r.url().endsWith('/rpc/ranking')) asked.push(r.postData()); });
  await phone.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (world.autoHunt.enabled) world.toggleAutoHunt(); window.__game.scene.getScene('UI').menu.open('bag'); });
  check('랭킹은 상점과 가방의 탭에 섞여 있지 않다', await at(phone, 'tab-shop').count() === 1 && await at(phone, 'tab-rank').count() === 0);
  await phone.evaluate(() => window.__game.scene.getScene('UI').menu.close());
  /** 위쪽 단추줄에서 이름으로 단추를 찾아 진짜로 누른다 */
  const topTap = async (page, key) => {
    // 휴대폰에서는 접힌 메뉴 단추를 먼저 눌러 편다
    const more = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); if (ui.topButtons[0].image.visible) return null; const b = ui.more.image; const box = window.__game.canvas.getBoundingClientRect(); const z = ui.cameras.main.zoom * (box.width / window.__game.scale.width); return [box.left + b.x * z, box.top + b.y * z]; });
    if (more) await page.touchscreen.tap(...more);
    // 느린 컴퓨터에서도 단추가 펴진 뒤에 누른다.
    await page.waitForFunction(() => window.__game.scene.getScene('UI').topButtons[0].image.visible, null, { timeout: 10000 });
    const at = await page.evaluate((k) => { const ui = window.__game.scene.getScene('UI'); const b = ui.topButtons.map((o) => o.image).find((i) => i.name === k); const box = window.__game.canvas.getBoundingClientRect(); const z = ui.cameras.main.zoom; const r = box.width / window.__game.scale.width; return { x: box.left + b.x * z * r, y: box.top + b.y * z * r }; }, key);
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForFunction(() => window.__game.scene.getScene('UI').menu.isOpen, null, { timeout: 10000 });
  };
  const sizes = [[667, 375], [844, 390], [1024, 768], [1280, 800], [1366, 1024], [740, 360]];
  const tight = [];
  for (const [width, height] of sizes) {
    await phone.setViewportSize({ width, height });
    await phone.waitForTimeout(500);
    tight.push(...await phone.evaluate((size) => {
      const ui = window.__game.scene.getScene('UI'), v = ui.cameras.main.worldView;
      // 휴대폰에서는 접힌 단추를 편 채로 본다
      ui.menuOpen = ui.more.image.visible;
      ui.layout();
      const bounds = (o) => o.getBounds();
      const buttons = ui.topButtons.map((o) => o.image);
      const others = ui.children.list.filter((o) => o.visible && o.alpha > 0 && o.displayWidth && o.displayWidth < v.width * 0.7 && o.text !== '' && !buttons.includes(o) && !/랭킹|사냥터|무공|인벤토리|상점|가이드/.test(o.text ?? ''));
      const hit = (p, q) => p.x < q.right && q.x < p.right && p.y < q.bottom && q.y < p.bottom;
      const bad = buttons.length === 6 && buttons.every((b) => b.visible) ? [] : [`${size} 단추 ${buttons.length}개`];
      for (const b of buttons) for (const o of [...others, ...buttons]) if (o !== b && hit(bounds(b), bounds(o))) bad.push(`${size} ${b.name}-${o.name || o.text || o.frame?.name || o.type}`);
      return bad;
    }, `${width}x${height}`));
    await phone.screenshot({ path: `${OUT}/online-top-${width}.png` });
    await phone.evaluate(() => { const ui = window.__game.scene.getScene('UI'); ui.menuOpen = false; ui.layout(); });
  }
  check('작은 휴대폰부터 태블릿까지 위쪽 단추 여섯 개가 다른 표시와 겹치지 않는다', tight.length === 0, tight.join(' '));
  // 쓰러지면 메뉴가 닫힌다. 랭킹을 보는 동안 몬스터에게 맞지 않게 마을에서 본다.
  await phone.evaluate(() => void window.__game.scene.getScene('Game').travel('cheongun'));
  await phone.waitForFunction(() => { const g = window.__game.scene.getScene('Game'); return g.world.inTown && !g.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, null, { timeout: 30000 });
  await topTap(phone, 'uiMenuRank');
  await phone.locator('[data-id="rank-list"] .rank').first().waitFor({ timeout: 10000 });
  const first = await lines(phone);
  check('랭킹은 레벨 순서로 순위, 직업, 이름, 레벨만 보여 준다', first.length === 50 && first[0] === '1검객맞수1Lv.999' && first[1] === '2궁수맞수2Lv.998', first.slice(0, 2).join(' / '));
  const medals = await phone.locator('[data-id="rank-list"] .rank .place').evaluateAll((all) => all.slice(0, 4).map((e) => getComputedStyle(e).backgroundColor));
  check('1위부터 3위까지 금, 은, 동으로 빛난다', medals.join() === 'rgb(255, 211, 77),rgb(213, 223, 234),rgb(224, 154, 92),rgba(0, 0, 0, 0)', medals.join());
  check('목록에 없어도 내 순위가 보인다', /^61검객검은매Lv\.\d+$/.test(await phone.locator('[data-id="rank-me"]').textContent()), await phone.locator('[data-id="rank-me"]').textContent());
  await phone.screenshot({ path: `${OUT}/online-rank-phone.png` });
  const fits = (page) => page.evaluate(() => { const stage = document.querySelector('#menu').getBoundingClientRect(); const seen = [...document.querySelectorAll('#menu button, [data-id="rank-list"], [data-id="rank-me"], [data-id="rank-page"]')].filter((e) => !e.closest('[data-id="rank-list"]') || e.dataset.id); return seen.every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= stage.left - 1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.top >= -1; }) && [...document.querySelectorAll('#menu .rank')].every((e) => e.scrollWidth <= e.clientWidth + 1); });
  check('작은 휴대폰 가로 화면에서도 넘치지 않는다', await fits(phone));
  await phone.locator('[data-id="rank-find"]').click();
  await phone.locator('[data-id="rank-list"] .rank.mine').waitFor({ timeout: 10000 });
  check('내 순위로 가면 내 줄이 표시된다', (await lines(phone)).length === 11 && (await phone.locator('[data-id="rank-page"]').textContent()).startsWith('51~61위'), await phone.locator('[data-id="rank-page"]').textContent());
  const count = asked.length;
  await phone.locator('[data-id="rank-prev"]').click();
  await at(phone, 'close').click();
  await topTap(phone, 'uiMenuRank');
  check('받아 둔 쪽은 서버에 다시 묻지 않는다', asked.length === count && (await lines(phone)).length === 50, `${asked.length}번`);
  await phone.locator('[data-id="rank-refresh"]').click();
  await db.pool.query(`update public.characters set level = 1000 where name = '맞수60'`);
  await phone.waitForTimeout(5200);
  await phone.locator('[data-id="rank-refresh"]').click();
  check('새로고침하면 바뀐 순위가 나온다', await until(async () => (await lines(phone))[0] === '1궁수맞수60Lv.1000'), (await lines(phone))[0]);
  await phone.route('**/rpc/ranking', (r) => r.abort());
  await phone.waitForTimeout(5200);
  await phone.locator('[data-id="rank-refresh"]').click();
  check('불러오지 못하면 알리고 게임은 이어진다', await until(async () => (await phone.locator('#menu').textContent()).includes('불러오지 못했습니다')) && !(await phone.locator('#online-lost').count()));
  await phone.unroute('**/rpc/ranking');
  await db.pool.query(`update public.profiles set role = 'admin' where id = $1`, [rival]);
  await phone.waitForTimeout(5200);
  await phone.locator('[data-id="rank-refresh"]').click();
  check('관리자 계정의 캐릭터는 랭킹에서 빠지고 뒤의 순위가 당겨진다', await until(async () => (await lines(phone)).length === 1 && /^1검객검은매/.test((await lines(phone))[0])), (await lines(phone)).join(' / '));
  await db.pool.query(`update public.profiles set role = 'player' where id = $1`, [rival]);
  await phone.evaluate(() => window.__game.scene.getScene('UI').menu.close());

  // --- 다른 기기 ---
  const tablet = await device(TABLET);
  await at(tablet, 'login-ok').waitFor({ timeout: 40000 });
  await tablet.screenshot({ path: `${OUT}/online-login-tablet.png` });
  await fill(tablet, { id: 'hong_gd', password: 'wrong-password' });
  check('비밀번호가 틀리면 들어갈 수 없다', await until(async () => (await at(tablet, 'login-warn').textContent()).includes('맞지 않습니다')));
  await fill(tablet, { password: 'password1' });
  await at(tablet, 'start').waitFor({ timeout: 20000 });
  await at(tablet, 'start').click();
  await inGame(tablet);
  const after = await player(tablet);
  check('다른 기기에서 같은 캐릭터를 이어서 한다', after.name === '검은매' && after.level >= level && after.gold >= 100000, JSON.stringify(after));
  await buy(phone, 1);
  check('앞의 기기는 다른 곳에서 접속했다고 알리고 멈춘다', await phone.waitForSelector('#online-lost', { timeout: 20000 }).then(() => true, () => false));
  await phone.screenshot({ path: `${OUT}/online-taken-phone.png` });
  check('앞의 기기가 새 기록을 덮지 못했다', (await goldOf('검은매')) >= 100000);

  // --- 골드와 장비 ---
  const had = await goldOf('검은매');
  const paid = await buy(tablet, 3);
  check('상점에서 사면 서버의 골드가 값만큼 준다', paid > 0 && (await until(async () => (await goldOf('검은매')) === had - paid)), `${paid}냥`);
  await tablet.evaluate(() => { const w = window.__game.scene.getScene('Game').world; w.player.gold = 1e9; w.player.level = 1000; });
  await buy(tablet, 99);
  await buy(tablet, 99);
  await tablet.evaluate(() => { const w = window.__game.scene.getScene('Game').world; for (let i = 0; i < 30; i++) w.shop.buy(w.shop.offers('goods').fixed.find((o) => o.itemId === 'hpPotion'), 99); });
  const fixed = await until(async () => { const p = await player(tablet); return p.level < 1000 && p.gold < 1e6; });
  await until(async () => (await player(tablet)).gold === (await goldOf('검은매')));
  check('기기에서 고친 골드와 레벨은 서버의 기록으로 되돌아간다', fixed && (await player(tablet)).gold === (await goldOf('검은매')) && (await goldOf('검은매')) >= 0, JSON.stringify(await player(tablet)));
  await tablet.screenshot({ path: `${OUT}/online-refused-tablet.png` });
  const worn = await tablet.evaluate(() => { const { player: p } = window.__game.scene.getScene('Game').world; return p.inventory.equipped.weapon?.itemId; });
  await tablet.evaluate(() => window.__game.scene.getScene('UI').menu.open('character'));
  await tablet.locator('#menu [data-id="takeoff"], [data-id="takeoff"]').first().click();
  check('화면에서 장비를 벗으면 서버에서도 벗는다', worn === 'longsword1' && (await until(async () => (await row('검은매')).state.equipped.weapon === null)));
  await tablet.evaluate(() => window.__game.scene.getScene('UI').menu.close());

  // --- 끊김 ---
  await fund('검은매', 50000);
  await tablet.evaluate(() => window.__game.scene.getScene('Game').leave());
  await at(tablet, 'start').waitFor({ timeout: 20000 });
  await at(tablet, 'start').click();
  await inGame(tablet);
  const base = await goldOf('검은매');
  control.down = true;
  const one = await buy(tablet, 1);
  check('연결이 끊기면 저장을 기다린다고 알린다', one > 0 && (await tablet.waitForSelector('#online-wait', { timeout: 30000 }).then(() => true, () => false)));
  const left = await tablet.evaluate(() => window.__game.scene.getScene('Game').leave());
  check('저장되지 않은 채로는 나가지 않는다', left === false && (await tablet.evaluate(() => window.__game.scene.isActive('Game'))));
  control.down = false;
  check('다시 이어지면 밀린 일이 한 번만 처리되고 알림이 사라진다', (await until(async () => (await goldOf('검은매')) === base - one, 60000)) && (await until(async () => (await tablet.locator('#online-wait').count()) === 0)));
  control.expireAll();
  await buy(tablet, 1);
  check('로그인 표가 끝나도 스스로 바꾸어 이어 간다', await until(async () => (await goldOf('검은매')) === base - one * 2, 20000));

  // --- 이용 한도(402) ---
  await until(async () => (await goldOf('검은매')) === base - one * 2);
  control.limited = 'play';
  const capped = await buy(tablet, 1);
  await tablet.waitForSelector('#online-wait', { timeout: 90000 }).catch(() => null);
  const said = await tablet.locator('#online-wait').textContent().catch(() => '');
  check('한도에 닿으면 게임을 끝내지 않고, 한도 때문이며 기록은 기기에 남아 있다고 알린다', capped > 0 && said.includes('이용 한도') && said.includes('이 기기에 남아') && !said.includes('연결이 끊겨') && (await tablet.locator('#online-lost').count()) === 0, said);
  await tablet.screenshot({ path: `${OUT}/online-limited-tablet.png` });
  // 화면을 새로 고쳐 다시 들어가려 해도 막힌 동안에는 기록을 버리지 않는다.
  await tablet.reload();
  await at(tablet, 'start').waitFor({ timeout: 40000 });
  await at(tablet, 'start').click();
  check('막힌 동안 들어가려 하면 한도 때문이라고 알리고 캐릭터 화면으로 돌아온다', await until(async () => (await tablet.locator('#select').textContent().catch(() => '')).includes('이용 한도'), 30000));
  control.limited = true;
  await tablet.reload();
  await at(tablet, 'login-ok').waitFor({ timeout: 40000 });
  check('모든 요청이 막히면 로그인 화면에서 한도 때문이라고 알린다', (await at(tablet, 'login-warn').textContent()).includes('이용 한도'));
  control.limited = false;
  await tablet.reload();
  await at(tablet, 'start').waitFor({ timeout: 40000 });
  await at(tablet, 'start').click();
  await inGame(tablet);
  check('풀린 뒤 들어가면 막힌 동안의 일이 한 번만 저장된다', (await goldOf('검은매')) === base - one * 3 && (await player(tablet)).gold === base - one * 3, `${await goldOf('검은매')} ${base - one * 3}`);

  // --- 나가기, 새로 고침, 로그아웃 ---
  await buy(tablet, 1);
  check('나갈 때는 저장이 끝난 뒤에 나간다', (await tablet.evaluate(() => window.__game.scene.getScene('Game').leave())) === true && (await goldOf('검은매')) === base - one * 4);
  await at(tablet, 'start').waitFor({ timeout: 20000 });
  await at(tablet, 'rename').click();
  await at(tablet, 'answer').fill('흰매');
  await at(tablet, 'dialog-ok').click();
  check('이름을 서버에서 바꾼다', await until(async () => (await at(tablet, 'picked-name').textContent()) === '흰매' && !!(await row('흰매'))));
  await at(tablet, 'start').click();
  await inGame(tablet);
  const last = await goldOf('흰매');
  await buy(tablet, 1);
  await tablet.evaluate(() => window.__game.scene.getScene('UI').monitor.toggle());
  check('성능 표시에 서버 응답 시간과 버전이 나온다', await until(async () => /서버 응답 +\d+ms +\(\d+번 중간 \d+ms.*\n버전 +\S+/.test((await tablet.locator('#perf').textContent()) ?? '')), await tablet.locator('#perf').textContent());
  await tablet.reload();
  await at(tablet, 'start').waitFor({ timeout: 40000 });
  check('새로 고쳐도 로그인이 이어지고, 닫는 순간의 기록까지 남는다', await until(async () => (await goldOf('흰매')) === last - one));
  // 새 판이 나온 뒤에도 켜 두었던 옛 화면
  await tablet.route(/functions\/v1\/play/, (r) => { const body = r.request().postDataJSON(); delete body.v; return r.continue({ postData: JSON.stringify(body) }); });
  await at(tablet, 'start').click();
  check('옛 화면으로 들어오면 새로 열라고 알리고 기록은 그대로다', await until(async () => (await tablet.locator('body').textContent()).includes('게임이 새로워졌습니다'), 20000) && (await goldOf('흰매')) === last - one);
  await tablet.screenshot({ path: `${OUT}/online-update.png` });
  await tablet.unroute(/functions\/v1\/play/);
  await tablet.reload();
  await at(tablet, 'delete').waitFor({ timeout: 40000 });
  await at(tablet, 'delete').click();
  await at(tablet, 'answer').fill('삭제');
  await at(tablet, 'dialog-ok').click();
  check('캐릭터를 지우면 목록이 빈다', await until(async () => (await tablet.locator('#select [data-id="start"]').count()) === 0 && !(await row('흰매'))));

  // --- 계정 공유 창고 ---
  const make = async (page, name, cls) => {
    await at(page, `class-${cls}`).click();
    await at(page, 'name').fill(name);
    await at(page, 'make').click();
    await at(page, 'start').waitFor({ timeout: 20000 });
  };
  const held = async (name, item) => (await row(name)).state.inventory.filter((i) => i.itemId === item).reduce((n, i) => n + i.count, 0);
  const stored = async (item) => (await db.pool.query('select coalesce(sum(count), 0)::int as n from private.storage_items where item_id = $1', [item])).rows[0].n;
  const note = (page) => page.locator('#menu .note').textContent();
  const small = await device(PHONE);
  await at(small, 'login-other').click({ timeout: 40000 });
  await at(small, 'login-agree').click();
  await fill(small, { id: 'chang_go', password: 'password1', again: 'password1' });
  await small.waitForSelector('#select .stage', { timeout: 20000 });
  await make(small, '창고활', 'archer');
  await at(small, 'start').click();
  await inGame(small);
  await small.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (world.autoHunt.enabled) world.toggleAutoHunt(); window.__game.scene.getScene('Game').leave(); });
  await at(small, 'start').waitFor({ timeout: 20000 });
  // 여러 종류를 가진 가방으로 시작한다. 기기가 아니라 DB에서 바꾸는 것이다
  const things = [['longsword1', 1], ['hide', 300], ['hpPotion', 40], ['book_muhyeong', 1]];
  await db.pool.query(`update public.characters set state = state || $1::jsonb where name = '창고활'`, [JSON.stringify({ nextUid: 100, inventory: things.map(([itemId, n], i) => ({ uid: i + 1, itemId, count: n, enhancementLevel: 0 })) })]);
  await at(small, 'start').click();
  await inGame(small);
  await small.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (world.autoHunt.enabled) world.toggleAutoHunt(); window.__game.scene.getScene('UI').menu.open('storage'); });
  check('창고 창에 이름과 보관한 칸, 빈칸이 보인다', await until(async () => (await at(small, 'store-count').textContent()) === '보관 0/100칸, 빈칸 100') && (await small.locator('.store-title b').textContent()) === '계정 공유 창고');
  await at(small, 'store-in').click();
  await at(small, 'store-hide').click();
  await at(small, 'store-go').click();
  await small.locator('#dialog [data-id="one"], [data-id="one"]').first().click();
  await at(small, 'plus-many').click();
  await small.screenshot({ path: `${OUT}/online-store-count-phone.png` });
  await at(small, 'ok').click();
  check('수량을 골라 넣으면 서버의 가방에서 창고로 옮겨진다', await until(async () => (await stored('hide')) === 11 && (await held('창고활', 'hide')) === 289), `${await stored('hide')}개`);
  check('옮긴 결과를 알려 준다', await until(async () => (await note(small)).includes('11개 창고에 넣었습니다')), await note(small));
  await at(small, 'store-longsword1').click();
  await at(small, 'store-many').click();
  for (const item of ['longsword1', 'book_muhyeong', 'hpPotion']) await at(small, `store-${item}`).click();
  await small.screenshot({ path: `${OUT}/online-store-many-phone.png` });
  const inside = await small.evaluate(() => { const m = document.querySelector('#menu').getBoundingClientRect(); return [...document.querySelectorAll('#menu > :not(.body) button, #menu .filters > *, #menu .info button')].filter((e) => e.offsetParent).every((e) => { const r = e.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 && r.bottom <= innerHeight + 1; }); });
  check('작은 휴대폰 가로 화면에서 창고의 단추가 넘치지 않는다', inside);
  await at(small, 'store-go').click();
  check('여러 칸을 한 번에 넣는다. 다른 직업의 무기도 들어간다', await until(async () => (await stored('longsword1')) === 1 && (await stored('book_muhyeong')) === 1 && (await stored('hpPotion')) === 40));
  // 서버는 처리했는데 답이 사라진 경우
  await at(small, 'store-end').click();
  let cut = 0;
  await small.route(/functions\/v1\/play/, async (r) => { if (r.request().postDataJSON().op !== 'storage' || cut++) return r.continue(); await r.fetch(); await r.abort(); });
  await at(small, 'store-hide').click();
  await at(small, 'store-go').click();
  await at(small, 'ok').click();
  check('답이 끊기면 같은 요청을 다시 물어 한 번만 옮긴다', await until(async () => cut > 1 && (await stored('hide')) === 300 && (await note(small)).includes('넣었습니다')) && (await held('창고활', 'hide')) === 0, `요청 ${cut}번`);
  await small.unroute(/functions\/v1\/play/);
  check('기기의 가방이 서버와 같다', await until(async () => (await player(small)).bag === (await row('창고활')).state.inventory.length));
  await small.evaluate(() => window.__game.scene.getScene('UI').menu.close());
  await small.evaluate(() => window.__game.scene.getScene('Game').leave());
  await at(small, 'start').waitFor({ timeout: 20000 });

  // 같은 계정의 다른 직업이 꺼낸다
  const wide = await device(TABLET);
  await at(wide, 'login-ok').waitFor({ timeout: 40000 });
  await fill(wide, { id: 'chang_go', password: 'password1' });
  await at(wide, 'start').waitFor({ timeout: 20000 });
  await at(wide, 'new').click();
  await make(wide, '창고검', 'swordsman');
  await at(wide, 'start').click();
  await inGame(wide);
  await wide.evaluate(() => window.__game.scene.getScene('UI').menu.open('storage'));
  await at(wide, 'store-book_muhyeong').click({ timeout: 10000 });
  await wide.screenshot({ path: `${OUT}/online-store-tablet.png` });
  const swords = await held('창고검', 'longsword1');
  await at(wide, 'store-go').click();
  await until(async () => (await held('창고검', 'book_muhyeong')) === 1);
  await at(wide, 'store-longsword1').click();
  await at(wide, 'store-go').click();
  check('사냥하는 동안에도 다른 캐릭터가 넣은 비법서와 검을 꺼낸다', await until(async () => (await held('창고검', 'book_muhyeong')) === 1 && (await held('창고검', 'longsword1')) === swords + 1 && (await stored('longsword1')) === 0));
  await at(wide, 'store-search').fill('가죽');
  check('이름으로 찾는다', (await wide.locator('[data-id="store-list"] .cell').count()) === 1);
  await at(wide, 'store-search').fill('');
  await at(wide, 'store-type').selectOption('consumable');
  check('종류로 고른다', await until(async () => (await wide.locator('[data-id="store-list"] .cell').count()) === 1));
  await at(wide, 'store-type').selectOption('');
  await at(wide, 'store-order').selectOption('recentOut');
  await wide.locator('[data-id="store-list"] .cell').nth(1).waitFor({ timeout: 5000 });
  check('정렬을 바꿀 수 있다', (await wide.locator('[data-id="store-list"] .cell').count()) === 2);
  // 연결이 아예 끊긴 경우
  await wide.route(/functions\/v1\/play/, (r) => r.abort());
  await at(wide, 'store-hide').click();
  await at(wide, 'store-go').click();
  await at(wide, 'ok').click();
  check('연결이 끊겨 있으면 알리고 다시 불러오게 한다', await until(async () => (await at(wide, 'store-retry').count()) === 1, 20000) && (await stored('hide')) === 300);
  await wide.unroute(/functions\/v1\/play/);
  await at(wide, 'store-retry').click();
  check('다시 불러오면 이어서 쓸 수 있다', await until(async () => (await at(wide, 'store-retry').count()) === 0));
  check('창고를 쓰는 동안 거절되거나 어긋난 기록이 없다', (await db.pool.query(`select count(*)::int as n from private.play_rejects r join public.characters c on c.id = r.character_id where c.name like '창고%'`)).rows[0].n === 0, JSON.stringify((await db.pool.query(`select why, detail from private.play_rejects r join public.characters c on c.id = r.character_id where c.name like '창고%'`)).rows));
  const heads = await wide.evaluate(() => { const b = [...document.querySelectorAll('#menu header button')].map((e) => e.getBoundingClientRect()); return b.every((r) => r.height >= 40) && b.at(-1).right <= innerWidth + 1; });
  check('탭이 일곱 개여도 머리줄이 넘치지 않는다', heads);
  await wide.context().close();
  await small.context().close();

  await at(tablet, 'sign-out').click();
  await at(tablet, 'login-ok').waitFor({ timeout: 40000 });
  check('로그아웃하면 로그인 화면으로 돌아가고, 기기에 로그인 정보가 없다', await tablet.evaluate(() => localStorage.getItem('chosun-online-session') === null));
  check('브라우저 오류가 없다', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('끝까지 실행된다', false, String(e).slice(0, 600));
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/online-stuck-${i}.png` }).catch(() => undefined);
} finally {
  await browser.close();
  await web.close();
  await http.stop();
  await db.stop();
  rmSync(dist, { recursive: true, force: true });
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
