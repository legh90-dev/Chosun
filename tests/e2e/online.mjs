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
const grow = (page, gold) => page.evaluate((g) => {
  const scene = window.__game.scene.getScene('Game');
  scene.world.player.gold = g;
  return scene.persist();
}, gold);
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
  await phone.evaluate(() => {
    const scene = window.__game.scene.getScene('Game');
    const { world } = scene;
    world.monsters = [];
    world.player.gainExp(5000);
    world.player.gold = 4321;
    world.player.inventory.add('hpPotion', 7);
    scene.persist();
  });
  const before = await player(phone);
  check('사냥 중에도 10초 안팎으로 서버에 저장된다', await until(async () => Number((await row('검은매')).gold) >= 4321, 16000), `레벨 ${(await row('검은매')).level}`);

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
  check('다른 기기에서 같은 캐릭터를 이어서 한다', after.name === '검은매' && after.level === before.level && after.gold >= before.gold && after.bag === before.bag, JSON.stringify(after));
  await grow(phone, 1);
  check('앞의 기기는 다른 곳에서 접속했다고 알리고 멈춘다', await phone.waitForSelector('#online-lost', { timeout: 20000 }).then(() => true, () => false));
  await phone.screenshot({ path: `${OUT}/online-taken-phone.png` });
  check('앞의 기기가 새 기록을 덮지 못했다', Number((await row('검은매')).gold) >= 4321);

  // --- 끊김 ---
  control.down = true;
  await grow(tablet, 9000);
  check('연결이 끊기면 저장을 기다린다고 알린다', await tablet.waitForSelector('#online-wait', { timeout: 30000 }).then(() => true, () => false));
  const left = await tablet.evaluate(() => window.__game.scene.getScene('Game').leave());
  check('저장되지 않은 채로는 나가지 않는다', left === false && (await tablet.evaluate(() => window.__game.scene.isActive('Game'))));
  control.down = false;
  check('다시 이어지면 밀린 기록이 저장되고 알림이 사라진다', (await until(async () => Number((await row('검은매')).gold) >= 9000, 20000)) && (await until(async () => (await tablet.locator('#online-wait').count()) === 0)));
  control.expireAll();
  await grow(tablet, 9500);
  check('로그인 표가 끝나도 스스로 바꾸어 이어 간다', await until(async () => Number((await row('검은매')).gold) >= 9500, 20000));

  // --- 나가기, 새로 고침, 로그아웃 ---
  await grow(tablet, 12000);
  check('나갈 때는 저장이 끝난 뒤에 나간다', (await tablet.evaluate(() => window.__game.scene.getScene('Game').leave())) === true && Number((await row('검은매')).gold) >= 12000);
  await at(tablet, 'start').waitFor({ timeout: 20000 });
  await at(tablet, 'rename').click();
  await at(tablet, 'answer').fill('흰매');
  await at(tablet, 'dialog-ok').click();
  check('이름을 서버에서 바꾼다', await until(async () => (await at(tablet, 'picked-name').textContent()) === '흰매' && !!(await row('흰매'))));
  await at(tablet, 'start').click();
  await inGame(tablet);
  await grow(tablet, 15000);
  await tablet.reload();
  await at(tablet, 'start').waitFor({ timeout: 40000 });
  check('새로 고쳐도 로그인이 이어지고, 닫는 순간의 기록까지 남는다', Number((await row('흰매')).gold) >= 15000);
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
