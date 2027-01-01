/**
 * 뒤로가기와 종료 확인을 실제 브라우저로 확인한다. 서버는 online.mjs처럼 진짜 PostgreSQL과 우리 규칙이다.
 * 여기의 뒤로가기는 브라우저의 기록을 한 칸 물리는 것이다. 안드로이드의 뒤로 단추나 손짓은 아니므로 실기기 확인은 따로 해야 한다(docs/v0.15.4-mobile-back.md).
 * 사용법: npm run test:back
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

// 온라인 빌드와 시험판은 서로 의존하지 않으므로 따로 돌린다.
const PARTS = ['online', 'local'];
const part = process.argv[2];
if (!part) {
  const codes = await Promise.all(PARTS.map((name) => new Promise((done) => spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', done))));
  const bad = PARTS.filter((_, i) => codes[i] !== 0);
  console.log(bad.length ? `실패한 묶음: ${bad.join(', ')}` : '모두 통과');
  process.exit(bad.length ? 1 : 0);
}
if (!PARTS.includes(part)) throw new Error(`알 수 없는 묶음: ${part}`);

const { chromium } = createRequire(import.meta.url)('playwright');
let failed = 0;
const checks = (who) => (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${who}] ${name}${detail !== '' ? `  (${detail})` : ''}`);
};
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
const SAVED = '저장되었습니다. 안전하게 게임을 종료할 수 있습니다.';
const PHONE = { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true };
const TALL = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1280, height: 720 } };

const ONLINE = part === 'online';
const mode = ONLINE ? 'online' : 'preview';
const dir = mkdtempSync(join(tmpdir(), 'chosun-back-'));
const db = ONLINE ? await startDb(25446) : null;
const http = ONLINE ? await startHttp(db, 25486) : null;
if (ONLINE) {
  process.env.VITE_ONLINE_URL = 'http://127.0.0.1:25486';
  process.env.VITE_ONLINE_KEY = 'test-public-key';
}
await build({ mode, logLevel: 'error', build: { outDir: dir, emptyOutDir: true } });
const port = ONLINE ? 25487 : 25488;
const web = await preview({ mode, build: { outDir: dir }, preview: { port, host: '127.0.0.1', strictPort: true } });
const HOME = `http://127.0.0.1:${port}/?debug`;
const browser = await chromium.launch();
const errors = [];

const until = async (test, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await test()) return true;
  return false;
};
async function open(options) {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  // 새로 고침 경고는 받아서 센다. 기본은 '나가기'를 고른다.
  const asked = [];
  let answer = true;
  page.on('dialog', (d) => { asked.push(d.type()); void (answer ? d.accept() : d.dismiss()); });
  await page.goto(HOME);
  const at = (id) => page.locator(`[data-id="${id}"]`);
  const press = (id) => (options.hasTouch ? at(id).tap() : at(id).click());
  const t = {
    page, at, press, asked, answer: (v) => { answer = v; },
    back: async () => { await page.evaluate(() => history.back()); await page.waitForTimeout(150); },
    length: () => page.evaluate(() => history.length),
    guard: () => page.evaluate(() => history.state?.guard ?? 0),
    exit: () => page.locator('#exit-dialog').count(),
    here: () => page.url().startsWith('http'),
    playing: () => page.evaluate(() => !!window.__game?.scene.isActive('UI')),
    paused: () => page.evaluate(() => window.__game.scene.getScene('Game').paused),
    ui: (fn, arg) => page.evaluate(`(${fn})(window.__game.scene.getScene('UI'), window.__game.scene.getScene('Game'), ${JSON.stringify(arg ?? null)})`),
    inGame: () => page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 }).then(() => page.waitForTimeout(400)),
    /** 게임 화면의 빈 곳을 누른다 */
    touch: async () => { const { width, height } = page.viewportSize(); await (options.hasTouch ? page.touchscreen.tap(width / 2, height / 2) : page.mouse.click(width / 2, height / 2)); await page.waitForTimeout(80); },
  };
  return t;
}
async function make(t, name, cls = 'archer') {
  await t.page.locator('#select .stage').waitFor({ timeout: 40000 });
  if (!(await t.at('name').count())) await t.press('new');
  await t.press(`class-${cls}`);
  await t.at('name').fill(name);
  await t.press('make');
  await t.at('start').waitFor();
}

async function online() {
  const check = checks('back:online');
  const t = await open(PHONE);
  const { page, at, press } = t;
  await at('login-other').waitFor({ timeout: 40000 });
  check('로그인 화면에서는 기록을 쌓지 않는다', (await t.length()) === 2 && (await t.guard()) === 0, await t.length());
  await page.goBack();
  check('로그인 화면의 뒤로가기는 평소처럼 앞 페이지로 간다', page.url() === 'about:blank' && t.asked.length === 0, page.url());
  await page.goForward();
  await press('login-other');
  for (const [id, v] of Object.entries({ id: 'back_user', password: 'password1', again: 'password1' })) await at(`login-${id}`).fill(v);
  await press('login-agree');
  await press('login-ok');
  await make(t, '돌아온이');
  check('캐릭터 화면에서도 기록을 쌓지 않는다', (await t.length()) === 2 && (await t.guard()) === 0);
  await press('start');
  await t.inGame();
  const full = await t.length();
  check('게임에 들어가면 두 칸을 쌓는다', full === 4 && (await t.guard()) === 2, full);

  // --- 종료 창 ---
  await t.back();
  check('뒤로가기를 누르면 떠나지 않고 종료를 묻는다', t.here() && (await t.exit()) === 1 && (await t.playing()));
  check('단추는 계속하기와 저장하고 종료 둘뿐이다', (await page.locator('#exit-dialog button').allInnerTexts()).join() === '계속하기,저장하고 종료');
  check('묻는 동안 게임이 멈춘다', await t.paused());
  const fits = await page.evaluate(() => [...document.querySelectorAll('#exit-dialog .gc-panel, #exit-dialog button')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && (e.tagName !== 'BUTTON' || r.height >= 48); }));
  check('작은 휴대폰에서도 창이 화면 안에 있고 단추가 누를 만큼 크다', fits);
  await page.screenshot({ path: `${OUT}/back-1-ask.png` });
  await t.back();
  check('묻는 동안 한 번 더 눌러도 떠나지 않고 창은 하나다', t.here() && (await t.exit()) === 1 && (await t.playing()));
  await press('exit-stay');
  check('계속하기를 누르면 창이 닫히고 게임이 이어진다', (await t.exit()) === 0 && !(await t.paused()) && (await t.guard()) === 2);
  for (let i = 0; i < 25; i++) { await t.back(); await press('exit-stay'); }
  check('스물다섯 번 되풀이해도 기록이 늘지 않는다', (await t.length()) === full && t.here() && (await t.playing()), await t.length());

  // --- 저장 실패 ---
  const spend = () => t.ui(`(ui, { world }) => { const o = world.shop.offers('goods').fixed.find((v) => v.itemId === 'hpPotion'); return world.shop.buy(o, 1) === 'ok'; }`);
  const saved = async () => (await db.pool.query(`select gold, state from public.characters where name = '돌아온이'`)).rows[0];
  await db.pool.query(`update public.characters set gold = 5000, state = state || '{"gold": 5000}' where name = '돌아온이'`);
  // 바꾼 골드를 받도록 다시 들어간다.
  await t.back();
  await press('exit-save');
  check('저장하고 종료를 누르면 캐릭터 화면으로 가고 저장되었다고 알린다', await until(async () => (await at('farewell').count()) === 1) && (await at('farewell').innerText()).includes(SAVED) && (await at('farewell').innerText()).includes('탭은 직접 닫아'));
  await page.screenshot({ path: `${OUT}/back-2-saved.png` });
  check('나오면 처음 자리로 돌아온다', (await t.guard()) === 0 && (await t.length()) === full);
  await press('start');
  await t.inGame();
  check('다시 들어가도 기록이 늘지 않는다', (await t.length()) === full && (await t.guard()) === 2);
  const before = Number((await saved()).gold);
  http.control.down = true;
  const bought = await spend();
  await t.back();
  await press('exit-save');
  check('저장하지 못하면 나가지 않고 까닭을 알린다', bought && await until(async () => (await at('exit-warn').innerText().catch(() => '')).includes('서버에 저장하지 못해'), 60000) && (await t.playing()) && (await page.locator('#select').count()) === 0);
  await page.screenshot({ path: `${OUT}/back-3-failed.png` });
  check('실패한 뒤에는 두 단추를 다시 누를 수 있다', !(await at('exit-stay').isDisabled()) && !(await at('exit-save').isDisabled()) && Number((await saved()).gold) === before);
  await press('exit-stay');
  check('실패한 뒤 계속하기로 게임에 돌아간다', (await t.exit()) === 0 && !(await t.paused()));

  // --- 늦은 저장과 거듭 누르기 ---
  http.control.down = false;
  let hold = null, plays = 0;
  await page.route(/functions\/v1\/play/, async (r) => { plays++; await (hold ??= new Promise((done) => setTimeout(done, 2500))); await r.continue(); });
  await spend();
  await t.back();
  await at('exit-save').evaluate((b) => { b.click(); b.click(); b.click(); });
  await page.waitForTimeout(300);
  check('저장하는 동안에는 두 단추가 잠기고 저장 중이라고 알린다', (await at('exit-stay').isDisabled()) && (await at('exit-save').isDisabled()) && (await at('exit-text').innerText()).includes('저장하고 있습니다'));
  await page.screenshot({ path: `${OUT}/back-4-saving.png` });
  await t.back();
  await page.keyboard.press('Escape');
  check('저장하는 동안 뒤로가기와 Esc를 눌러도 그대로 기다린다', t.here() && (await t.exit()) === 1 && (await t.playing()) && (await page.locator('#select').count()) === 0);
  check('저장이 끝난 뒤에야 나간다', await until(async () => (await at('farewell').count()) === 1) && Number((await saved()).gold) < before, `${before} → ${(await saved()).gold}`);
  check('세 번 눌러도 저장은 거듭 보내지 않는다', plays <= 2, `${plays}번`);
  check('서버가 거절한 기록이 없다', (await db.pool.query('select count(*)::int as n from private.play_rejects')).rows[0].n === 0);
  await page.unroute(/functions\/v1\/play/);

  // --- 새로 고침 ---
  check('여기까지 이탈 경고는 뜨지 않았다', t.asked.length === 0);
  await press('start');
  await t.inGame();
  check('다음에 들어갈 때는 저장 안내를 다시 보이지 않는다', (await at('farewell').count()) === 0);
  await t.touch();
  t.answer(false);
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  await page.waitForTimeout(500);
  check('게임 중에 새로 고치면 묻고, 취소하면 게임이 이어진다', t.asked.join() === 'beforeunload' && (await t.playing()), t.asked.join());
  t.answer(true);
  await page.reload();
  await at('start').waitFor({ timeout: 40000 });
  check('새로 고친 첫 화면은 쌓은 기록을 되돌려 둔다', await until(async () => (await t.guard()) === 0, 3000) && (await t.length()) === full);
  await page.goBack();
  check('그래서 뒤로가기 한 번에 앞 페이지로 간다', page.url() === 'about:blank', page.url());
  await page.goForward();
  await at('start').waitFor({ timeout: 40000 });

  // --- 다른 기기에서 접속 ---
  await press('start');
  await t.inGame();
  await t.back();
  const again = await open(PC);
  for (const [id, v] of Object.entries({ id: 'back_user', password: 'password1' })) await again.at(`login-${id}`).fill(v, { timeout: 40000 });
  await again.press('login-ok');
  await again.at('start').click({ timeout: 40000 });
  await again.inGame();
  await spend();
  const lost = page.locator('#online-lost button');
  check('종료를 묻는 동안 다른 기기에서 접속하면 그 안내가 맨 위에 보인다', await lost.waitFor({ timeout: 30000 }).then(() => true, () => false) && await lost.evaluate((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }));
  const asked = t.asked.length;
  await lost.tap();
  await page.locator('#select, #login').first().waitFor({ timeout: 40000 });
  check('이때 처음 화면으로는 경고 없이 돌아간다', t.asked.length === asked);
  await page.context().close();
  await again.page.context().close();
}

async function local() {
  const check = checks('back:menus');
  const t = await open(PHONE);
  const { page, at, press } = t;
  await make(t, '메뉴손님', 'swordsman');
  await press('start');
  await t.inGame();
  const full = await t.length();
  /** 창을 연 뒤 뒤로가기 한 번이면 그 창만 닫히고 종료 창은 뜨지 않아야 한다 */
  const closes = async (name, show, isOpen) => {
    await t.ui(show);
    await page.waitForTimeout(120);
    const was = await t.ui(isOpen);
    await t.back();
    check(`${name}: 뒤로가기가 창만 닫는다`, was && !(await t.ui(isOpen)) && (await t.exit()) === 0 && !(await t.paused()) && t.here());
    await t.back();
    check(`${name}: 닫은 뒤 한 번 더 누르면 종료를 묻는다`, (await t.exit()) === 1);
    await press('exit-stay');
  };
  for (const tab of ['bag', 'character', 'skill', 'shop', 'zone', 'rank']) await closes(`메뉴(${tab})`, `(ui) => ui.menu.open('${tab}')`, '(ui) => ui.menu.isOpen');
  await closes('설정', '(ui) => ui.settings.open()', '(ui) => ui.settings.isOpen');
  await closes('자동 물약', '(ui) => ui.potionPanel.open()', '(ui) => ui.potionPanel.isOpen');
  await closes('HUD 조절', '(ui) => ui.hudPanel.open()', '(ui) => ui.hudPanel.isOpen');
  await closes('마을 지도', '(ui) => ui.townMap.open()', '(ui) => ui.townMap.isOpen');
  await closes('팔도 지도', '(ui) => ui.worldMap.open()', '(ui) => ui.worldMap.isOpen');
  await closes('주민 대화', '(ui, g) => { const npc = g.world.map.town.npcs[0]; g.world.player.pos = { x: npc.pos.x, y: npc.pos.y + 1.2 }; g.talkTo(npc); }', '(ui) => ui.talk.isOpen');
  await closes('접힌 메뉴', '(ui) => { ui.menuOpen = true; ui.layout(); }', '(ui) => ui.menuOpen');

  // 겹친 창은 위의 것부터
  await t.ui(`(ui) => { ui.menu.open('bag'); ui.menu.confirm('시험', [], '확인', () => { window.__acted = true; }); }`).catch((e) => check('확인 창을 연다', false, String(e).slice(0, 200)));
  await t.back();
  check('메뉴 안의 확인 창은 그것만 취소된다', !(await page.locator('[data-id="dialog"]').count()) && (await t.ui('(ui) => ui.menu.isOpen')) && !(await page.evaluate(() => window.__acted)));
  await t.back();
  check('이어서 누르면 메뉴가 닫힌다', !(await t.ui('(ui) => ui.menu.isOpen')) && (await t.exit()) === 0);

  // --- 설정 위에 뜬 인증 코드 창 ---
  // 화면을 누르지 않고 두 번 넘게 물러나면 브라우저가 떠나므로 먼저 한 번 누른다.
  await t.touch();
  await t.ui('(ui) => { ui.menu.close(); ui.talk.close(); }');
  await t.ui(`(ui) => {
    ui.settings.open();
    const parts = ui.settings.accountPage.list, label = parts.find((o) => o.text === '인증 코드');
    parts.find((o) => o.input && o.y === label.y).emit('pointerdown');
  }`);
  const code = page.locator('#code-dialog');
  const shown = await code.count();
  await t.back();
  check('인증 코드 창에서 뒤로가기를 누르면 그 창만 닫히고 설정은 남는다', shown === 1 && (await code.count()) === 0 && (await t.ui('(ui) => ui.settings.isOpen')) && (await t.exit()) === 0);
  await t.back();
  check('한 번 더 누르면 설정이 닫힌다', !(await t.ui('(ui) => ui.settings.isOpen')) && (await t.exit()) === 0 && !(await t.paused()));
  await t.touch();
  await t.ui('(ui) => { ui.menu.close(); ui.talk.close(); }');
  check('창을 여닫아도 기록이 늘지 않는다', (await t.length()) === full, await t.length());

  // 이미 멈춰 있던 게임은 닫은 뒤에도 멈춰 있다
  await t.ui('(ui, g) => { g.paused = true; }');
  await t.back();
  await press('exit-stay');
  check('전부터 멈춰 있었으면 계속하기 뒤에도 그대로다', await t.paused());
  await t.ui('(ui, g) => { g.paused = false; }');

  // 지역을 옮기는 중
  await t.ui(`(ui, g) => { void g.travel('forest'); }`);
  await t.back();
  check('지역을 옮기는 동안에는 떠나지도 묻지도 않는다', t.here() && (await t.exit()) === 0);
  await until(() => t.ui('(ui, g) => !g.traveling'), 30000);
  await t.touch();
  await t.back();
  check('옮긴 뒤에는 다시 묻는다', (await t.exit()) === 1);
  // 쓰러졌을 때도 창이 위에 뜬다
  await press('exit-stay');
  await t.ui('(ui, g) => { ui.death.show(); }');
  await page.waitForTimeout(1000);
  await t.back();
  check('쓰러진 화면에서도 종료를 물을 수 있다', (await t.exit()) === 1 && (await at('exit-stay').isVisible()));
  await press('exit-stay');
  await t.ui('(ui, g) => { ui.death.hide(); }');

  // 이 기기에 저장하지 못할 때. 바뀐 것이 있어야 새로 쓴다.
  await t.back();
  await t.ui('(ui, g) => { g.world.player.gold += 7; }');
  await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await press('exit-save');
  check('브라우저의 저장 공간이 차면 나가지 않고 알린다', await until(async () => (await at('exit-warn').innerText().catch(() => '')).includes('저장하지 못해'), 4000) && (await t.playing()) && (await page.locator('#select').count()) === 0, await at('exit-warn').innerText().catch(() => ''));
  await page.evaluate(() => { Storage.prototype.setItem = window.__set; });
  await press('exit-save');
  check('다시 누르면 저장하고 나간다', await until(async () => (await at('farewell').count()) === 1) && (await at('farewell').innerText()).includes(SAVED));
  check('시험판은 이 브라우저에만 남는다는 안내를 함께 보인다', (await at('preview').innerText()).includes('이 브라우저에만'));
  check('캐릭터가 그대로 있다', (await at('picked-name').innerText()) === '메뉴손님');
  await page.goBack();
  check('나온 뒤의 뒤로가기는 평소처럼 앞 페이지로 간다', page.url() === 'about:blank' && t.asked.length === 0, page.url());
  await page.context().close();
}

async function tall() {
  const check = checks('back:tall');
  const t = await open(TALL);
  await t.page.locator('#rotate-stay').tap();
  await make(t, '세로손님');
  await t.press('start');
  await t.inGame();
  // 돌려 달라는 안내가 떠 있어도 종료 창이 그 위에 떠야 한다.
  await t.page.evaluate(() => document.getElementById('rotate').classList.remove('stay'));
  await t.back();
  const top = await t.at('exit-stay').evaluate((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b && r.left >= 0 && r.right <= innerWidth; });
  check('세로 화면의 안내 위에 종료 창이 뜬다', top);
  check('좁은 화면에서도 단추의 글자가 잘리지 않는다', await t.page.locator('#exit-dialog button').evaluateAll((all) => all.every((b) => { const text = document.createRange(); text.selectNodeContents(b); const [r, w] = [b.getBoundingClientRect(), text.getBoundingClientRect()]; return w.left >= r.left + 2 && w.right <= r.right - 2 && w.height < 30; })));
  await t.page.screenshot({ path: `${OUT}/back-5-tall.png` });
  await t.press('exit-stay');
  check('계속하기를 누르면 닫힌다', (await t.exit()) === 0);
  await t.page.context().close();
}

async function pc() {
  const check = checks('back:pc');
  const t = await open(PC);
  await make(t, '책상손님');
  await t.press('start');
  await t.inGame();
  await t.back();
  await t.page.keyboard.press('i');
  check('종료를 묻는 동안 단축키로 다른 창이 열리지 않는다', (await t.exit()) === 1 && !(await t.ui('(ui) => ui.menu.isOpen')));
  await t.page.screenshot({ path: `${OUT}/back-6-pc.png` });
  await t.page.keyboard.press('Escape');
  check('Esc로 닫힌다', (await t.exit()) === 0 && !(await t.paused()));
  await t.page.keyboard.press('i');
  check('닫은 뒤에는 단축키가 다시 듣는다', await t.ui('(ui) => ui.menu.isOpen'));
  await t.page.keyboard.press('i');
  await t.back();
  check('종료를 묻는 창이 글자판의 초점을 받는다', await until(() => t.page.evaluate(() => document.activeElement?.dataset.id === 'exit-stay')));
  await t.page.keyboard.press('Tab');
  await t.page.keyboard.press('Enter');
  check('글자판만으로 저장하고 종료할 수 있다', await until(async () => (await t.at('farewell').count()) === 1));
  await t.page.context().close();
}

try {
  for (const [name, run] of Object.entries(ONLINE ? { online } : { local, tall, pc })) await run().catch((e) => checks(`back:${name}`)('끝까지 실행된다', false, String(e).slice(0, 600)));
  checks('back')('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await web.close();
  await http?.stop();
  await db?.stop();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
