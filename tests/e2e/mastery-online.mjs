/**
 * 무공의 열 단계 숙련을 온라인 빌드와 시험용 서버로 해 본다. 이미 키운 무공이 있는 캐릭터로 자동 사냥하고, 다시 들어와 견준다.
 * 서버는 이 컴퓨터에 띄운 PostgreSQL이며 운영 서버에는 연결하지 않는다.
 * 사용법: npm run test:mastery-online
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  [mastery-online] ${name}${detail ? `  (${detail})` : ''}`);
};
mkdirSync('test-output', { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'chosun-mastery-'));
Object.assign(process.env, { VITE_ONLINE_URL: 'http://127.0.0.1:25466', VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const db = await startDb(25468);
const http = await startHttp(db, 25466);
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 25467, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const until = async (test, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await test()) return true;
  return false;
};
const { pool } = db;
const row = async (name) => (await pool.query('select * from public.characters where name = $1', [name])).rows[0];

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
  await page.goto('http://127.0.0.1:25467/?debug');
  await at('login-other').click({ timeout: 40000 });
  for (const [k, v] of Object.entries({ id: login, password: 'password1', again: 'password1' })) await at(`login-${k}`).fill(v);
  await at('login-agree').click();
  await at('login-ok').click();
  await start();
  const reload = async () => { await page.reload(); await start(); };
  return { page, at, reload, name, text: (id) => at(id).first().innerText() };
}

try {
  const p = await join_('art_user', '열단계검객', 'swordsman');
  const skills = { flash: { isLearned: true, autoUseEnabled: true, mastery: 100 }, chainBlade: { isLearned: true, autoUseEnabled: true, mastery: 42.5 }, muhyeong: { isLearned: true, autoUseEnabled: true, mastery: 0, uses: 310, hits: 300, drill: 305 }, swordAura: { isLearned: true, autoUseEnabled: true, mastery: 66 } };
  const { id } = await row(p.name);
  // 하던 접속이 옛 기록으로 덮지 않게 먼저 화면을 닫고 고친다.
  await p.page.goto('about:blank');
  await new Promise((r) => setTimeout(r, 1500));
  await pool.query(`update public.characters set level = 150, rev = rev + 1, state = state || $2::jsonb || jsonb_build_object('skills', state -> 'skills' || $3::jsonb) where id = $1`, [id, JSON.stringify({ level: 150, slots: ['flash', 'chainBlade', 'muhyeong'], passiveSlots: ['swordAura', null, null], arts: { flash: 98 } }), JSON.stringify(skills)]);
  await p.page.goto('http://127.0.0.1:25467/?debug');
  await p.page.waitForSelector('#select .stage', { timeout: 40000 });
  await p.at('start').click();
  await p.page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });
  const look = async (skill) => {
    await p.page.evaluate(() => window.__game.scene.getScene('UI').menu.open('skill'));
    await p.at(`skill-${skill}`).tap({ timeout: 15000 });
    return Object.fromEntries(await p.page.locator('.info [data-id]').evaluateAll((all) => all.map((e) => [e.dataset.id, e.textContent])));
  };
  const old = await look('muhyeong');
  check('무형검은 앞의 수련 305와 250%를 그대로 보여 주고 새 숙련은 1단계다', /^1단계 · 입문/.test(old.stage) && old['stage-drill'].includes('305 / 500') && old['stage-rate'].includes('250%') && old['stage-uses'].includes('310') && old.art === '숙련 1단계 / 10단계' && old['art-uses'].includes('0 / 100회'), JSON.stringify(old));
  await p.page.screenshot({ path: 'test-output/mastery-muhyeong.png' });
  const flash = await look('flash');
  check('다른 무공은 대성한 숙련도와 새 숙련을 함께 보여 준다', flash.mastery === '숙련도 100.00%' && flash['art-uses'].includes('98 / 100회') && flash['art-rate'].includes('+0% (다음 +2%)'), JSON.stringify(flash));
  await p.page.screenshot({ path: 'test-output/mastery-flash.png' });
  await p.page.evaluate(() => { const g = window.__game.scene.getScene('UI').menu; g.open('skill'); });
  await p.at('mode-passive').tap();
  await p.at('skill-swordAura').tap();
  check('패시브에는 새 숙련이 보이지 않는다', (await p.at('mastery').innerText()) === '숙련도 66.00%' && !(await p.at('art').count()));

  // --- 자동 사냥 ---
  const start = (await row(p.name)).state.skills;
  await p.page.evaluate(() => { window.__game.scene.getScene('UI').menu.close(); });
  await p.page.evaluate(() => void window.__game.scene.getScene('Game').travel('forest'));
  await p.page.waitForFunction(() => { const g = window.__game.scene.getScene('Game'); return !g.world.inTown && !g.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, null, { timeout: 40000 });
  await p.page.evaluate(() => {
    const ui = window.__game.scene.getScene('UI');
    const g = window.__game.scene.getScene('Game');
    window.__said = [];
    const toast = ui.toast.bind(ui);
    ui.toast = (t, ...rest) => { window.__said.push(t); return toast(t, ...rest); };
    if (!g.world.autoHunt.enabled) g.world.toggleAutoHunt();
    // 내공이 바닥나면 30이 드는 무형검은 다시 나가지 않는다. 처음 몇 초의 운에 맡기지 않도록 채워 준다
    window.__mp = setInterval(() => { g.world.player.mp = g.world.player.stats.maxMp; }, 500);
  });
  const grown = await until(async () => ((await row(p.name)).state.arts?.flash ?? 0) >= 101 && ((await row(p.name)).state.arts?.muhyeong ?? 0) >= 2, 90000);
  await p.page.evaluate(() => clearInterval(window.__mp));
  const mine = () => p.page.evaluate(() => { const { states } = window.__game.scene.getScene('Game').world.player.skills; return Object.fromEntries(['flash', 'chainBlade', 'muhyeong'].map((i) => [i, [states[i].art, states[i].mastery, states[i].drill]])); });
  const s = (await row(p.name)).state;
  check('자동 사냥으로 쓴 횟수가 서버에 저장된다', grown, JSON.stringify(s.arts));
  check('단계가 오르면 한 번 알린다', (await p.page.evaluate(() => window.__said.filter((t) => t.includes('2단계에 올랐습니다')).length)) === 1);
  check('앞의 숙련도와 수련은 줄지 않고 전처럼 자란다', s.skills.flash.mastery === 100 && s.skills.chainBlade.mastery >= start.chainBlade.mastery && s.skills.muhyeong.drill > 305 && s.skills.swordAura.mastery >= 66, JSON.stringify(s.skills.muhyeong));
  await p.page.evaluate(() => { const g = window.__game.scene.getScene('Game'); if (g.world.autoHunt.enabled) g.world.toggleAutoHunt(); });
  const same = await until(async () => { const [m, d] = [await mine(), (await row(p.name)).state]; return ['flash', 'chainBlade', 'muhyeong'].every((i) => m[i][0] === (d.arts[i] ?? 0) && m[i][2] === (d.skills[i].drill ?? 0)); }, 30000);
  check('화면의 횟수와 서버의 횟수가 같다', same, JSON.stringify([await mine(), (await row(p.name)).state.arts]));
  const { rows: rejects } = await pool.query('select * from private.play_rejects');
  check('제대로 한 사냥에서 거절된 숙련이 없다', !rejects.some((r) => JSON.stringify(r).includes('art')), `${rejects.length}건`);
  const before = (await row(p.name)).state.arts;
  await p.reload();
  const after = await mine();
  check('다시 들어와도 숙련이 이어진다', after.flash[0] >= before.flash && after.muhyeong[0] >= before.muhyeong, JSON.stringify(after));
  check('2단계의 피해 배율이 화면에 나온다', (await look('flash'))['art-rate'].includes('+2% (다음 +4%)'));
  await p.page.screenshot({ path: 'test-output/mastery-stage2.png' });
  check('화면 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 700));
} finally {
  await browser.close();
  await web.close();
  await http.stop();
  await db.stop();
  rmSync(dist, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
