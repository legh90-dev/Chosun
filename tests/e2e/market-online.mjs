/**
 * 강화, 보따리상, 게시판을 온라인 빌드와 시험용 서버로 두 사람이 함께 써 본다.
 * 서버는 이 컴퓨터에 띄운 PostgreSQL이며 운영 서버에는 연결하지 않는다.
 * 사용법: npm run test:market-online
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  [market-online] ${name}${detail ? `  (${detail})` : ''}`);
};
mkdirSync('test-output', { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'chosun-market-'));
Object.assign(process.env, { VITE_ONLINE_URL: 'http://127.0.0.1:25494', VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const db = await startDb(25454);
/** 숫자를 넣으면 서버가 그 수를 뽑는다. 부서지는 일을 정해 두고 보기 위한 것이다 */
let luck = null;
const http = await startHttp(db, 25494, () => luck ?? Math.random());
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25495, host: '127.0.0.1', strictPort: true } });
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
  await page.goto('http://127.0.0.1:25495/?debug');
  await at('login-other').click({ timeout: 40000 });
  for (const [k, v] of Object.entries({ id: login, password: 'password1', again: 'password1' })) await at(`login-${k}`).fill(v);
  await at('login-agree').click();
  await at('login-ok').click();
  await start();
  const talk = async (id, n = 0) => {
    if (await page.locator('#menu.open').count()) await page.locator('#menu [data-id="close"]').click();
    await page.evaluate((npc) => { const { world } = window.__game.scene.getScene('Game'); const { pos } = world.map.town.npcs.find((v) => v.id === npc); world.player.pos = { x: pos.x, y: pos.y + 1.2 }; }, id);
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');
    await page.locator(`#town-dialog [data-id="talk-${n}"]`).click();
  };
  const reload = async () => { await page.reload(); await start(); };
  return { page, at, talk, reload, name, text: (id) => at(id).first().innerText() };
}

try {
  const a = await join_('forge_tester', '강화손님', 'archer');
  const b = await join_('board_tester', '글손님', 'swordsman');
  const give = (name, gold, items) => pool.query(`update public.characters set gold = $2::bigint, state = state || jsonb_build_object('gold', $2::bigint, 'inventory', $3::jsonb, 'nextUid', 500), rev = rev + 1 where name = $1`, [name, gold, JSON.stringify(items.map((i, n) => ({ uid: n + 100, count: 1, enhancementLevel: 0, ...i })))]);
  await give('강화손님', 2_000_000, [{ itemId: 'bow3' }, { itemId: 'starIron', count: 100 }, { itemId: 'hide', count: 20 }]);
  await give('글손님', 2_000_000, []);
  await a.reload();
  await b.reload();

  // --- 강화 ---
  await a.talk('smith');
  await a.at('forge-bow3').tap();
  await a.at('forge-go').tap();
  await a.page.waitForSelector('#menu .forged.won', { timeout: 15000 });
  const bow = async () => (await row('강화손님')).state.inventory.find((i) => i.itemId === 'bow3').enhancementLevel;
  check('강화 결과가 서버와 화면에서 같다', (await bow()) === 1 && (await a.text('forge-name')).startsWith('+1 ') && (await count('forge_log')) === 1);
  // 서버는 처리했지만 답이 사라진 경우
  let cut = 0;
  await a.page.route(/functions\/v1\/play/, async (route) => {
    if (!cut && route.request().postDataJSON()?.op === 'forge') {
      cut++;
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await a.at('forge-go').tap();
  await a.page.waitForFunction(() => document.querySelector('#menu [data-id="forge-name"]')?.textContent.startsWith('+2 '), null, { timeout: 20000 });
  const paid = (await pool.query('select sum(gold)::int as gold, sum(iron)::int as iron from private.forge_log')).rows[0];
  check('답을 잃어 다시 보내도 한 번만 강화하고 한 번만 받는다', cut === 1 && (await bow()) === 2 && (await count('forge_log')) === 2 && Number((await row('강화손님')).gold) === 2_000_000 - paid.gold && (await a.page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold)) === 2_000_000 - paid.gold,
    JSON.stringify([cut, await bow(), await count('forge_log'), paid, (await row('강화손님')).gold, await a.page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold)]));
  // 부서졌는데 그 답이 사라진 경우. 다시 물어 부서진 것을 알고, 화면과 서버의 가방이 같아진다
  await a.at('forge-go').tap();
  await a.page.waitForFunction(() => document.querySelector('#menu [data-id="forge-name"]')?.textContent.startsWith('+3 '), null, { timeout: 20000 });
  await a.page.waitForTimeout(300);
  const seen = () => a.page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return JSON.stringify([player.gold, player.inventory.items.map((i) => [i.uid, i.itemId, i.count, i.enhancementLevel]).sort((x, y) => x[0] - y[0])]); });
  const truth = async () => { const { state } = await row('강화손님'); return JSON.stringify([state.gold, state.inventory.map((i) => [i.uid, i.itemId, i.count, i.enhancementLevel]).sort((x, y) => x[0] - y[0])]); };
  cut = 0;
  luck = 0.99;
  await a.at('forge-go').tap();
  await a.at('ok').tap();
  await a.page.waitForSelector('#menu .forged.broken', { timeout: 20000 });
  luck = null;
  const { rows: [note] } = await pool.query('select * from private.forge_log where broken');
  check('부서진 답을 잃어도 다시 물어 알고, 화면과 서버의 가방과 골드가 같다', cut === 1 && (await count('forge_log')) === 4 && note?.from_level === 3 && (await seen()) === (await truth()) && !(await truth()).includes('bow3'), `${await seen()} ${await truth()}`);
  await a.page.screenshot({ path: 'test-output/town-20-forge.png' });
  await a.page.unroute(/functions\/v1\/play/);
  // 기기의 기록을 고쳐 +8을 시도한다. 서버는 저장된 단계만 본다
  await give('강화손님', 1_900_000, [{ itemId: 'bow3', enhancementLevel: 7 }, { itemId: 'armor3', enhancementLevel: 9 }, { itemId: 'starIron', count: 100 }, { itemId: 'hide', count: 20 }]);
  await a.reload();
  await a.talk('smith');
  await a.at('forge-bow3').tap();
  luck = 0;
  check('온라인에서도 +7은 최대 강화로 보이고 강화 단추가 없다', (await a.text('forge-max')).includes('최대 강화') && !(await a.at('forge-go').count()));
  const tricks = await a.page.evaluate(async () => {
    const { town } = window.__game.scene.getScene('UI').menu.townViews.forge.host;
    const { inventory } = window.__game.scene.getScene('Game').world.player;
    const [bow, armor] = ['bow3', 'armor3'].map((id) => inventory.items.find((i) => i.itemId === id));
    const out = [(await town.forge(bow.uid, 7)).result, (await town.forge(armor.uid, 9)).result];
    inventory.items.find((i) => i.itemId === 'bow3').enhancementLevel = 3;
    out.push((await town.forge(bow.uid, 3)).result);
    return out.join();
  });
  luck = null;
  check('화면을 거치지 않고 서버에 +8, +10을 요청하거나 단계를 속여도 막히고, 장비와 골드가 그대로다', tricks === 'max,max,changed' && (await truth()).includes('"bow3",1,7') && (await truth()).includes('"armor3",1,9') && (await seen()) === (await truth()) && (await count('forge_log')) === 4, `${tricks} ${await truth()}`);

  // --- 보따리상 ---
  await a.talk('pedlar');
  await b.talk('pedlar');
  for (const p of [a, b]) await p.page.waitForSelector('#menu [data-id="pedlar-list"] .entry', { timeout: 15000 });
  const goods = (p) => p.page.locator('#menu [data-id="pedlar-list"] .entry').allInnerTexts();
  check('두 사람이 같은 상품과 수량, 같은 입고 시각을 본다', JSON.stringify(await goods(a)) === JSON.stringify(await goods(b)) && (await a.text('pedlar-next')) === (await b.text('pedlar-next')) && (await count('pedlar_visits')) === 1);
  const buy = async (p, slot) => { await p.at(`pedlar-${slot}`).tap(); await p.at('pedlar-buy').tap(); await p.at('ok').tap(); };
  await buy(a, 1);
  check('산 사람의 재고가 바로 준다', await until(async () => (await a.text('pedlar-stock')).includes('39 / 40')) && (await a.text('pedlar-mine')).includes('1 / 10'));
  await b.at('pedlar-1').tap();
  check('다른 사람의 화면도 잠시 뒤에 저절로 줄어든다', await until(async () => (await b.text('pedlar-stock')).includes('39 / 40'), 25000) && (await b.text('pedlar-mine')).includes('0 / 10'));
  // 마지막 하나를 둘이 함께 산다.
  await pool.query('update private.pedlar_goods set sold = total - 1 where slot = 4');
  const { rows: [rare] } = await pool.query('select * from private.pedlar_goods where slot = 4');
  // 상품은 입고 때마다 무작위라 이미 가진 물건일 수 있다. 늘어난 수를 센다.
  const holding = async () => (await Promise.all(['강화손님', '글손님'].map(row))).map((r) => r.state.inventory.filter((i) => i.itemId === rare.item_id).reduce((n, i) => n + (i.quantity ?? 1), 0));
  const had = await holding();
  for (const p of [a, b]) { await p.at('pedlar-4').tap(); await p.at('pedlar-buy').tap(); }
  await Promise.all([a, b].map((p) => p.at('ok').tap()));
  check('마지막 하나를 함께 사면 한 사람만 산다', await until(async () => (await a.text('pedlar-stock')).includes('품절') && (await b.text('pedlar-stock')).includes('품절')) && (await count('pedlar_buys')) === 2);
  const got = (await holding()).map((n, i) => n - had[i]);
  check('물건은 한 사람의 가방에만 있다', got.toSorted().join() === '0,1', got.join());
  await a.page.screenshot({ path: 'test-output/town-21-pedlar.png' });
  await a.reload();
  await a.talk('pedlar');
  check('다시 접속해도 재고가 이어진다', await until(async () => (await a.at('pedlar-4').count()) > 0 && (await a.text('pedlar-4')).includes('품절')));

  // --- 게시판 ---
  await pool.query(`update public.profiles set role = 'admin' where login_id = 'board_tester'`);
  await b.reload();
  await b.talk('board');
  await b.at('board-write').tap({ timeout: 15000 });
  await b.at('post-title').fill('점검 안내');
  await b.at('post-body').fill('첫 줄\n둘째 줄');
  await b.at('post-pin').tap();
  await b.at('post-send').tap();
  await b.at('post-head').waitFor({ timeout: 15000 });
  await a.talk('board');
  check('관리자가 올린 중요 공지를 회원이 본다', await until(async () => (await a.at('post-head').count()) > 0 && (await a.text('post-head')).includes('점검 안내')) && (await a.text('post-by')).startsWith('운영자') && !(await a.at('board-write').count()) && !(await a.at('post-delete').count()));
  await a.at('board-free').tap();
  await a.at('board-write').tap();
  await a.at('post-title').fill('<b>태그</b>');
  await a.at('post-body').fill('<img src=x onerror="window.hacked=1">');
  await a.at('post-send').tap();
  await a.at('post-head').waitFor({ timeout: 15000 });
  check('태그를 적어도 글자로만 보인다', (await a.text('post-head')).includes('<b>태그</b>') && (await a.text('post-text')).includes('<img') && !(await a.page.evaluate(() => window.hacked)));
  await a.at('board-trade').tap();
  await a.at('board-write').tap();
  await a.at('sell-bow3').first().tap();
  await a.at('post-price').fill('77000');
  await a.at('post-send').tap();
  await a.at('post-item').waitFor({ timeout: 15000 });
  await b.at('board-trade').tap();
  await b.at('board-search').fill('각궁');
  const named = await a.page.evaluate(() => window.__game.scene.getScene('UI').menu.townViews.board.post.title);
  check('판매 글이 다른 사람에게 단계, 값과 함께 보인다', await until(async () => (await b.at('post-item').count()) > 0 && (await b.text('post-item')).includes('77,000냥')) && (await b.text('post-item')).includes('+7 ') && !(await b.at('post-sold').count()), named);
  await a.page.screenshot({ path: 'test-output/town-22-trade.png' });
  await b.at('post-delete').tap();
  await b.at('ok').tap();
  check('관리자가 남의 글을 지울 수 있다', await until(async () => (await pool.query(`select count(*)::int as n from private.posts where board = 'trade' and deleted_at is null`)).rows[0].n === 0));
  await a.at('board-rank').tap();
  await a.at('rank-class-archer').waitFor({ timeout: 15000 });
  check('게시판에서 랭킹을 보고, 관리자는 빠져 있다', await until(async () => (await a.page.locator('[data-id="rank-list"] .rank').count()) === 1) && (await a.text('rank-list')).includes('강화손님'));
  await a.at('rank-class-swordsman').tap();
  check('직업을 고르면 그 직업만 보인다', await until(async () => (await a.page.locator('[data-id="rank-list"] .rank').count()) === 0));
  await a.at('rank-class-archer').tap();
  check('궁수 랭킹에 나온다', await until(async () => (await a.page.locator('[data-id="rank-list"] .rank').count()) === 1));
  await a.page.screenshot({ path: 'test-output/town-23-rank.png' });
  check('서버가 거절하거나 어긋난 기록이 없다', (await count('play_rejects')) === 0);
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
