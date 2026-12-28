/**
 * 갑자기 끝나거나 끊겨도 사냥 기록이 남는지 진짜 브라우저와 진짜 IndexedDB로 확인한다. 서버는 임시 PostgreSQL과 우리 규칙이다.
 * 휴대폰과 태블릿은 크기와 손가락 입력만 흉내 낸 것이며 실기기가 아니다. 사용법: npm run test:outbox (8분쯤 걸린다)
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [outbox] ${name}${detail !== '' ? `  (${detail})` : ''}`);
};
const PORT = 25390, WEB = 25399;
Object.assign(process.env, { VITE_ONLINE_URL: `http://127.0.0.1:${PORT}`, VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const dist = mkdtempSync(join(tmpdir(), 'chosun-outbox-'));
const profile = mkdtempSync(join(tmpdir(), 'chosun-profile-'));
const db = await startDb(25446);
/** 사람마다 서버를 따로 띄워 단절을 따로 다룬다 */
const servers = [];
for (let i = 0; i < 4; i++) servers.push(await startHttp(db, PORT + i));
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: WEB, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const PHONE = { ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 };
const TABLET = { viewport: { width: 1152, height: 720 }, hasTouch: true, isMobile: true, userAgent: devices['Galaxy Tab S4 landscape'].userAgent };
const errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (test, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(200)) if (await test()) return true;
  return false;
};
const at = (page, id) => page.locator(`[data-id="${id}"]`);
const kills = (state) => Object.values(state.progress).reduce((n, z) => n + z.kills + z.bossKills, 0);

/** 빌드에 박힌 주소를 이 사람의 서버로 바꾼다 */
const aim = (context, i) => context.addInitScript((port) => { const f = window.fetch; window.fetch = (u, o) => f(String(u).replace(`:${port[0]}/`, `:${port[1]}/`), o); }, [PORT, PORT + i]);
const open = async (context) => {
  const page = await context.newPage();
  page.on('dialog', (d) => d.accept());
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${WEB}/?debug`);
  return page;
};
const start = async (page) => {
  await at(page, 'start').tap({ timeout: 60000 });
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 60000 });
};
const signIn = async (page, id) => {
  await at(page, 'login-id').fill(id, { timeout: 60000 });
  await at(page, 'login-password').fill('password1');
  await at(page, 'login-ok').tap();
};
const row = async (name) => (await db.pool.query('select id, level, gold::int, state from public.characters where name = $1', [name])).rows[0];
async function join_(context, id, name, page) {
  page ??= await open(context);
  await at(page, 'login-other').tap({ timeout: 60000 });
  for (const [k, v] of Object.entries({ id, password: 'password1', again: 'password1' })) await at(page, `login-${k}`).fill(v);
  await at(page, 'login-agree').tap();
  await at(page, 'login-ok').tap();
  await at(page, 'class-archer').tap({ timeout: 60000 });
  await at(page, 'name').fill(name);
  await at(page, 'make').tap();
  await at(page, 'start').waitFor();
  // 약한 캐릭터는 금방 쓰러지므로 서버의 기록에서 레벨과 능력치를 올려 둔다.
  await db.pool.query(`update public.characters set level = 40, gold = 1000000, rev = rev + 1, state = state || jsonb_build_object('level', 40, 'gold', 1000000, 'attributes', jsonb_build_object('str', 40, 'agi', 40, 'vit', 40, 'int', 0)) where name = $1`, [name]);
  await page.reload();
  return page;
}
const local = (page) => page.evaluate(() => {
  const { world, online } = window.__game.scene.getScene('Game');
  const p = world.player;
  const bag = {};
  for (const s of p.inventory.items) bag[s.itemId] = (bag[s.itemId] ?? 0) + s.count;
  return { level: p.level, exp: p.exp, gold: p.gold, bag, kills: Object.values(world.progress).reduce((n, z) => n + z.kills + z.bossKills, 0), waiting: online.link.queue.length, unsent: online.link.journal.peek().length, paused: online.paused };
});
const bagOf = (state) => { const bag = {}; for (const s of state.inventory) bag[s.itemId] = (bag[s.itemId] ?? 0) + s.count; return bag; };
const hunt = (page, on = true) => page.evaluate(async (want) => {
  const g = window.__game.scene.getScene('Game');
  if (want && g.world.inTown) await g.travel('forest');
  g.world.potions.config.hp.on = true;
  if (g.world.autoHunt.enabled !== want) g.world.toggleAutoHunt();
}, on);
/** 이 브라우저에 남은 기록 */
const rows = (page) => page.evaluate(() => new Promise((ok, no) => {
  const ask = indexedDB.open('chosun-online');
  ask.onerror = no;
  ask.onsuccess = () => { const get = ask.result.transaction('reports').objectStore('reports').getAll(); get.onsuccess = () => { ask.result.close(); ok(get.result); }; };
}));
/** 화면과 서버의 기록이 모두 같은지 */
const settled = async (page, name) => {
  await hunt(page, false);
  await wait(2500);
  // 저장이 끝난 바로 그 순간의 화면과 견준다. 그 뒤에 더 잡은 것은 아직 보내지 않은 것이 맞다.
  const saved = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game');
    // 저장을 기다리는 동안 게임 세계를 멈춘다.
    const { sceneUpdate } = g.sys;
    g.sys.sceneUpdate = () => undefined;
    g.__go = () => { g.sys.sceneUpdate = sceneUpdate; };
    return g.online.roster.flush();
  });
  const [mine, { level, gold, state }] = [await local(page), await row(name)];
  await page.evaluate(() => window.__game.scene.getScene('Game').__go());
  const same = saved && mine.unsent === 0 && mine.level === level && mine.exp === state.exp && mine.gold === gold && mine.kills === kills(state) && JSON.stringify(Object.entries(mine.bag).sort()) === JSON.stringify(Object.entries(bagOf(state)).sort());
  return { same, text: `화면 ${mine.kills}마리 ${mine.gold}냥, 서버 ${kills(state)}마리 ${gold}냥, 보내지 않은 일 ${mine.unsent}개` };
};
/** 0.2초마다 묶어 적으므로, 죽는 바로 그 순간의 처치는 남지 않을 수 있다 */
const SETTLE = 500;
const crash = async (context, page) => {
  await wait(SETTLE);
  void context.newCDPSession(page).then((c) => c.send('Page.crash')).catch(() => undefined);
  await wait(800);
  await page.close().catch(() => undefined);
};
const notice = (page) => page.evaluate(() => window.__game.scene.getScene('Game').online.rescued);

/** 갑자기 끝난 뒤 다시 들어와 잃은 것이 없는지 */
async function revived(context, name, last, label) {
  const { id, state: old } = await row(name);
  const before = kills(old);
  const { rows: [{ session, seq }] } = await db.pool.query('select session, seq from private.play_sessions where character_id = $1', [id]);
  const page = await open(context);
  const left = await rows(page);
  const saved = left.filter((l) => l.session === session && l.n > seq).flatMap((l) => l.events).filter(([k]) => k === 'kill').length;
  await start(page);
  const { state, gold, level } = await row(name);
  const got = await notice(page);
  check(`${label}: 다시 들어오면 되살아난다`, kills(state) >= last.kills && gold >= last.gold && level >= last.level && (last.kills <= before || got?.kills > 0), `끝나기 전 ${last.kills}마리, 서버 ${before} → ${kills(state)}마리, 남아 있던 보고 ${left.length}개`);
  check(`${label}: 기기에만 있던 처치가 빠짐도 겹침도 없이 더해진다`, kills(state) - before === saved, `${saved}마리`);
  const bag = bagOf(state);
  // 물약은 싸우며 마신다. 나머지는 줄지 않아야 한다.
  check(`${label}: 골드와 아이템이 줄지 않았다`, Object.entries(last.bag).every(([id, n]) => /Potion/.test(id) || (bag[id] ?? 0) >= n));
  await wait(700);
  check(`${label}: 서버가 받은 기록은 기기에서 지운다`, (await rows(page)).filter((r) => r.session !== undefined && left.some((l) => l.id === r.id)).length === 0);
  return page;
}

async function ends() {
  // 브라우저 프로세스를 통째로 죽인다. 저장소가 디스크에 남는 진짜 프로필을 쓴다.
  const launch = async () => { const c = await chromium.launchPersistentContext(profile, PHONE); await aim(c, 0); return c; };
  const { execSync } = await import('node:child_process');
  const pids = () => execSync(`pgrep -f -- '--user-data-dir=${profile}' || true`).toString().split('\n').filter(Boolean).map(Number).filter((p) => p !== process.pid);
  let context = await launch();
  let page = await join_(context, 'out_ends', '끝손님');
  await start(page);
  await hunt(page);
  await wait(35000);
  let last = await local(page);
  await wait(SETTLE);
  for (const pid of pids()) { try { process.kill(pid, 'SIGKILL'); } catch { /* 이미 끝났다 */ } }
  await wait(2000);
  context = await launch();
  page = await revived(context, '끝손님', last, '브라우저를 강제로 끝냄(SIGKILL)');
  await hunt(page);
  await wait(20000);
  // 서버는 처리했는데 답을 잃은 채 끝난다.
  servers[0].control.deaf = true;
  await page.evaluate(() => window.__game.scene.getScene('Game').online.roster.hurry());
  await wait(4000);
  last = await local(page);
  await crash(context, page);
  servers[0].control.deaf = false;
  page = await revived(context, '끝손님', last, '답을 잃은 채 탭이 죽음');
  check('답을 잃은 보고를 다시 보내도 두 번 세지 않는다', (await db.pool.query(`select count(*)::int as n from (select 1 from private.play_log l join public.characters c on c.id = l.character_id where c.name = '끝손님' group by l.session, l.seq having count(*) > 1) d`)).rows[0].n === 0 && kills((await row('끝손님')).state) <= last.kills + 3, `화면 ${last.kills}, 서버 ${kills((await row('끝손님')).state)}`);
  // 다른 앱으로 넘어가 화면이 얼었다가 그대로 정리된다.
  await hunt(page);
  await wait(15000);
  last = await local(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await wait(20000);
  await crash(context, page);
  check('다른 앱으로 넘어가는 순간 서버에 저장한다', kills((await row('끝손님')).state) >= last.kills, `화면 ${last.kills}, 서버 ${kills((await row('끝손님')).state)}`);
  page = await revived(context, '끝손님', last, '화면이 잠긴 채 정리됨');
  // 잠깐 잠갔다가 돌아온다.
  await hunt(page);
  await wait(8000);
  const again = await context.newCDPSession(page);
  await again.send('Page.setWebLifecycleState', { state: 'frozen' });
  await wait(30000);
  await again.send('Page.setWebLifecycleState', { state: 'active' });
  await wait(12000);
  const back = await settled(page, '끝손님');
  check('화면을 30초 잠갔다 돌아와도 이어지고 기록이 같다', back.same, back.text);
  // 새로 고침, 탭 닫기
  await hunt(page);
  await wait(12000);
  last = await local(page);
  await page.reload();
  await start(page);
  check('사냥 중에 새로 고쳐도 잃지 않는다', kills((await row('끝손님')).state) >= last.kills);
  await hunt(page);
  await wait(12000);
  last = await local(page);
  await page.close({ runBeforeUnload: true });
  await wait(1500);
  page = await revived(context, '끝손님', last, '탭을 닫음');
  // 같은 브라우저에서 다른 계정
  await hunt(page);
  await wait(10000);
  servers[0].control.down = true;
  await wait(3000);
  await crash(context, page);
  servers[0].control.down = false;
  page = await open(context);
  const held = (await rows(page)).map((r) => r.id);
  await at(page, 'sign-out').tap({ timeout: 60000 });
  await join_(context, 'out_new', '새손님', page);
  const seen = [];
  page.on('request', (r) => { if (r.url().includes('/play') && r.method() === 'POST') seen.push(r.postDataJSON()); });
  await start(page);
  check('같은 브라우저에서 다른 계정으로 들어가면 앞 계정의 기록을 보내지도 지우지도 않는다', held.length > 0 && (await rows(page)).filter((r) => held.includes(r.id)).length === held.length && !seen.some((b) => held.some((id) => id.startsWith(b.session))), `남은 보고 ${held.length}개`);
  await context.close();
}

async function cut(i, options, id, name, list) {
  const context = await browser.newContext(options);
  await aim(context, i);
  let page = await join_(context, id, name);
  const { control } = servers[i];
  for (const [sec, how] of list) {
    await start(page);
    await hunt(page);
    await wait(15000);
    control.down = true;
    await wait(sec * 1000);
    const last = await local(page);
    if (how === '끝남') {
      await crash(context, page);
      control.down = false;
      page = await revived(context, name, last, `${sec}초 끊긴 채 끝남`);
    } else {
      control.down = false;
      const ok = await until(async () => (await local(page)).waiting === 0, 75000);
      const now = await settled(page, name);
      check(`${sec}초 끊겼다 이어지면 모두 저장된다`, ok && now.same && kills((await row(name)).state) >= last.kills, `${now.text}${last.paused ? ', 끊긴 동안 사냥을 멈춤' : ''}`);
    }
    await page.reload();
  }
  if (id === 'out_60') {
    // 다른 기기가 먼저 이어받는다.
    await start(page);
    await hunt(page);
    await wait(15000);
    control.down = true;
    await wait(3000);
    await crash(context, page);
    control.down = false;
    const other = await browser.newContext(TABLET);
    await aim(other, i);
    const tablet = await open(other);
    await signIn(tablet, id);
    await start(tablet);
    const { state } = await row(name);
    page = await open(context);
    const left = await rows(page);
    await start(page);
    const got = await notice(page);
    check('다른 기기가 먼저 이어받았으면 까닭을 알리고, 받지 않은 기록을 지우지 않는다', got?.why === 'taken_over' && got.lost > 0 && (await until(async () => { const now = await rows(page); return left.every((l) => now.some((r) => r.id === l.id && r.status === 'refused' && r.why === 'taken_over')); }, 5000)), `반영하지 못한 처치 ${got?.lost}`);
    check('이어받은 기기의 기록은 그대로다', kills((await row(name)).state) === kills(state));
    await other.close();
  }
  await context.close();
}

try {
  await Promise.all([
    cut(1, PHONE, 'out_30', '서른손님', [[30, '이어짐'], [120, '이어짐'], [30, '끝남']]),
    cut(2, TABLET, 'out_60', '예순손님', [[60, '이어짐'], [120, '끝남']]),
    cut(3, PHONE, 'out_300', '삼백손님', [[300, '이어짐']]),
    ends(),
  ]);
  const { rows: why } = await db.pool.query('select why, count(*)::int as n, min(detail) as one from private.play_rejects group by 1');
  check('서버가 거절하거나 어긋난 기록이 없다', why.length === 0, JSON.stringify(why));
  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' '));
} catch (e) {
  failed++;
  console.log('FAIL  [outbox] 멈춤', e);
} finally {
  await browser.close();
  await web.close();
  for (const s of servers) await s.stop();
  await db.stop();
  for (const d of [dist, profile]) rmSync(d, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
