/**
 * 마을을 켠 온라인 빌드가 지금의 서버(표, 규칙, 서버 함수)를 고치지 않고도 돌아가는지 확인한다.
 * 서버는 이 컴퓨터에 띄운 PostgreSQL이며 운영 서버에는 연결하지 않는다.
 * 사용법: npm run test:town-online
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  [town-online] ${name}${detail ? `  (${detail})` : ''}`);
};
mkdirSync('test-output', { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'chosun-town-'));
Object.assign(process.env, { VITE_ONLINE_URL: 'http://127.0.0.1:25490', VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const db = await startDb(25444);
const http = await startHttp(db, 25490);
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25491, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const until = async (test, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await test()) return true;
  return false;
};
const row = async () => (await db.pool.query(`select * from public.characters where name = '마을손님'`)).rows[0];
const rejects = async () => (await db.pool.query('select count(*)::int as n from private.play_rejects')).rows[0].n;

try {
  const page = await (await browser.newContext({ viewport: { width: 1152, height: 720 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://127.0.0.1:25491/?debug');
  const at = (id) => page.locator(`[data-id="${id}"]`);
  await at('login-other').click({ timeout: 40000 });
  for (const [k, v] of Object.entries({ id: 'town_tester', password: 'password1', again: 'password1' })) await at(`login-${k}`).fill(v);
  await at('login-agree').click();
  await at('login-ok').click();
  await page.waitForSelector('#select .stage', { timeout: 20000 });
  await at('class-swordsman').click();
  await at('name').fill('마을손님');
  await at('make').click();
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });
  const game = (fn, arg) => page.evaluate(fn, arg);
  const talk = async (id, n) => {
    await game((npc) => { const { world } = window.__game.scene.getScene('Game'); const { pos } = world.map.town.npcs.find((v) => v.id === npc); world.player.pos = { x: pos.x, y: pos.y + 1.2 }; }, id);
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');
    await page.locator(`#town-dialog [data-id="talk-${n}"]`).click();
  };
  const place = (town) => page.waitForFunction((t) => { const s = window.__game.scene.getScene('Game'); return s.world.inTown === t && !s.traveling; }, town, { timeout: 30000 });
  check('온라인에서도 마을에서 시작한다', await game(() => window.__game.scene.getScene('Game').world.inTown));
  await talk('board', 2);
  check('게시판에서 전체 랭킹을 연다', await until(async () => (await page.locator('#menu header.alone').textContent()).includes('캐릭터 랭킹') && (await page.locator('[data-id="rank-list"] .rank').count()) === 1));
  await page.screenshot({ path: 'test-output/town-07-ranking.png' });
  await at('close').click();
  await db.pool.query(`update public.characters set gold = 5000, state = state || '{"gold": 5000}' where name = '마을손님'`);
  await page.reload();
  await page.waitForSelector('#select .stage', { timeout: 40000 });
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });
  await talk('grocer', 0);
  const paid = await game(() => { const { world } = window.__game.scene.getScene('Game'); const o = world.shop.offers('goods').fixed.find((v) => v.itemId === 'hpPotion'); return world.shop.buy(o, 3) === 'ok' ? o.price * 3 : -1; });
  await game(() => window.__game.scene.getScene('Game').persist());
  check('마을에서 산 물건 값을 서버가 계산한다', paid > 0 && (await until(async () => Number((await row()).gold) === 5000 - paid)), `${paid}냥`);
  await at('close').click();
  await talk('keeper', 0);
  check('창고지기가 공유 창고를 연다', await until(async () => (await at('store-go').count()) + (await page.locator('#menu [data-id="tab-storage"].on').count()) > 0));
  await page.screenshot({ path: 'test-output/town-08-storage.png' });
  await page.locator('#menu [data-id="close"]').click();
  // 0번은 팔도 지도, 1번이 떠나온 사냥터로 돌아가기다
  await talk('station', 1);
  await place(false);
  await game(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.autoHunt.enabled) world.toggleAutoHunt(); });
  // 일반 사냥은 60초마다 보낸다.
  check('사냥터로 나가 사냥하면 경험치가 쌓인다', await until(async () => { const { level, state } = await row(); return level > 1 || state.exp > 0; }, 75000));
  // 사냥하다가 마을로 가서 다른 사냥터로 떠난다.
  await game(() => window.__game.scene.getScene('Game').travel('cheongun'));
  await place(true);
  const kills = async () => (await row()).state.progress.forest.kills;
  await page.waitForTimeout(3000);
  const before = await kills();
  await game(() => window.__game.scene.getScene('Game').travel('forest'));
  await place(false);
  await game(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.autoHunt.enabled) world.toggleAutoHunt(); });
  check('마을에 다녀와서 이어 사냥해도 서버가 센다', await until(async () => (await kills()) > before, 75000), `${before} -> ${await kills()}`);
  await game(() => window.__game.scene.getScene('Game').travel('cheongun'));
  await place(true);
  await game(() => window.__game.scene.getScene('Game').travel('field'));
  await place(false);
  check('마을에서 다른 사냥터로 떠난 것을 서버가 안다', await until(async () => (await row()).state.zone === 'field'));
  check('서버가 거절하거나 어긋난 기록이 없다', (await rejects()) === 0, String(await rejects()));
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
