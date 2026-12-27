/**
 * 실제 브라우저로 (1) 상황마다의 서버 호출 수와 (2) 여러 방식으로 끝낼 때 잃는 사냥 기록을 잰다. 임시 PostgreSQL만 쓴다.
 * 사용법: node --experimental-strip-types --no-warnings tests/measure/kill.mjs [상황의 낱말]
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
Object.assign(process.env, { VITE_ONLINE_URL: 'http://127.0.0.1:25370', VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const dist = mkdtempSync(join(tmpdir(), 'chosun-kill-'));
const db = await startDb(25445);
const servers = [];
/** 사람마다 서버를 따로 띄우면 호출과 단절을 따로 다룰 수 있다. 주소는 하나로 빌드하고 길만 바꾼다 */
for (let i = 0; i < 4; i++) servers.push(await startHttp(db, 25370 + i));
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25377, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
/** 이 낱말이 든 상황만 잰다 */
const ONLY = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const names = ['상황손님', '강제손님', '정상손님', '단절손님'];

async function user(i, level) {
  const { control } = servers[i];
  const context = await browser.newContext({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });
  // 빌드에 박힌 주소를 이 사람의 서버로 바꾼다.
  await context.addInitScript((port) => { const f = window.fetch; window.fetch = (u, o) => f(String(u).replace(':25370/', `:${port}/`), o); }, 25370 + i);
  const open = async () => {
    const page = await context.newPage();
    page.on('dialog', (d) => d.accept());
    await page.goto('http://127.0.0.1:25377/?debug');
    return page;
  };
  const at = (page, id) => page.locator(`[data-id="${id}"]`);
  const enter = async (page) => {
    await page.waitForSelector('#select .stage', { timeout: 60000 });
    await at(page, 'start').tap();
    await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 60000 });
  };
  const row = async () => (await db.pool.query('select level, gold::int, state from public.characters where name = $1', [names[i]])).rows[0];
  let page = await open();
  await at(page, 'login-other').tap({ timeout: 60000 });
  for (const [k, v] of Object.entries({ id: `kill_user${i}`, password: 'password1', again: 'password1' })) await at(page, `login-${k}`).fill(v);
  await at(page, 'login-agree').tap();
  control.calls.length = 0;
  await at(page, 'login-ok').tap();
  await page.waitForSelector('#select .stage', { timeout: 60000 });
  const joined = [...control.calls];
  await at(page, 'class-archer').tap();
  await at(page, 'name').fill(names[i]);
  control.calls.length = 0;
  await at(page, 'make').tap();
  await at(page, 'start').waitFor();
  const made = [...control.calls];
  // 약한 캐릭터는 금방 쓰러지므로 레벨과 능력치를 올려 둔다. 서버의 기록을 바꾸는 것이다.
  await db.pool.query(`update public.characters set level = $2, gold = 1000000, rev = rev + 1, state = state || jsonb_build_object('level', $2::int, 'gold', 1000000, 'attributes', jsonb_build_object('str', $2::int, 'agi', $2::int, 'vit', $2::int, 'kill', 0, 'qi', 0, 'wis', 0) ) where name = $1`, [names[i], level]);
  return { i, control, context, open, at, enter, row, joined, made, first: page };
}
const kills = (state) => Object.values(state.progress).reduce((n, z) => n + z.kills, 0);
const local = (page) => page.evaluate(() => { const { world, online } = window.__game.scene.getScene('Game'); const p = world.player, l = online.link; return { level: p.level, exp: p.exp, gold: p.gold, items: p.inventory.items.reduce((n, s) => n + s.count, 0), kills: Object.values(world.progress).reduce((n, z) => n + z.kills, 0), waiting: l.queue.length, sinceSent: (Date.now() - l.lastSent) / 1000, zone: world.zone?.id ?? null }; });
const hunt = (page, zone = 'forest') => page.evaluate(async (z) => { const g = window.__game.scene.getScene('Game'); if (g.world.zone?.id !== z || g.world.inTown) await g.travel(z); g.world.potions.config.hp.on = true; if (!g.world.autoHunt.enabled) g.world.toggleAutoHunt(); }, zone);

const report = [];
const one = async (u, how) => {
  const page = u.first ?? await u.open();
  u.first = null;
  if (await page.locator('#select .stage').count()) await page.reload();
  await u.enter(page);
  await hunt(page);
  await wait(14000 + Math.random() * 20000);
  if (how.startsWith('단절')) { u.control.down = true; await wait(how.includes('130') ? 130000 : 40000); }
  const last = await local(page);
  if (how === '강제 종료' || how === '단절 40초 뒤 강제 종료' || how === '단절 130초 뒤 강제 종료') {
    const cdp = await u.context.newCDPSession(page);
    void cdp.send('Page.crash').catch(() => undefined);
    await wait(500);
  } else if (how === '다른 주소로 이동') await page.goto('about:blank');
  else if (how === '탭 닫기') await page.close({ runBeforeUnload: true });
  else if (how === '앱 전환 뒤 강제 종료') {
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await wait(600);
    void (await u.context.newCDPSession(page)).send('Page.crash').catch(() => undefined);
  } else if (how === '저장하고 종료') {
    await page.evaluate(() => window.__game.scene.getScene('UI').goBack());
    await u.at(page, 'exit-save').tap();
    await u.at(page, 'farewell').waitFor({ timeout: 20000 });
  } else if (how === '단절 40초 뒤 복구') { u.control.down = false; await wait(25000); Object.assign(last, await local(page)); await page.goto('about:blank'); }
  await wait(3000);
  u.control.down = false;
  const { state, gold } = await u.row();
  await page.close().catch(() => undefined);
  const r = { how, lostKills: last.kills - kills(state), lostGold: last.gold - gold, lostExp: last.level === state.level ? last.exp - state.exp : `${last.level}/${state.level}`, lostItems: last.items - state.inventory.reduce((n, s) => n + s.count, 0), kills: last.kills, sinceSent: +last.sinceSent.toFixed(1), waiting: last.waiting };
  report.push(r);
  console.log(JSON.stringify(r));
};

/** 상황마다 25초 동안의 호출. 자동사냥을 끈 채로 잰다 */
async function situations(u) {
  const page = u.first;
  await page.reload();
  await page.waitForSelector('#select .stage');
  const { calls } = u.control;
  const say = (name, extra = '') => { const by = {}; for (const c of calls) by[c] = (by[c] ?? 0) + 1; console.log(JSON.stringify({ situation: name, calls: calls.length, by, extra })); calls.length = 0; };
  console.log(JSON.stringify({ situation: '가입+로그인', by: u.joined }), JSON.stringify({ situation: '캐릭터 만들기', by: u.made }));
  await page.reload(); calls.length = 0; await page.waitForSelector('#select .stage'); await wait(3000); say('새로 고침(로그인 유지)');
  await u.enter(page); await wait(25000); say('캐릭터 선택하고 들어가기(25초)');
  await wait(60000); say('마을에서 가만히 60초');
  const act = async (name, code, sec = 25) => {
    if (ONLY && !name.includes(ONLY)) return; const extra = await page.evaluate(`(async (g, ui) => { ${code} })(window.__game.scene.getScene('Game'), window.__game.scene.getScene('UI'))`); await wait(sec * 1000); say(name, extra); };
  await act('물약 1번 사기', `return g.world.shop.buy(g.world.shop.offers('goods').fixed[0], 1)`);
  await act('물약 5번 이어 사기', `for (let i = 0; i < 5; i++) { g.world.shop.buy(g.world.shop.offers('goods').fixed[0], 1); await new Promise((r) => setTimeout(r, 1000)); }`);
  await act('팔기 1번', `const s = g.world.player.inventory.items.find((x) => /Potion/.test(x.itemId)); return g.world.shop.sell(s.uid, 1)`);
  await act('사냥터로 이동 1번', `await g.travel('field')`);
  await act('사냥터 이동 5번', `for (const z of ['forest', 'field', 'forest', 'field', 'forest']) { await g.travel(z); await new Promise((r) => setTimeout(r, 2000)); }`);
  await act('사냥 켜고 60초', `await g.travel('forest'); g.world.potions.config.hp.on = true; if (!g.world.autoHunt.enabled) g.world.toggleAutoHunt(); return g.world.progress.forest.kills`, 60);
  await act('사냥 60초 더', `return g.world.progress.forest.kills`, 60);
  await act('사냥 멈춤', `g.world.toggleAutoHunt(); return g.world.progress.forest.kills`, 25);
  if (ONLY) return;
  // 레벨업 직전으로 두고 한 마리만 잡게 한다.
  await db.pool.query(`update public.characters set level = 1, rev = rev + 1, state = state || jsonb_build_object('level', 1, 'exp', 0) where name = $1`, [names[u.i]]);
  await page.goto('about:blank'); await wait(1500);
  await page.goto('http://127.0.0.1:25377/?debug'); await u.enter(page); await wait(3000); calls.length = 0;
  await act('레벨업이 잦은 초반 사냥 60초', `const from = g.world.player.level; await g.travel('forest'); if (!g.world.autoHunt.enabled) g.world.toggleAutoHunt(); await new Promise((r) => setTimeout(r, 60000)); return [from, g.world.player.level]`, 0);
  await act('랭킹 보기', `ui.menu.open('rank'); await new Promise((r) => setTimeout(r, 2000)); ui.menu.close(); if (g.world.autoHunt.enabled) g.world.toggleAutoHunt();`, 3);
  await wait(20000); calls.length = 0;
  await page.evaluate(() => window.__game.scene.getScene('UI').goBack()); await u.at(page, 'exit-save').tap(); await u.at(page, 'farewell').waitFor(); say('저장하고 종료');
  await u.at(page, 'start').tap(); await page.waitForFunction(() => window.__game?.scene.isActive('UI')); await wait(5000); say('다시 들어가기(5초)');
  await page.close();
}
const run = async (u, list) => { for (const how of list) await one(u, how).catch((e) => console.log(JSON.stringify({ how, error: String(e).slice(0, 300) }))); };
const many = (how, n) => Array(n).fill(how);
try {
  const u = [];
  for (let i = 0; i < 4; i++) u.push(await user(i, 40));
  await Promise.all([
    situations(u[0]).catch((e) => console.log('situations', String(e).slice(0, 400))),
    ONLY || run(u[1], [...many('강제 종료', 12)]),
    ONLY || run(u[2], [...many('탭 닫기', 4), ...many('다른 주소로 이동', 4), ...many('저장하고 종료', 2), ...many('앱 전환 뒤 강제 종료', 3)]),
    ONLY || run(u[3], [...many('단절 40초 뒤 강제 종료', 3), ...many('단절 40초 뒤 복구', 3), '단절 130초 뒤 강제 종료']),
  ]);
  const { rows } = await db.pool.query('select why, count(*)::int as n from private.play_rejects group by 1');
  console.log(JSON.stringify({ rejects: rows }));
} finally {
  await browser.close();
  await web.close();
  for (const s of servers) await s.stop();
  await db.stop();
  rmSync(dist, { recursive: true, force: true });
}
process.exit(0);
