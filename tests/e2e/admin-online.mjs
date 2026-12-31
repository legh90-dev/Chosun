/**
 * 관리자 상점을 온라인 빌드와 시험용 서버로 관리자와 일반 회원이 함께 써 본다.
 * 서버는 이 컴퓨터에 띄운 PostgreSQL이며 운영 서버에는 연결하지 않는다.
 * 사용법: npm run test:admin-online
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  [admin-online] ${name}${detail ? `  (${detail})` : ''}`);
};
mkdirSync('test-output', { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'chosun-admin-'));
Object.assign(process.env, { VITE_ONLINE_URL: 'http://127.0.0.1:25496', VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const db = await startDb(25457);
const http = await startHttp(db, 25496);
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25497, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const until = async (test, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await test()) return true;
  return false;
};
const { pool } = db;
const row = async (name) => (await pool.query('select * from public.characters where name = $1', [name])).rows[0];
const count = async (table) => (await pool.query(`select count(*)::int as n from private.${table}`)).rows[0].n;

async function join_(login, name, cls) {
  const page = await (await browser.newContext({ viewport: { width: 1152, height: 720 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  const at = (id) => page.locator(`[data-id="${id}"]`);
  const start = async () => {
    await page.waitForSelector('#select .stage', { timeout: 40000 });
    if (await at('make').count()) {
      await at(`class-${cls}`).click();
      await at('name').fill(name);
      await at('make').click();
    }
    await at('start').click();
    await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });
  };
  await page.goto('http://127.0.0.1:25497/?debug');
  await at('login-other').click({ timeout: 40000 });
  for (const [k, v] of Object.entries({ id: login, password: 'password1', again: 'password1' })) await at(`login-${k}`).fill(v);
  await at('login-agree').click();
  await at('login-ok').click();
  await start();
  const reload = async () => { await page.reload(); await start(); };
  return { page, at, reload, name, text: (id) => at(id).first().innerText() };
}

try {
  const a = await join_('shop_admin', '운영궁수', 'archer');
  const b = await join_('shop_user', '손님검객', 'swordsman');
  const open = (p, tab = 'bag') => p.page.evaluate((t) => window.__game.scene.getScene('UI').menu.open(t), tab);
  await open(a);
  check('관리자가 되기 전에는 관리자 상점이 없다', (await a.at('tab-bag').count()) === 1 && !(await a.at('tab-admin').count()));
  await pool.query(`update public.profiles set role = 'admin' where login_id = 'shop_admin'`);
  await a.reload();
  await open(a);
  await a.at('tab-admin').tap({ timeout: 15000 });
  check('관리자에게만 관리자 상점이 보인다', (await a.text('tab-admin')) === '관리자 상점' && !(await a.at('tab-dev').count()));
  await open(b);
  check('일반 회원에게는 보이지 않고 열리지도 않는다', !(await b.at('tab-admin').count()) && (await b.page.evaluate(() => { const { menu } = window.__game.scene.getScene('UI'); menu.open('admin'); return menu.tab; })) === 'bag');
  // 화면을 고쳐 서버에 바로 요청한다.
  const forced = await b.page.evaluate(() => window.__game.scene.getScene('Game').online.link.grant('bow6', 1));
  check('일반 회원이 화면을 고쳐 요청해도 서버가 막고, 플레이는 이어진다', forced.result === 'denied' && !(await row('손님검객')).state.inventory.some((i) => i.itemId === 'bow6') && (await b.page.evaluate(() => !window.__game.scene.getScene('Game').online.link.dead)));

  // --- 찾아서 받기 ---
  const bag = async () => (await row('운영궁수')).state.inventory;
  const total = Number((await a.text('admin-count')).match(/\d+/)[0]);
  await a.at('admin-search').fill('운철');
  check('이름으로 찾는다', await until(async () => (await a.at('admin-starIron').count()) === 1 && Number((await a.text('admin-count')).match(/\d+/)[0]) < total), `${total}`);
  await a.at('admin-starIron').tap();
  await a.at('plus').tap();
  await a.at('plus').tap();
  await a.at('admin-take').tap();
  check('고른 수만큼 받고 화면과 서버가 같다', await until(async () => (await bag()).some((i) => i.itemId === 'starIron' && i.count === 3 && i.granted)) && await until(() => a.page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.countOf('starIron') === 3)));
  check('수량 단추의 글자가 넘치지 않는다', await a.page.evaluate(() => [...document.querySelectorAll('#menu .grant .row button')].every((e) => e.scrollWidth <= e.clientWidth)));
  await a.page.screenshot({ path: 'test-output/town-24-admin.png' });
  // 서버는 주었지만 답이 사라진 경우
  let cut = 0;
  await a.page.route(/functions\/v1\/play/, async (route) => {
    if (!cut && route.request().postDataJSON()?.op === 'grant') {
      cut++;
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await a.at('admin-search').fill('');
  await a.at('admin-slot').selectOption('weapon');
  await a.at('admin-bow3').tap();
  await a.at('admin-take').tap();
  const seen = () => a.page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.countOf('bow3'));
  check('답을 잃어 다시 보내도 한 번만 받는다', await until(async () => (await seen()) === 1) && cut === 1 && (await bag()).filter((i) => i.itemId === 'bow3').length === 1 && (await count('grant_log')) === 2);
  await a.page.unroute(/functions\/v1\/play/);

  // --- 팔기, 창고, 버리기 ---
  await a.at('tab-bag').tap();
  await a.at('bag-equipment').tap();
  await a.at('item-bow3').tap();
  check('가방에서 판매 대신 버리기가 보인다', !(await a.at('sell').count()) && (await a.at('discard').count()) === 1);
  await a.at('tab-shop').tap();
  await a.at('shop-sell').tap();
  await a.at('item-bow3').tap();
  check('상점의 판매 단추가 잠긴다', await a.at('sell').isDisabled());
  await a.at('tab-storage').tap();
  await a.at('store-in').tap();
  await a.at('store-bow3').tap({ timeout: 15000 });
  check('창고에 넣는 단추가 잠기고 까닭이 보인다', await a.at('store-go').isDisabled() && (await a.text('store-granted')).includes('지급품'));
  await a.at('store-many').tap();
  await a.at('store-all').tap();
  check('여러 칸 고르기의 전체 선택에도 들지 않는다', await a.page.evaluate(() => { const { menu } = window.__game.scene.getScene('UI'); const { items } = window.__game.scene.getScene('Game').world.player.inventory; const gifts = new Set(items.filter((i) => i.granted).map((i) => `${i.uid}`)); return gifts.size === 2 && [...menu.store.picked].every((k) => !gifts.has(k)); }));
  await a.at('tab-bag').tap();
  await a.at('bag-equipment').tap();
  await a.at('item-bow3').tap();
  await a.at('discard').tap();
  await a.at('ok').tap();
  check('버리면 화면과 서버의 가방에서 사라진다', (await seen()) === 0 && await a.page.evaluate(() => window.__game.scene.getScene('Game').online.link.flush()) && !(await bag()).some((i) => i.itemId === 'bow3'));

  // --- 레벨이 모자란 관리자의 신화 무기 ---
  const rejected = async () => (await count('play_rejects'));
  const calm = await rejected();
  for (const id of ['bow6', 'taejoBow']) {
    await a.at('tab-admin').tap();
    await a.at('admin-search').fill(id);
    await a.at(`admin-${id}`).tap({ timeout: 15000 });
    await a.at('admin-take').tap();
    await until(async () => (await bag()).some((i) => i.itemId === id));
  }
  await a.at('tab-bag').tap();
  await a.at('bag-equipment').tap();
  await a.at('item-bow6').tap();
  check('다른 무기는 관리자도 레벨이 모자라면 장착 단추가 잠긴다', await a.at('use').isDisabled() && (await a.at('level-note').count()) === 1);
  await a.at('item-taejoBow').tap();
  check('태조의 궁은 레벨과 상관없이 장착할 수 있다고 알린다', !(await a.at('use').isDisabled()) && (await a.text('level-free')).includes('레벨과 상관없이'));
  await a.page.screenshot({ path: 'test-output/town-26-admin-mythic.png' });
  await a.at('use').tap();
  const armed = () => a.page.evaluate(() => { const g = window.__game.scene.getScene('Game'); return g.weapon === 'taejoBow' && g.world.player.inventory.equipped.weapon?.itemId === 'taejoBow'; });
  const told = async () => { await a.page.evaluate(() => window.__game.scene.getScene('Game').online.link.flush()); const { state } = await row('운영궁수'); return state.equipped.weapon?.itemId === 'taejoBow' && state.level; };
  check('장착하면 화면과 서버가 같고 레벨은 그대로다', await until(armed) && (await until(told)) && (await told()) < 191 && (await rejected()) === calm, `레벨 ${await told()}, 거절 ${(await rejected()) - calm}`);
  await a.reload();
  check('다시 접속해도 차고 있다', await until(armed) && !!(await told()));
  await open(a);

  // --- 휴대폰 화면, 권한 거두기 ---
  for (const [name, size] of [['land', { width: 740, height: 360 }], ['tall', { width: 390, height: 844 }]]) {
    await a.page.setViewportSize(size);
    await a.page.waitForTimeout(400);
    if (await a.page.locator('#rotate-stay').isVisible()) await a.page.locator('#rotate-stay').tap();
    await open(a, 'admin');
    await a.page.waitForTimeout(300);
    const fits = await a.page.evaluate(() => ['tab-admin', 'admin-take', 'close'].every((id) => { const r = document.querySelector(`#menu [data-id="${id}"]`).getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width >= 30 && r.height >= 24 && r.x >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && e?.closest(`[data-id="${id}"]`); }));
    await a.page.screenshot({ path: `test-output/town-25-admin-${name}.png` });
    check(`휴대폰 ${name === 'land' ? '가로' : '세로'}에서 단추를 누를 수 있다`, fits);
  }
  await pool.query(`update public.profiles set role = 'player' where login_id = 'shop_admin'`);
  const kept = JSON.stringify(await bag());
  await a.at('admin-take').tap();
  check('권한을 거두면 열려 있던 화면에서도 받을 수 없다', await until(async () => (await a.page.locator('#menu .note').innerText()).includes('관리자 계정이 아니어서')) && JSON.stringify(await bag()) === kept);
  const { rows: rejects } = await pool.query('select why, count(*)::int as n from private.play_rejects group by why');
  check('막힌 시도 두 번 말고는 거절된 기록이 없다', JSON.stringify(rejects) === '[{"why":"denied","n":2}]', JSON.stringify(rejects));
  check('브라우저 오류가 없다', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('끝까지 실행한다', false, String(e).slice(0, 600));
} finally {
  await browser.close();
  await web.close();
  await http.stop();
  await db.stop();
  rmSync(dist, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
