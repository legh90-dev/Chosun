/**
 * 관리자의 무공 시험을 온라인 빌드와 시험용 서버로 관리자 둘(검객, 궁수)과 일반 회원이 써 보고, 서버 없는 시험판에서도 써 본다.
 * 서버는 이 컴퓨터에 띄운 PostgreSQL이며 기록은 모두 지어낸 것이다. 운영 서버에는 연결하지 않는다.
 * 사용법: npm run test:arts-online            검객, 궁수, 시험판을 함께
 *         npm run test:arts-online -- sword   하나만(sword, bow, trial)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const PARTS = ['sword', 'bow', 'trial'];
const part = process.argv[2];
if (!PARTS.includes(part)) {
  const run = (name) => new Promise((done) => spawn(process.execPath, [...process.execArgv, process.argv[1], name], { stdio: 'inherit' }).on('exit', done));
  process.exit((await Promise.all(PARTS.map(run))).some(Boolean) ? 1 : 0);
}
const PORT = 25470 + PARTS.indexOf(part) * 4;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [arts-online ${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
mkdirSync('test-output', { recursive: true });
const [dist, trial] = ['online', 'trial'].map((n) => mkdtempSync(join(tmpdir(), `chosun-arts-${n}-`)));
Object.assign(process.env, { VITE_ONLINE_URL: `http://127.0.0.1:${PORT + 1}`, VITE_ONLINE_KEY: 'test-public-key', VITE_TOWN: '1' });
const db = await startDb(PORT);
const http = await startHttp(db, PORT + 1);
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: PORT + 2, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const until = async (test, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 120))) if (await test()) return true;
  return false;
};
const { pool } = db;
const row = async (name) => (await pool.query('select * from public.characters where name = $1', [name])).rows[0];
const flat = JSON.stringify;
const ARTS = { swordsman: ['flash', 'chainBlade', 'crescent', 'muhyeong'], archer: ['heavyShot', 'volley', 'fullMoon', 'waterGuard', 'calmMind', 'skyStep'] };

async function user(login, name, cls, base = `http://127.0.0.1:${PORT + 2}/`) {
  const context = await browser.newContext({ viewport: { width: 1152, height: 720 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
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
  await page.goto(`${base}?debug`);
  if (login) {
    await at('login-other').click({ timeout: 40000 });
    for (const [k, v] of Object.entries({ id: login, password: 'password1', again: 'password1' })) await at(`login-${k}`).fill(v);
    await at('login-agree').click();
    await at('login-ok').click();
    await start();
  }
  return { page, at, start, name, cls, text: (id) => at(id).first().innerText(), reload: async () => { await page.reload(); await start(); },
    open: (tab) => page.evaluate((t) => window.__game.scene.getScene('UI').menu.open(t), tab),
    game: (fn, arg) => page.evaluate(fn, arg) };
}
/** 진짜 세계의 모습. 미리 보기 앞뒤가 같아야 한다 */
const real = (p) => p.game(() => {
  const { world } = window.__game.scene.getScene('Game');
  const { player } = world;
  return JSON.stringify([player.pos, player.hp, player.mp, player.gold, player.level, player.exp, player.skills.states, player.skills.slots, world.monsters.length, world.drops.length]);
});
/** 모든 무공을 1~10단계로 미리 보고, 무엇이 그려졌는지 돌려준다 */
async function previewAll(p, tag, stages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
  const seen = [];
  const before = await real(p);
  await p.at('arts-preview').tap();
  await p.at('preview-title').waitFor();
  // 무공을 쓰는 순간부터 게임의 모든 장면을 적는다. 단추를 누른 뒤에 보기 시작하면 컴퓨터가 바쁠 때 검기를 놓친다
  await p.game(() => {
    const scene = window.__game.scene.getScene('Game'), { art } = scene.trial, play = art.play.bind(art);
    art.play = (...a) => { window.seen = { skill: a[0], stage: a[1], most: 0, orb: -1, shield: false, time: 0 }; play(...a); };
    scene.events.on('postupdate', (_, delta) => {
      const { seen } = window;
      if (!seen || scene.trial?.art !== art) return;
      seen.time += delta / 1000;
      seen.most = Math.max(seen.most, scene.effects.activeCount);
      seen.shield ||= art.world.player.shield !== null;
      for (const s of art.world.playerShots) if (s.kind === 'swordOrb') seen.orb = s.tier;
    });
  });
  for (const id of ARTS[p.cls]) {
    await p.at(`preview-${id}`).tap();
    for (const stage of stages) {
      await p.at(`preview-stage-${stage}`).tap();
      const need = id === 'muhyeong' ? 0.4 : 0.2;
      await p.page.waitForFunction(([skill, n, s]) => window.seen?.skill === skill && window.seen.stage === n && window.seen.time >= s, [id, stage, need], { timeout: 30000 });
      const got = await p.game((skill) => {
        const scene = window.__game.scene.getScene('Game'), w = scene.trial.art.world, { most, orb, shield } = window.seen;
        return { stage: w.player.skills.artLevel(skill) + 1, most, orb, alone: w !== scene.world, shield };
      }, id);
      seen.push({ id, wanted: stage, title: await p.text('preview-title'), ...got });
      if (id === 'muhyeong' || stage === stages[0]) {
        await p.at('preview-again').tap();
        await p.page.waitForTimeout(id === 'muhyeong' ? 480 : 160);
        await p.page.screenshot({ path: `test-output/arts-${tag}-${id}-${stage}.png` });
      }
    }
  }
  const after = await real(p);
  await p.at('preview-close').tap();
  return { seen, same: before === after, before, after };
}
const good = (seen) => seen.every((s) => s.stage === s.wanted && s.alone && s.title.includes(` ${s.wanted}단계`) && (s.most > 0 || s.shield) && (s.id !== 'muhyeong' || s.orb === s.wanted - 1));

async function online() {
  const [cls, label] = part === 'sword' ? ['swordsman', '검객'] : ['archer', '궁수'];
  const a = await user('arts_boss', `시험${label}`, cls);
  const c = await user('arts_user', '손님검객', 'swordsman');
  await pool.query(`update public.profiles set role = 'admin' where login_id = 'arts_boss'`);
  await a.reload();
  const guest = flat((await row('손님검객')).state);

  // --- 일반 회원 ---
  await c.open('bag');
  check('일반 회원에게는 관리자 화면이 없다', !(await c.at('tab-admin').count()) && !(await c.at('tab-dev').count()) && await c.game(() => window.__game.scene.getScene('Game').town.arts === undefined));
  const forced = [];
  for (const ask of [{ action: 'look' }, { action: 'begin' }, { action: 'stage', skill: 'flash', stage: 10 }]) forced.push(await c.game((q) => window.__game.scene.getScene('Game').online.link.arts(q), ask));
  check('화면을 고쳐 요청해도 서버가 막는다', forced.every((f) => f.result === 'denied' && f.log.length === 0) && flat((await row('손님검객')).state.skills) === flat(JSON.parse(guest).skills));

  // --- 관리자 ---
  {
    const p = a;
    const [first] = ARTS[p.cls];
    const art = p.cls === 'swordsman' ? 'muhyeong' : 'volley';
    await p.open('admin');
    await p.at('staff-arts').tap();
    await p.at('arts-target').waitFor({ timeout: 15000 });
    check(`${label}: 지정하기 전에는 보통 캐릭터로 보이고 바꾸는 단추가 잠긴다`, (await p.text('arts-target')).includes(`보통 캐릭터: ${p.name}`) && (await p.at('arts-forget').isDisabled()) && (await p.at('arts-learn').count() ? await p.at('arts-learn').isDisabled() : await p.at('arts-set').isDisabled()));
    const origin = (await row(p.name)).state;

    const { seen, same, before, after } = await previewAll(p, p.cls);
    check(`${label}: 무공 ${ARTS[p.cls].length}가지를 1~10단계까지 하나씩 미리 본다`, seen.length === ARTS[p.cls].length * 10 && good(seen), flat(seen.filter((s) => !good([s]))).slice(0, 300) || `${seen.length}번`);
    check(`${label}: 미리 보기는 진짜 캐릭터와 서버의 기록을 바꾸지 않는다`, same && flat((await row(p.name)).state) === flat(origin) && (await pool.query('select count(*)::int n from private.art_log where character_id = $1', [origin.id ?? (await row(p.name)).id])).rows[0].n === 0, same ? '' : `${before}\n${after}`.slice(0, 600));
    check(`${label}: 닫으면 보던 창으로 돌아오고 게임이 이어진다`, await p.at('arts-target').isVisible() && await p.game(() => window.__game.scene.getScene('Game').trial === null));

    await p.at('arts-begin').tap();
    await p.at('ok').tap();
    check(`${label}: 지정하면 시험 캐릭터임이 보인다`, await until(async () => (await p.text('arts-target')) === `시험 캐릭터: ${p.name} (${label})`));
    await p.page.screenshot({ path: `test-output/arts-${p.cls}-panel.png` });
    const states = async () => (await row(p.name)).state;
    const wrong = [];
    for (const id of ARTS[p.cls]) {
      await p.at(`arts-${id}`).tap();
      if (await p.at('arts-learn').count()) {
        await p.at('arts-learn').tap();
        if (!(await until(async () => (await states()).skills[id].isLearned && (await p.at('arts-set').count())))) wrong.push(`${id} 익히기`);
      }
      for (const stage of [10, 4]) {
        await p.at(`arts-stage-${stage}`).tap();
        await p.at('arts-set').tap();
        if (!(await until(async () => (await p.text('arts-now')) === `지금 ${stage}단계` && (await p.game((s) => window.__game.scene.getScene('Game').world.player.skills.artLevel(s), id)) === stage - 1))) wrong.push(`${id} ${stage}`);
      }
      await pool.query('delete from private.throttle');
    }
    check(`${label}: 무공마다 익히고 단계를 올리고 내린다. 화면과 서버가 같다`, wrong.length === 0 && Object.keys((await states()).arts).length === ARTS[p.cls].length, wrong.join());
    check(`${label}: 이력이 보인다`, (await p.text('arts-log-0')).includes('단계 변경 (10단계 → 4단계)'), await p.text('arts-log-0'));

    // 서버는 바꾸었지만 답이 사라진 경우
    await p.at(`arts-${art}`).tap();
    let cut = 0;
    await p.page.route(/functions\/v1\/play/, async (route) => {
      if (!cut && route.request().postDataJSON()?.action === 'forget') { cut++; await route.fetch(); return route.abort(); }
      return route.continue();
    });
    await p.at('arts-forget').tap();
    await p.at('ok').tap();
    check(`${label}: 초기화하고, 답을 잃어 다시 보내도 이력은 한 줄이다`, await until(async () => (await p.text('arts-now')) === '지금 미습득') && cut === 1 && (await pool.query(`select count(*)::int n from private.art_log where action = 'forget' and character_id = $1`, [(await row(p.name)).id])).rows[0].n === 1);
    await p.page.unroute(/functions\/v1\/play/);

    await p.at('arts-end').tap();
    await p.at('ok').tap();
    const back = (s) => flat([s.skills, s.slots, s.passiveSlots, s.arts]);
    check(`${label}: 시험을 끝내면 화면과 서버의 무공이 시험 전과 같다`, await until(async () => (await p.text('arts-target')).startsWith('보통 캐릭터')) && back(await states()) === back(origin) && await p.game((s) => window.__game.scene.getScene('Game').world.player.skills.states[s].isLearned, first) === origin.skills[first].isLearned);
    check(`${label}: 레벨, 골드, 가방, 장비는 그대로다`, flat([origin.level, origin.gold, origin.inventory, origin.equipped]) === flat(await states().then((s) => [s.level, s.gold, s.inventory, s.equipped])));
  }

  // --- 이어 보기, 뒤로 가기, 작은 화면 ---
  await a.at(`arts-${ARTS[cls].at(-1)}`).tap();
  await a.at('arts-preview').tap();
  await a.at('preview-tour').tap();
  check('1~10 이어 보기가 열 단계를 차례로 보여 주고 멈춘다', await until(async () => (await a.text('preview-title')).includes('10단계') && (await a.text('preview-tour')) === '이어 보기', 40000));
  await a.at('preview-rise').tap();
  await a.at('preview-stage-5').tap();
  check('성장 연출을 켜면 그 단계에 오르는 연출을 보여 준다', (await a.text('preview-title')).includes('5단계에 오르는 연출') && await a.game(() => window.__game.scene.getScene('UI').banner[0].text.includes('5단계, 첫 진화')));
  const levels = [];
  for (let i = 0; i < 3; i++) { await a.at('preview-level').tap(); levels.push(await a.text('preview-level')); }
  check('이펙트의 세기를 바꾸어 견줄 수 있다', levels.join() === '세기 간단히,세기 화려,세기 보통', levels.join());
  await a.at('preview-rise').tap();
  await a.game(() => window.__game.scene.getScene('UI').goBack());
  check('뒤로 가기를 누르면 미리 보기만 닫힌다', !(await a.page.locator('#art-preview').count()) && await a.at('arts-target').isVisible());
  for (const [name, size] of [['land', { width: 740, height: 360 }], ['tall', { width: 390, height: 844 }]]) {
    await a.page.setViewportSize(size);
    await a.page.waitForTimeout(400);
    if (await a.page.locator('#rotate-stay').isVisible()) await a.page.locator('#rotate-stay').tap();
    await a.open('admin');
    await a.at('arts-preview').waitFor();
    const seen = await a.game(() => ['arts-preview', 'close'].every((id) => { const e = document.querySelector(`#menu [data-id="${id}"]`); const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
    await a.page.screenshot({ path: `test-output/arts-${cls}-panel-${name}.png` });
    await a.at('arts-preview').tap();
    await a.at('preview-stage-10').tap();
    await a.page.waitForTimeout(700);
    await a.page.screenshot({ path: `test-output/arts-${cls}-preview-${name}.png` });
    const fits = await a.game(() => [...document.querySelectorAll('#art-preview button')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth + 1 && r.height >= 36; }));
    const clear = await a.game(() => { const g = window.__game.scene.getScene('Game'); const { sprite } = g.trial.view; const c = g.cameras.main; const canvas = document.querySelector('#game canvas').getBoundingClientRect(); const y = canvas.top + ((sprite.y - c.worldView.y) / c.worldView.height) * canvas.height; const bar = document.querySelector('#art-preview .bar').getBoundingClientRect(); return [Math.round(y), Math.round(bar.top)]; });
    check(`휴대폰 ${name === 'land' ? '가로' : '세로'}에서 캐릭터가 막대에 가려지지 않는다`, clear[0] < clear[1] - 8, clear.join());
    await a.at('preview-close').tap();
    check(`휴대폰 ${name === 'land' ? '가로' : '세로'}에서 단추가 모두 보인다`, seen && fits, `${seen} ${fits}`);
  }
  await pool.query(`update public.profiles set role = 'player' where login_id = 'arts_boss'`);
  await a.at('arts-begin').tap();
  await a.at('ok').tap();
  check('권한을 거두면 열려 있던 화면에서도 막히고 단추가 사라진다', await until(async () => (await a.at('arts-state').count()) === 1 && (await a.text('arts-state')).includes('관리자 계정이 아니어서')) && !(await a.at('arts-preview').count()));
  const { rows: rejects } = await pool.query('select why, count(*)::int as n from private.play_rejects group by why');
  check('막힌 시도 네 번 말고는 거절된 기록이 없다', flat(rejects) === '[{"why":"denied","n":4}]', flat(rejects));
  check('일반 회원의 기록은 그대로다', flat((await row('손님검객')).state.skills) === flat(JSON.parse(guest).skills) && flat((await row('손님검객')).state.arts) === flat(JSON.parse(guest).arts));

}

async function offline() {
  // --- 서버 없는 시험판 ---
  delete process.env.VITE_ONLINE_URL;
  delete process.env.VITE_ONLINE_KEY;
  await build({ mode: 'preview', logLevel: 'error', build: { outDir: trial, emptyOutDir: true } });
  const web2 = await preview({ build: { outDir: trial }, preview: { port: PORT + 3, host: '127.0.0.1', strictPort: true } });
  try {
    for (const [cls, label] of [['swordsman', '검객'], ['archer', '궁수']]) {
      const p = await user(null, `둘러보기${label}`, cls, `http://127.0.0.1:${PORT + 3}/`);
      const out = [];
      p.page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(`http://127.0.0.1:${PORT + 3}/`)) out.push(r.url()); });
      if (await p.at('trial-start').count().catch(() => 0)) await p.at('trial-start').tap();
      else await until(async () => { const go = p.page.locator('#login button', { hasText: /시작|둘러|체험/ }).first(); if (await p.page.locator('#select .stage').count()) return true; if (await go.count()) await go.tap(); return false; }, 20000);
      await p.start();
      check(`시험판 ${label}: 개발자로 확인하기 전에는 무공 시험이 없다`, await p.game(async () => { const g = window.__game.scene.getScene('Game'); const r = await g.town.arts({ action: 'begin' }); return r.result === 'denied' && !window.__game.scene.getScene('UI').menu.has('dev'); }));
      // 시험에는 개발자 코드가 없으므로 확인을 마친 것으로 둔다.
      await p.game(() => { window.__game.scene.getScene('Game').world.devShop.authority = { can: () => true }; });
      await p.open('dev');
      await p.at('staff-arts').tap();
      await p.at('arts-target').waitFor();
      const { seen, same } = await previewAll(p, `trial-${cls}`, [1, 5, 10]);
      check(`시험판 ${label}: 모든 무공을 1, 5, 10단계로 미리 본다`, good(seen) && same, `${seen.length}번`);
      await p.at('arts-begin').tap();
      await p.at('ok').tap();
      const id = ARTS[cls].at(-1);
      await p.at(`arts-${id}`).tap();
      if (await p.at('arts-learn').count()) await p.at('arts-learn').tap();
      await p.at('arts-stage-9').tap();
      await p.at('arts-set').tap();
      const nine = await until(async () => (await p.text('arts-now')) === '지금 9단계');
      await p.at('arts-end').tap();
      await p.at('ok').tap();
      check(`시험판 ${label}: 단계를 바꾸고 되돌린다. 바깥으로 나가는 요청이 없다`, nine && await until(async () => (await p.text('arts-target')).startsWith('보통')) && out.length === 0, out.join());
    }
  } finally {
    await web2.close();
  }
}

try {
  await (part === 'trial' ? offline() : online());
  check('브라우저 오류가 없다', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 700));
} finally {
  await browser.close();
  await web.close();
  await http.stop();
  await db.stop();
  for (const d of [dist, trial]) rmSync(d, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
