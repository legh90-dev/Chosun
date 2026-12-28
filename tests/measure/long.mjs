/**
 * 진짜 브라우저로 오래 자동사냥하며 호출 수, 기록이 같은지, 메모리, 기기에 쌓인 보고를 잰다. 시간을 빨리 돌리지 않는다. 임시 PostgreSQL만 쓴다.
 * 사용법: node --experimental-strip-types --no-warnings tests/measure/long.mjs [분=240]
 */
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const minutes = Number(process.argv[2] ?? 240);
const PORT = 25350;
const dist = mkdtempSync(join(tmpdir(), 'chosun-long-'));
const tool = mkdtempSync(join(tmpdir(), 'chosun-long-tool-'));
await build({ configFile: false, logLevel: 'error', build: { outDir: tool, target: 'es2022', minify: false, copyPublicDir: false, lib: { entry: resolve('tests/measure/client.ts'), formats: ['es'], fileName: () => 'client.mjs' } } });
process.argv.length = 2;
const { strong } = await import(join(tool, 'client.mjs'));
const db = await startDb(25447);
Object.assign(process.env, { VITE_ONLINE_URL: `http://127.0.0.1:${PORT}`, VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25357, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** DB가 이름의 차례를 바꾸므로 차례를 맞춰 견준다 */
const sorted = (list) => JSON.stringify(list.map((o) => Object.entries(o).sort()).sort());
const say = (o) => console.log(JSON.stringify(o));

async function player(i, cls, level) {
  const http = await startHttp(db, PORT + i);
  const name = `오래손님${i}`;
  const context = await browser.newContext({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });
  await context.addInitScript((p) => { const f = window.fetch; window.fetch = (u, o) => f(String(u).replace(`:${p[0]}/`, `:${p[1]}/`), o); }, [PORT, PORT + i]);
  const page = await context.newPage();
  const tally = { errors: [], bytes: 0 };
  page.on('pageerror', (e) => tally.errors.push(String(e)));
  page.on('response', async (r) => { if (r.url().includes('/play') && r.request().method() === 'POST') tally.bytes += (await r.body().catch(() => '')).length; });
  const at = (id) => page.locator(`[data-id="${id}"]`);
  await page.goto('http://127.0.0.1:25357/?debug');
  await at('login-other').tap({ timeout: 60000 });
  for (const [k, v] of Object.entries({ id: `long_user${i}`, password: 'password1', again: 'password1' })) await at(`login-${k}`).fill(v);
  await at('login-agree').tap();
  await at('login-ok').tap();
  await at(`class-${cls}`).tap({ timeout: 60000 });
  await at('name').fill(name);
  await at('make').tap();
  await at('start').waitFor();
  await db.pool.query(`update public.characters set state = state || $2::jsonb, level = $3, gold = ($2::jsonb ->> 'gold')::bigint, rev = rev + 1 where name = $1`, [name, JSON.stringify(strong(cls, level)), level]);
  await page.reload();
  await at('start').tap();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 60000 });
  const hunt = (on) => page.evaluate(async (want) => {
    const g = window.__game.scene.getScene('Game');
    if (!g.world.player.alive) g.world.revivePlayer();
    if (want && g.world.inTown) await g.travel(g.world.previousZone ?? g.world.zone.id);
    if (g.world.autoHunt.enabled !== want) g.world.toggleAutoHunt();
  }, on);
  const state = () => page.evaluate(async () => {
    const { world, online } = window.__game.scene.getScene('Game');
    const p = world.player;
    const rows = await new Promise((ok, no) => { const ask = indexedDB.open('chosun-online'); ask.onerror = no; ask.onsuccess = () => { const g = ask.result.transaction('reports').objectStore('reports').getAll(); g.onsuccess = () => { ask.result.close(); ok(g.result); }; }; });
    return { level: p.level, exp: p.exp, gold: p.gold, items: p.inventory.items, kills: Object.values(world.progress).reduce((n, z) => n + z.kills + z.bossKills, 0), alive: p.alive, rows: rows.length, bytes: JSON.stringify(rows).length, refused: rows.filter((r) => r.status === 'refused').length, queue: online.link.queue.length };
  });
  const heap = async () => { const c = await context.newCDPSession(page); await c.send('HeapProfiler.collectGarbage'); const { usedSize } = await c.send('Runtime.getHeapUsage'); await c.detach(); return +(usedSize / 1048576).toFixed(1); };
  // 쓰러진 채로 멈춰 있지 않게 한다. 사람이 부활을 누르는 것과 같다.
  let deaths = 0, mostRows = 0, mostBytes = 0;
  const from = await state();
  return {
    name, tally, http, hunt,
    watch: async () => { const s = await state(); mostRows = Math.max(mostRows, s.rows); mostBytes = Math.max(mostBytes, s.bytes); if (!s.alive) deaths++; await hunt(true); },
    /** 사냥을 잠깐 멈추고 줍기를 마친 뒤 화면과 서버를 견준다 */
    compare: async (min) => {
      const calls = http.control.calls.filter((c) => c === 'play').length;
      await hunt(false);
      await wait(3000);
      // 저장하고 견주는 동안 게임 세계를 멈춘다. 그사이 더 잡으면 아직 보내지 않은 것이 생긴다.
      const saved = await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); const { sceneUpdate } = g.sys; g.sys.sceneUpdate = () => undefined; g.__go = () => { g.sys.sceneUpdate = sceneUpdate; }; return g.online.roster.flush(); });
      await wait(600);
      const s = await state();
      const { rows: [r] } = await db.pool.query('select level, gold::int, state from public.characters where name = $1', [name]);
      const { rows: [{ n: rejects }] } = await db.pool.query('select count(*)::int as n from private.play_rejects x join public.characters c on c.id = x.character_id where c.name = $1', [name]);
      const { rows: [{ n: logs, twice }] } = await db.pool.query('select count(*)::int as n, (count(*) - count(distinct (x.session, x.seq)))::int as twice from private.play_log x join public.characters c on c.id = x.character_id where c.name = $1', [name]);
      const kills = Object.values(r.state.progress).reduce((n, z) => n + z.kills + z.bossKills, 0);
      const same = { kills: kills === s.kills, level: r.level === s.level, exp: r.state.exp === s.exp, gold: r.gold === s.gold, items: sorted(r.state.inventory) === sorted(s.items) };
      say({ min, cls, from: level, level: s.level, kills: s.kills - from.kills, gold: s.gold, saved, same, ok: Object.values(same).every(Boolean), rejects, twice, logs, calls, perHour: +(calls / (min / 60)).toFixed(1), downKB: tally.bytes >> 10, heapMB: await heap(), mostRows, mostBytes, rowsNow: s.rows, refusedRows: s.refused, deaths, errors: tally.errors.length });
      await page.evaluate(() => window.__game.scene.getScene('Game').__go());
      await hunt(true);
    },
  };
}
const size = async () => (await db.pool.query(`select pg_total_relation_size('private.play_log')::int as log, count(*)::int as rows from private.play_log`)).rows[0];
const all = [await player(0, 'archer', 60), await player(1, 'swordsman', 300)];
for (const p of all) { await p.hunt(true); p.http.control.calls.length = 0; }
const began = Date.now();
const marks = [10, 30, 60, 120, 180, 240].filter((m) => m <= minutes);
if (!marks.includes(minutes)) marks.push(minutes);
for (const m of marks) {
  while (Date.now() - began < m * 60000) { await wait(Math.min(15000, Math.max(100, m * 60000 - (Date.now() - began)))); for (const p of all) await p.watch(); }
  for (const p of all) await p.compare(m);
  say({ min: m, ...(await size()) });
}
say({ done: true, why: (await db.pool.query('select why, detail from private.play_rejects limit 5')).rows, errors: all.flatMap((p) => p.tally.errors).slice(0, 5) });
await browser.close();
await web.close();
for (const p of all) await p.http.stop();
await db.stop();
process.exit(0);
