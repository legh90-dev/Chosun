/**
 * Vercel 프리뷰에 올리는 시험판(dist-preview)이 서버와 정말 끊겨 있는지, 그러면서 볼 것은 다 보이는지 실제 브라우저로 확인한다.
 * 시험판의 주소가 아닌 곳으로 나가려는 요청은 모두 적고 막는다. 운영 서버에는 어떤 요청도 닿지 않는다.
 * 사용법: npm run test:preview
 *         PREVIEW_URL=https://... node tests/e2e/preview.mjs   올라간 배포를 그대로 확인
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
const NOTE = '현재는 개발용 시험판입니다. 온라인 기능은 사용할 수 없습니다.';
const LIVE = 'https://wqehwzaaadofurtjfqwy.supabase.co';
let failed = 0;
const PORT = 4290;
const server = process.env.PREVIEW_URL ? null : await preview({ build: { outDir: 'dist-preview' }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
const HOME = process.env.PREVIEW_URL ?? `http://127.0.0.1:${PORT}/`;
const browser = await chromium.launch();

const DEVICES = {
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true },
  pc: { viewport: { width: 1366, height: 768 }, hasTouch: true },
};

async function run(name, options) {
  const check = (what, ok, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  [${name}] ${what}${detail ? `  (${detail})` : ''}`);
  };
  const outside = [], sent = [], errors = [], sockets = [];
  const context = await browser.newContext(options);
  const ours = (url) => new URL(url).origin === new URL(HOME).origin;
  await context.route((url) => /^https?:/.test(url.href) && !ours(url.href), (route) => route.abort());
  // 옛 프리뷰에서 로그인한 적이 있는 브라우저를 흉내 낸다. 남아 있는 로그인 정보도 쓰지 않아야 한다.
  await context.addInitScript(() => localStorage.setItem('chosun-online-session', JSON.stringify({ access: 'old', refresh: 'old', until: Date.now() + 1e9 })));
  const page = await context.newPage();
  page.on('request', (r) => {
    if (!/^https?:/.test(r.url())) return;
    if (!ours(r.url())) outside.push(`${r.method()} ${r.url()}`);
    if (r.method() !== 'GET') sent.push(`${r.method()} ${r.url()}`);
  });
  page.on('websocket', (w) => sockets.push(w.url()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const game = (fn, arg) => page.evaluate(fn, arg);
  const at = (id) => page.locator(`[data-id="${id}"]`);
  const shot = (what) => page.screenshot({ path: `${OUT}/preview-${name}-${what}.png` });
  const arrived = (town) => page.waitForFunction((t) => { const s = window.__game.scene.getScene('Game'); return (s.world.map.town?.id ?? s.world.zone.id) === t && !s.traveling; }, town, { timeout: 30000 }).then(() => true, () => false);
  const say = async (id) => {
    await game((n) => { const ui = window.__game.scene.getScene('UI'), g = window.__game.scene.getScene('Game'); ui.menu.close(); const npc = g.world.map.town.npcs.find((v) => v.id === n); g.world.player.pos = { x: npc.pos.x, y: npc.pos.y + 1.2 }; g.talkTo(npc); }, id);
    await page.waitForSelector('#town-dialog.open');
  };
  const pick = (text) => page.locator('#town-dialog button', { hasText: text }).first().tap();
  const note = async () => (await at('preview-note').count()) === 1 && (await at('preview-note').innerText()).includes(NOTE);
  try {
    // --- 처음 화면 ---
    await page.goto(`${HOME}?debug#invite=OLD-CODE`);
    await page.waitForSelector('#select .stage', { timeout: 40000 });
    check('로그인 화면 없이 캐릭터 화면이 열리고, 시험판임을 알린다', !(await page.locator('#login').count()) && (await at('preview').innerText()).includes(NOTE) && (await page.locator('#preview-badge').isVisible()) && (await page.title()).startsWith('[시험판]'));
    check('저장되는 곳이 이 브라우저뿐임을 밝힌다', (await at('preview').innerText()).includes('이 브라우저에만'));
    // 로그인과 가입은 모양만 볼 수 있다. 진짜 인증이 아님을 밝히고, 눌러도 아무것도 보내지 않는다.
    await at('preview-login').tap();
    const warned = async () => (await at('login-warn').innerText()) === NOTE && (await page.locator('#login').count()) === 1;
    check('로그인 화면의 모양이 보이고 시험판임을 밝힌다', (await at('trial-note').innerText()).includes(NOTE) && (await page.locator('#login input').count()) === 2 && (await page.locator('#login .gc-logo').evaluate((e) => e.decode().then(() => e.naturalWidth))) > 0);
    await shot('login');
    await at('login-ok').tap();
    check('빈칸으로 누르면 적으라고 알린다', (await at('login-warn').innerText()).includes('모두 적어'));
    await at('login-id').fill('tester_01');
    await at('login-password').fill('made-up-word');
    const quiet = sent.length + outside.length;
    await at('login-ok').tap();
    check('로그인을 눌러도 안내만 나오고 들어가지지 않는다', await warned());
    await at('trial-busy').tap();
    check('확인 중의 모양을 볼 수 있고 그동안 누를 수 없다', (await at('login-ok').isDisabled()) && (await at('login-ok').innerText()).includes('확인하고'));
    await at('trial-error').tap();
    check('오류의 모양은 예시임을 밝힌다', (await at('login-warn').innerText()).includes('예시'));
    await at('trial-idle').tap();
    await at('login-other').tap();
    await at('login-again').fill('other-word');
    check('가입 화면의 모양이 보인다', (await page.locator('#login input').evaluateAll((l) => l.map((e) => e.name).join())) === 'id,password,again');
    await shot('join');
    await at('login-ok').tap();
    check('비밀번호가 다르면 알린다', (await at('login-warn').innerText()).includes('다릅니다'));
    await at('login-again').fill('made-up-word');
    await at('login-ok').tap();
    check('동의하지 않으면 알린다', (await at('login-warn').innerText()).includes('동의'));
    await at('login-agree').tap();
    await at('login-ok').tap();
    check('가입을 눌러도 안내만 나온다', await warned());
    check('두 단추를 눌러도 나간 요청이 없고 적은 것을 저장하지 않는다', sent.length + outside.length === quiet && !(await game(() => JSON.stringify({ ...localStorage }).includes('tester_01'))));
    await at('trial-close').tap();
    check('닫으면 캐릭터 화면으로 돌아온다', !(await page.locator('#login').count()) && (await page.locator('#select').count()) === 1);
    if (!(await at('name').count())) await at('new').tap();
    await at('class-archer').tap();
    await at('name').fill('시험손님');
    await at('make').tap();
    check('캐릭터를 만들고 고르는 화면이 보인다', (await at('picked-name').innerText()) === '시험손님' && (await page.locator('#select .figure img').evaluate((i) => i.decode().then(() => i.naturalWidth))) > 0);
    await at('rename').tap();
    await at('answer').fill('시험나그네');
    await at('dialog-ok').tap();
    check('이름 바꾸기는 이 브라우저 안에서 된다', (await at('picked-name').innerText()) === '시험나그네');
    await at('new').tap();
    await at('class-swordsman').tap();
    await at('name').fill('지울사람');
    await at('make').tap();
    await at('delete').tap();
    await at('answer').fill('삭제');
    await at('dialog-ok').tap();
    check('캐릭터 지우기도 이 브라우저 안에서 된다', (await page.locator('#select .entry:not(.new)').count()) === 1);
    await shot('select');
    await at('start').tap();
    await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 40000 });

    // --- 청운마을 ---
    check('청운마을에서 시작한다', await arrived('cheongun'));
    await page.waitForTimeout(2500);
    await shot('town');
    for (const [id, text, what] of [['keeper', '공유 창고 열기', '창고'], ['board', '랭킹', '랭킹']]) {
      await say(id);
      await pick(text);
      check(`${what} 창에는 안내만 보인다`, await note());
      await shot(what === '창고' ? 'storage' : 'rank');
      await at('close').tap();
    }
    await say('board');
    await pick('게시판 보기');
    await page.waitForSelector('#menu .post-line');
    check('게시판의 소식은 읽을 수 있고 글쓰기는 없다', !(await at('board-write').count()));
    const shut = [];
    for (const id of ['rank', 'free', 'trade']) { await at(`board-${id}`).tap(); shut.push((await note()) && !(await at('board-write').count())); }
    check('자유게시판, 매매, 랭킹 묶음은 안내만 보인다', shut.every(Boolean), shut.join());
    await at('close').tap();
    await say('smith');
    await pick('장비 강화하기');
    check('강화 화면이 보인다', await game(() => window.__game.scene.getScene('UI').menu.tab === 'forge'));
    await at('close').tap();

    // 상점과 가방
    await game(() => { window.__game.scene.getScene('Game').world.player.gold = 5000; });
    await say('grocer');
    await pick('물약과 잡화 사기');
    await page.locator('#menu [data-id="buy"]').first().tap();
    if (await at('ok').count()) await at('ok').first().tap();
    check('상점에서 물건을 산다', (await game(() => window.__game.scene.getScene('Game').world.player.gold)) < 5000);
    await shot('shop');
    await at('tab-bag').tap();
    await page.locator('#menu .tabs button', { hasText: '소모품' }).tap();
    check('가방이 보인다', (await page.locator('#menu .cell').count()) > 0);
    await shot('bag');
    await at('close').tap();

    // --- 한양 ---
    await say('station');
    await pick('한양으로 가기');
    check('역참에서 한양 종로로 간다', await arrived('jongno'));
    await page.waitForTimeout(2500);
    await shot('jongno');
    await say('bellman');
    check('종지기가 말을 한다', (await page.locator('#town-dialog .words').innerText()).length > 5);
    await at('talk-close').tap();
    const spots = [];
    for (const to of ['sungnyemun', 'hangang', 'sungnyemun', 'jongno', 'yukjo', 'jongno', 'hunryeon']) {
      const door = await game((t) => { const { world } = window.__game.scene.getScene('Game'); const p = world.map.portals.find((v) => v.to === t); if (p) world.player.pos = { ...p.pos }; return Boolean(p); }, to);
      const ok = door && (await arrived(to));
      if (!ok) spots.push(to);
      if (ok && !['jongno'].includes(to)) { await page.waitForTimeout(1500); await shot(to); }
    }
    check('숭례문, 한강 나루, 육조거리, 훈련원을 문으로 오간다', spots.length === 0, spots.join());
    // 넓은 지도를 열고 닫는다
    await game(() => window.__game.scene.getScene('UI').townMap.open());
    await page.waitForSelector('#town-map.open');
    check('넓은 지도가 열린다', (await at('map-title').innerText()).includes('훈련원'), await at('map-title').innerText());
    await at('map-close').tap();
    check('넓은 지도가 닫힌다', !(await page.locator('#town-map.open').count()));

    // --- 사냥 ---
    await game(() => window.__game.scene.getScene('Game').travel('forest'));
    check('사냥터로 간다', await arrived('forest'));
    await game(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.autoHunt.enabled) world.toggleAutoHunt(); });
    const before = await game(() => { const { player: p } = window.__game.scene.getScene('Game').world; return p.level * 1e6 + p.exp; });
    const grew = await page.waitForFunction((b) => { const { player: p } = window.__game.scene.getScene('Game').world; return p.level * 1e6 + p.exp > b; }, before, { timeout: 45000 }).then(() => true, () => false);
    check('사냥하면 화면 안에서 경험치가 오른다', grew);
    // 온라인 게임은 20초마다 보고하고 창을 떠날 때 비콘을 보낸다. 둘 다 없어야 한다.
    await page.waitForTimeout(23000);
    await shot('hunt');
    check('시험판 표시는 누름을 가로막지 않고 화면 안에 있다', await game(() => { const b = document.querySelector('#preview-badge'), r = b.getBoundingClientRect(); return getComputedStyle(b).pointerEvents === 'none' && r.top >= 0 && r.left >= 0; }));
    await game(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
    await page.reload();
    await page.waitForSelector('#select .stage', { timeout: 40000 });
    check('다시 열어도 이 브라우저의 캐릭터가 남아 있다', (await at('picked-name').innerText()) === '시험나그네');
    check('남아 있던 온라인 로그인 정보는 건드리지 않고 쓰지도 않는다', await game(() => localStorage.getItem('chosun-online-session').includes('old')));

    // --- 요청 ---
    check('다른 주소로 나가려 한 요청이 하나도 없다', outside.length === 0, outside.slice(0, 3).join(' '));
    check('무엇을 보내는 요청(POST, PATCH, DELETE 등)이 하나도 없다', sent.length === 0, sent.slice(0, 3).join(' '));
    check('웹소켓이 열리지 않는다', sockets.length === 0, sockets.join());
    check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));

    // --- 마지막 빗장: 코드가 일부러 보내려 해도 브라우저가 막는다 ---
    const barred = await game(async (live) => {
      const seen = [];
      document.addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective));
      const tries = [`${live}/rest/v1/rpc/ranking`, `${live}/functions/v1/signup`, `${live}/auth/v1/token`];
      const got = await Promise.all(tries.map((u) => fetch(u, { method: 'POST', body: '{}' }).then(() => 'sent', () => 'blocked')));
      navigator.sendBeacon(`${live}/functions/v1/play`, '{}');
      try { new WebSocket(live.replace('https', 'wss')); } catch { /* 여는 순간 막히기도 한다 */ }
      await new Promise((r) => setTimeout(r, 300));
      return { got, seen: seen.filter((d) => d === 'connect-src').length };
    }, LIVE);
    check('운영 주소로 일부러 보내도 브라우저가 막는다', barred.got.every((g) => g === 'blocked') && barred.seen === 5 && outside.length === 0, JSON.stringify([barred, outside]));
    // 감시가 헛돌지 않는지: 막는 장치가 없는 빈 화면에서 같은 요청을 하면 여기에 적혀야 한다(위에서 막으므로 서버에는 닿지 않는다).
    const caught = [];
    const bare = await context.newPage();
    bare.on('request', (r) => caught.push(r.url()));
    await bare.evaluate((u) => fetch(u, { method: 'POST', mode: 'no-cors' }).catch(() => undefined), `${LIVE}/rest/v1/rpc/ranking`);
    check('요청 감시가 실제로 요청을 잡아낸다', caught.some((u) => u.startsWith(LIVE)), caught.join());
  } catch (e) {
    await shot('fail').catch(() => undefined);
    check('끝까지 실행한다', false, String(e).slice(0, 400));
  }
  await context.close();
}

await Promise.all(Object.entries(DEVICES).map(([name, options]) => run(name, options)));
await browser.close();
await server?.close();
console.log(failed ? `실패 ${failed}` : '모두 통과');
process.exit(failed ? 1 : 0);
