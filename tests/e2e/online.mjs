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
process.env.VITE_ONLINE_URL = 'http://127.0.0.1:55480';
process.env.VITE_ONLINE_KEY = 'test-public-key';
const db = await startDb(55434);
const http = await startHttp(db, 55480);
await build({ mode: 'online', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const web = await preview({ mode: 'online', build: { outDir: dist }, preview: { port: 55481, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const URL_ = 'http://127.0.0.1:55481/?debug';
const errors = [];
const { control } = http;
const invite = async (role = 'player') => (await db.pool.query(`select private.new_invite(null, $1, 1, 7, '') as code`, [role])).rows[0].code;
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
  const code = await invite();
  const phone = await device(PHONE, `#invite=${code}`);
  await at(phone, 'login-ok').waitFor({ timeout: 40000 });
  check('초대 링크로 열면 가입 화면에 코드가 채워져 있다', (await at(phone, 'login-code').inputValue()) === code);
  check('검색에 나오지 않게 하는 표시가 있다', (await phone.locator('meta[name="robots"]').getAttribute('content')) === 'noindex, nofollow');
  await phone.screenshot({ path: `${OUT}/online-join-phone.png` });
  const visible = await phone.evaluate(() => {
    const s = document.querySelector('#login .stage');
    return [...document.querySelectorAll('#login input, #login button')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 40 && r.bottom <= innerHeight; }) && s.scrollWidth <= s.clientWidth + 1;
  });
  check('작은 휴대폰에서도 입력란과 단추가 화면을 넘치지 않고 누를 만큼 크다', visible);
  await fill(phone, { id: 'hong_gd', password: 'password1', again: 'password2' });
  check('비밀번호 확인이 다르면 알린다', (await at(phone, 'login-warn').textContent()).includes('다릅니다'));
  await fill(phone, { again: 'password1', code: 'AAAA-AAAA-AAAA' });
  check('틀린 초대 코드는 서버가 거절한다', await until(async () => (await at(phone, 'login-warn').textContent()).includes('초대 코드')));
  await fill(phone, { code });
  await phone.waitForSelector('#select .stage', { timeout: 20000 });
  check('가입하면 바로 캐릭터 화면으로 들어가고 주소에서 코드가 지워진다', !(await phone.evaluate(() => location.hash)) && (await phone.locator('#select .account').textContent()).includes('hong_gd'));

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
  await phone.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.autoHunt.enabled) world.toggleAutoHunt(); });
  const hunted = await until(async () => { const { level, state } = await row('검은매'); return level > 1 || state.exp > 0; }, 45000);
  const { level, state } = await row('검은매');
  check('실제로 사냥하면 서버에 경험치가 쌓인다', hunted, `레벨 ${level}, 경험치 ${state.exp}, 처치 ${state.progress.forest.kills}`);
  check('정상 사냥에서 거절된 것이 없다', (await db.pool.query('select count(*)::int as n from private.play_rejects')).rows[0].n === 0);
  await fund('검은매', 100000);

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
  check('다시 이어지면 밀린 일이 한 번만 처리되고 알림이 사라진다', (await until(async () => (await goldOf('검은매')) === base - one, 20000)) && (await until(async () => (await tablet.locator('#online-wait').count()) === 0)));
  control.expireAll();
  await buy(tablet, 1);
  check('로그인 표가 끝나도 스스로 바꾸어 이어 간다', await until(async () => (await goldOf('검은매')) === base - one * 2, 20000));

  // --- 나가기, 새로 고침, 로그아웃 ---
  await buy(tablet, 1);
  check('나갈 때는 저장이 끝난 뒤에 나간다', (await tablet.evaluate(() => window.__game.scene.getScene('Game').leave())) === true && (await goldOf('검은매')) === base - one * 3);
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
  await at(tablet, 'delete').click();
  await at(tablet, 'answer').fill('삭제');
  await at(tablet, 'dialog-ok').click();
  check('캐릭터를 지우면 목록이 빈다', await until(async () => (await tablet.locator('#select [data-id="start"]').count()) === 0 && !(await row('흰매'))));
  await at(tablet, 'sign-out').click();
  await at(tablet, 'login-ok').waitFor({ timeout: 40000 });
  check('로그아웃하면 로그인 화면으로 돌아가고, 기기에 로그인 정보가 없다', await tablet.evaluate(() => localStorage.getItem('chosun-online-session') === null));
  check('브라우저 오류가 없다', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('끝까지 실행된다', false, String(e).slice(0, 600));
} finally {
  await browser.close();
  await web.close();
  await http.stop();
  await db.stop();
  rmSync(dist, { recursive: true, force: true });
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
