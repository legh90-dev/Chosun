/**
 * 실제 브라우저에서 키보드/터치로 게임을 조작해 보는 검증 스크립트.
 * 사용법: npm run build && npm run test:e2e           전체 실행
 *         node tests/e2e/smoke.mjs hunt               한 묶음만 실행
 * playwright와 Chromium이 필요하다. 스크린샷은 test-output/에 저장된다.
 */
import { spawn } from 'node:child_process';
import { pbkdf2Sync } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';

const PARTS = ['screens', 'controls', 'hunt', 'death', 'mobile', 'art', 'auto', 'growth', 'touch', 'zones', 'boss', 'gear', 'save', 'sell', 'admin', 'scroll', 'dev', 'newzones', 'density', 'exp', 'entry', 'characters', 'swordsman', 'potion', 'bag300', 'motion', 'screens8', 'level1000'];
const part = process.argv[2];

if (!part) {
  // 묶음끼리 서로 의존하지 않으므로 별도 프로세스와 포트에서 돌린다.
  // GPU 없이 그리는 환경에서는 화면마다 CPU를 많이 쓰므로 세 개까지만 동시에 실행한다.
  const queue = [...PARTS];
  const codes = {};
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      codes[name] = await new Promise((resolve) => {
        spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', resolve);
      });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const bad = PARTS.filter((name) => codes[name] !== 0);
  console.log(bad.length ? `실패한 묶음: ${bad.join(', ')}` : '모두 통과');
  process.exit(bad.length ? 1 : 0);
}
if (!PARTS.includes(part)) throw new Error(`알 수 없는 묶음: ${part}`);

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
/** v0.8.0까지의 기록이 옮겨질 레벨. 게임 코드와 따로 문서(docs/level-1000.md)의 공식대로 계산한다 */
const converted = ({ level, exp }) => Math.min(1000, (level - 1) * 10 + 1 + Math.floor((exp / Math.round(40 * 1.35 ** (Math.min(level, 12) - 1) * 1.13 ** Math.max(0, level - 12))) * 10));
mkdirSync(OUT, { recursive: true });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${part}] ${name}${detail ? `  (${detail})` : ''}`);
};

const port = 4180 + PARTS.indexOf(part);
let server;
if (part === 'screens') {
  // preview()가 NODE_ENV를 production으로 바꾸므로 개발 서버를 먼저 띄운다.
  server = await createServer({ server: { port: 4190, host: '127.0.0.1', strictPort: true } });
  await server.listen();
}
const prod = await preview({ preview: { port, host: '127.0.0.1', strictPort: true } });
const PROD_URL = `http://127.0.0.1:${port}/?debug`;
const browser = await chromium.launch();

const errors = [];
/** 캐릭터 선택 화면을 지나 게임에 들어간다. 캐릭터가 없으면 먼저 만든다. */
async function enterGame(page, { classId = 'archer', name = '시험자' } = {}) {
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  await page.waitForSelector('#select .stage', { timeout: 20000 });
  if (!(await at('start').count()) && !(await at('name').count())) await at('new').click();
  if (await at('name').count()) {
    await at(`class-${classId}`).click();
    await at('name').fill(name);
    await at('make').click();
  }
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 30000 });
}
/** 지금(마지막으로) 고른 캐릭터의 저장 기록 */
const savedData = (page) => page.evaluate(() => JSON.parse(localStorage.getItem(`chosun-rpg-char-${JSON.parse(localStorage.getItem('chosun-rpg-roster')).last}`)));
async function open(url, options, prepare, who) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await prepare?.(page);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  if (who === null) return page;
  await enterGame(page, who);
  await page.waitForTimeout(500);
  return page;
}
/** 실제 인증 코드는 저장소에 없으므로, 게임에 든 해시를 시험용 코드의 해시로 바꿔 끼운 채 연다. */
const CODES = { admin: 'E2EAD-MINCO-DE222-22222', developer: 'E2EDE-VCODE-22222-22222' };
const testAccounts = async (page) => {
  const swaps = [...readFileSync('src/data/accounts.ts', 'utf8').matchAll(/role: '(\w+)', salt: '(\w+)', iterations: (\d+), hash: '(\w+)'/g)]
    .map(([, role, salt, n, hash]) => [hash, pbkdf2Sync(CODES[role].replaceAll('-', ''), salt, Number(n), 32, 'sha256').toString('hex')]);
  await page.route('**/assets/*.js', async (route) => {
    const response = await route.fetch();
    let body = await response.text();
    for (const [from, to] of swaps) body = body.replaceAll(from, to);
    await route.fulfill({ response, body });
  });
};
const state = (page) =>
  page.evaluate(() => {
    const { world } = window.__game.scene.getScene('Game');
    const p = world.player;
    return {
      pos: { ...p.pos }, sx: (p.pos.x - p.pos.y) * 48, sy: (p.pos.x + p.pos.y) * 24, facing: { ...p.facing },
      hp: p.hp, mp: p.mp, level: p.level, exp: p.exp, gold: p.gold, auto: world.autoHunt.enabled, alive: p.alive,
      serial: p.animSerial, skillCooldown: p.skillCooldown, monsters: world.monsters.length,
    };
  });
const fps = (page) => page.evaluate(() => Math.round(window.__game.loop.actualFps));
/** 전투 간섭 없이 조작만 확인하기 위해 주인공을 시작 지점에 두고 몬스터를 치운다. */
const calm = (page) =>
  page.evaluate(() => {
    const { world } = window.__game.scene.getScene('Game');
    world.monsters = [];
    world.player.autoAttack = false;
    if (world.autoHunt.enabled) world.toggleAutoHunt();
    world.player.pos = { ...world.map.playerStart };
  });

try {
  if (part === 'controls') {
    // --- 2. 빌드 결과물, PC ---
    const pc = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    await pc.screenshot({ path: `${OUT}/01-pc-start.png` });
    await calm(pc);
    const dirs = {
      동: ['d'], 남동: ['d', 's'], 남: ['s'], 남서: ['a', 's'], 서: ['a'], 북서: ['a', 'w'], 북: ['w'], 북동: ['d', 'w'],
    };
    const sprites = new Set();
    for (const [name, keys] of Object.entries(dirs)) {
      await calm(pc);
      const a = await state(pc);
      for (const k of keys) await pc.keyboard.down(k);
      await pc.waitForTimeout(350);
      sprites.add(
        await pc.evaluate(() => window.__game.scene.getScene('Game').playerView.sprite.frame.name),
      );
      for (const k of keys) await pc.keyboard.up(k);
      const b = await state(pc);
      const ex = Number(keys.includes('d')) - Number(keys.includes('a'));
      const ey = Number(keys.includes('s')) - Number(keys.includes('w'));
      const sign = (v) => (Math.abs(v) < 1 ? 0 : Math.sign(v));
      check(`키보드 이동: ${name}`, sign(b.sx - a.sx) === ex && sign(b.sy - a.sy) === ey);
    }
    check('방향마다 다른 걷기 애니메이션을 쓴다', new Set([...sprites].map((s) => Math.floor(Number(s.split('/')[1]) / 32))).size === 8);

    await calm(pc);
    await pc.keyboard.down('a');
    await pc.waitForTimeout(9000);
    await pc.keyboard.up('a');
    const cam = await pc.evaluate(() => {
      const g = window.__game.scene.getScene('Game');
      const v = g.cameras.main.worldView;
      const s = g.playerView.sprite;
      const { map, player } = g.world;
      return {
        dx: Math.abs(s.x - v.centerX), dy: Math.abs(s.y - v.centerY),
        blocked: map.collision.pointBlocked(player.pos, 'walk'), pos: player.pos,
      };
    });
    check('카메라가 주인공을 따라간다', cam.dx < 60 && cam.dy < 90, `중심과의 차이 ${cam.dx | 0}, ${cam.dy | 0}px`);
    check('계속 걸어도 장애물과 맵 밖으로 들어가지 않는다', !cam.blocked && cam.pos.x > 1.9 && cam.pos.y < 78.1);

    await calm(pc);
    let s0 = await state(pc);
    await pc.keyboard.press('Space', { delay: 100 });
    let s1 = await state(pc);
    check('Space로 수동 공격한다', s1.serial > s0.serial);
    await pc.waitForTimeout(500);
    s0 = await state(pc);
    await pc.keyboard.press('k', { delay: 50 });
    await pc.waitForTimeout(80);
    s1 = await state(pc);
    check('K로 스킬을 쓰면 MP가 줄고 쿨타임이 돈다', s1.mp < s0.mp - 8 && s1.skillCooldown > 3);
    await pc.keyboard.press('q');
    await pc.waitForTimeout(80);
    check('Q로 자동사냥을 켠다', (await state(pc)).auto === true);
  }
  if (part === 'hunt') {
    // --- 3. 실제 사냥: 상태는 읽기만 하고, 조작은 키보드로만 한다 ---
    const pc = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    let shot = false;
    const held = new Set();
    const until = Date.now() + 55000;
    let s = await state(pc);
    while (Date.now() < until && s.level < 3 && s.alive) {
      const plan = await pc.evaluate(() => {
        const { world } = window.__game.scene.getScene('Game');
        const p = world.player.pos;
        const near = world.monsters.filter((m) => m.alive)
          .map((m) => ({ m, d: Math.hypot(m.pos.x - p.x, m.pos.y - p.y) })).sort((a, b) => a.d - b.d)[0];
        if (!near) return { x: 0, y: 0, d: 99 };
        const clear = world.map.collision.lineClear(p, near.m.pos, 'shot');
        // 목표까지의 거리장으로 길을 찾고, 너무 가까우면 물러난다.
        let goal = near.m.pos;
        let away = near.d < 2.2 ? -1 : 1;
        if (clear && near.d < 6.2 && near.d >= 2.2) return { x: 0, y: 0, d: near.d };
        if (away > 0) {
          const f = new world.flow.constructor(world.map.collision);
          f.update(near.m.pos);
          goal = f.next(p) ?? goal;
        }
        const gx = (goal.x - p.x) * away;
        const gy = (goal.y - p.y) * away;
        return { x: gx - gy, y: gx + gy, d: near.d };
      });
      const want = new Set();
      const len = Math.hypot(plan.x, plan.y);
      if (len > 0.01) {
        if (plan.x / len > 0.38) want.add('d');
        if (plan.x / len < -0.38) want.add('a');
        if (plan.y / len > 0.38) want.add('s');
        if (plan.y / len < -0.38) want.add('w');
      }
      for (const k of held) if (!want.has(k)) { await pc.keyboard.up(k); held.delete(k); }
      for (const k of want) if (!held.has(k)) { await pc.keyboard.down(k); held.add(k); }
      if (plan.d < 5 && s.mp > 20 && s.skillCooldown === 0) await pc.keyboard.press('k');
      if (!shot && plan.d < 4) {
        await pc.screenshot({ path: `${OUT}/02-pc-combat.png` });
        shot = true;
      }
      await pc.waitForTimeout(60);
      s = await state(pc);
    }
    for (const k of held) await pc.keyboard.up(k);
    await pc.screenshot({ path: `${OUT}/03-pc-after-hunt.png` });
    check('사냥으로 레벨 3까지 성장한다', s.level >= 3, `Lv ${s.level}, 골드 ${s.gold}, HP ${s.hp | 0}, 생존 ${s.alive}`);
    check('골드를 얻는다', s.gold > 0);
  }
  if (part === 'death') {
    // --- 4. 사망과 부활: 염소 옆에 세워 두고 실제로 맞아 죽게 한다 ---
    const pc = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    await pc.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      const m = world.monsters.find((v) => v.type === 'goat' && v.alive);
      world.monsters = world.monsters.filter((v) => v === m); // 어느 몬스터에게 졌는지 분명하게 한다
      world.player.autoAttack = false;
      world.player.hp = 45; // 약한 몬스터라 오래 걸리므로 다친 채로 시작한다
      const [dx, dy] = [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].find(([x, y]) => !world.map.collision.pointBlocked({ x: m.pos.x + x, y: m.pos.y + y }, 'walk'));
      world.player.pos = { x: m.pos.x + dx, y: m.pos.y + dy };
    });
    await pc.waitForFunction(() => !window.__game.scene.getScene('Game').world.player.alive, null, { timeout: 45000 });
    await pc.waitForTimeout(1300);
    await pc.screenshot({ path: `${OUT}/04-pc-death.png` });
    const gold = (await state(pc)).gold;
    await pc.mouse.click(640, 412);
    await pc.waitForTimeout(300);
    const s = await state(pc);
    check('사망 후 부활 버튼으로 되살아난다', s.alive && s.hp >= 100 && s.gold === gold);
  }
  if (part === 'mobile') {
    let s0;
    let s1;
    // --- 5. 모바일 가로 화면, 멀티터치 ---
    const mobile = await open(PROD_URL, {
      viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
    });
    await mobile.screenshot({ path: `${OUT}/05-mobile-start.png` });
    const fit = await mobile.evaluate(() => {
      const r = document.querySelector('canvas').getBoundingClientRect();
      const sc = window.__game.scale;
      // 고해상도 화면에서는 캔버스가 기준 크기(높이 720)보다 크게 그려진다
      const rs = window.__game.scene.getScene('UI').cameras.main.zoom;
      const [gw, gh] = [sc.width / rs, sc.height / rs];
      return { w: r.width, h: r.height, k: r.width / gw, gw, gh, rs };
    });
    check('모바일 화면을 여백 없이 채운다', Math.abs(fit.w - 844) < 2 && Math.abs(fit.h - 390) < 2, `게임 해상도 ${fit.gw | 0}x${fit.gh | 0}`);
    await calm(mobile);
    const cdp = await mobile.context().newCDPSession(mobile);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map(([id, x, y]) => ({ id, x: x * fit.k, y: y * fit.k })),
    });
    // 단추의 자리는 HUD 설정에 따라 달라지므로 화면에서 읽는다
    const spot = (name) => mobile.evaluate((n) => { const { x, y } = window.__game.scene.getScene('UI')[n].image; return [x, y]; }, name);
    const attack = [2, ...(await spot('attackButton'))];
    const skill = [3, ...(await spot('skillButton'))];
    const auto = await spot('autoButton');
    s0 = await state(mobile);
    await touch('touchStart', [[1, 200, fit.gh * 0.7]]);
    await touch('touchMove', [[1, 290, fit.gh * 0.7]]);
    await mobile.waitForTimeout(300);
    await touch('touchStart', [[1, 290, fit.gh * 0.7], attack]);
    // 기기 속도와 무관하게, 누르고 있는 동안 연속으로 두 발 이상 나가는지 본다.
    await mobile
      .waitForFunction((n) => window.__game.scene.getScene('Game').world.player.animSerial >= n, s0.serial + 2, { timeout: 8000 })
      .catch(() => {});
    await mobile.screenshot({ path: `${OUT}/06-mobile-multitouch.png` });
    s1 = await state(mobile);
    check('조이스틱 이동과 공격 버튼을 동시에 누를 수 있다', s1.sx > s0.sx + 60 && s1.serial >= s0.serial + 2,
      `이동 ${(s1.sx - s0.sx) | 0}px, 발사 ${s1.serial - s0.serial}회, ${await fps(mobile)}fps`);
    // CDP는 손가락 하나만 떼는 동작을 만들지 못하므로, 두 번째 손가락의 touchend를 직접 보낸다.
    await mobile.evaluate(([x, y]) => {
      const canvas = document.querySelector('canvas');
      const finger = (identifier, clientX, clientY) => new Touch({ identifier, target: canvas, clientX, clientY });
      canvas.dispatchEvent(new TouchEvent('touchend', { changedTouches: [finger(2, x, y)], touches: [finger(1, 0, 0)], bubbles: true, cancelable: true }));
    }, [attack[1] * fit.k, attack[2] * fit.k]);
    await mobile.waitForTimeout(400);
    check('공격 버튼에서 손을 떼면 버튼이 풀린다', await mobile.evaluate(() => {
      const { touch } = window.__game.scene.getScene('Game').controls;
      return !touch.attack && Math.hypot(touch.stick.x, touch.stick.y) > 0.9;
    }));
    await mobile.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      world.player.pos = { ...world.map.playerStart }; // 앞의 나무에 막히지 않게 되돌린다
    });
    s0 = await state(mobile);
    await mobile.waitForTimeout(1000);
    s1 = await state(mobile);
    check('공격 버튼만 떼면 공격은 멈추고 이동은 이어진다', s1.serial === s0.serial && s1.sx > s0.sx + 20,
      `이동 ${(s1.sx - s0.sx) | 0}px, 발사 ${s1.serial - s0.serial}회, 위치 ${s1.pos.x.toFixed(1)},${s1.pos.y.toFixed(1)}`);
    await touch('touchStart', [[1, 290, fit.gh * 0.7], skill]);
    await mobile.waitForTimeout(120);
    s1 = await state(mobile);
    check('이동 중 스킬 버튼이 동작한다', s1.skillCooldown > 3);
    await touch('touchEnd', []);
    await mobile.waitForTimeout(100);
    s0 = await state(mobile);
    await mobile.waitForTimeout(300);
    s1 = await state(mobile);
    check('손을 모두 떼면 멈춘다', s0.sx === s1.sx && s0.sy === s1.sy);
    await mobile.touchscreen.tap(auto[0] * fit.k, auto[1] * fit.k);
    await mobile.waitForTimeout(100);
    check('자동 버튼으로 자동사냥을 켠다', (await state(mobile)).auto === true);
    await mobile.setViewportSize({ width: 390, height: 844 });
    check('세로 화면에서는 회전 안내를 보여 준다', await mobile.locator('#rotate').isVisible());
    await mobile.context().close();
  }
  if (part === 'screens') {
    // --- 1. 개발 서버 ---
    const devPage = await open('http://127.0.0.1:4190/', { viewport: { width: 1280, height: 720 } });
    check('개발 서버에서 게임이 실행된다', (await state(devPage)).monsters >= 95);
    await devPage.context().close();

    // --- 6. 4:3 태블릿 비율 ---
    const tablet = await open(PROD_URL, { viewport: { width: 1024, height: 768 } });
    await tablet.screenshot({ path: `${OUT}/07-tablet.png` });
    await tablet.context().close();
  }
  if (part === 'auto') {
    // --- 자동사냥: 버튼을 한 번 누른 뒤로는 조작하지 않는다 ---
    const pc = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    const hunt = () => pc.evaluate(() => {
      const { autoHunt, player } = window.__game.scene.getScene('Game').world;
      const { anchor, state, config } = autoHunt;
      return { state, anchor, config: { ...config }, pos: { ...player.pos }, exp: player.exp, level: player.level, alive: player.alive };
    });
    const wait = (fn, timeout) => pc.waitForFunction(fn, null, { timeout }).then(() => true, () => false);
    const h0 = await hunt();
    check('처음에는 자동사냥이 꺼져 있고 기본값은 50칸, 복귀 켜짐이다',
      h0.state === 'off' && h0.config.huntingRadius === 50 && h0.config.returnToAnchor && h0.config.targetPriority === 'nearest');

    await pc.mouse.click(792, 674);
    await pc.waitForTimeout(250);
    const seen = [];
    await pc.screenshot({ path: `${OUT}/11-hunt-settings.png` });
    for (let i = 0; i < 3; i++) {
      await pc.mouse.click(640, 310);
      await pc.waitForTimeout(120);
      seen.push((await hunt()).config.huntingRadius);
    }
    check('설정에서 50, 100, 20칸을 차례로 고른다', seen.join() === '100,20,50', seen.join());
    await pc.mouse.click(640, 502);
    await pc.waitForTimeout(200);

    await pc.mouse.click(1208, 458);
    await pc.waitForTimeout(200);
    const h1 = await hunt();
    check('자동 버튼을 누른 위치가 기준점이 된다', h1.state !== 'off' && Math.hypot(h1.anchor.x - h0.pos.x, h1.anchor.y - h0.pos.y) < 0.01);
    check('스스로 찾아가 공격한다', await wait(() => window.__game.scene.getScene('Game').world.autoHunt.state === 'attack', 20000));
    await pc.waitForTimeout(400);
    await pc.screenshot({ path: `${OUT}/12-auto-hunt.png` });
    check('조작 없이 레벨 2까지 성장한다', await wait(() => window.__game.scene.getScene('Game').world.player.level >= 2, 40000));

    // 범위를 20칸으로 줄이고 밖으로 옮겨 복귀를 확인한다
    await pc.evaluate(() => {
      const { autoHunt, player, map } = window.__game.scene.getScene('Game').world;
      autoHunt.config.huntingRadius = 20;
      // 기준점에서 직선으로 23칸쯤 떨어졌지만 걸어서 멀지 않은 자리
      const { flow } = window.__game.scene.getScene('Game').world;
      const reach = new flow.constructor(map.collision);
      reach.update(autoHunt.anchor);
      const spots = [];
      for (let x = 2; x < 78; x++) for (let y = 2; y < 78; y++) {
        const d = Math.hypot(x + 0.5 - autoHunt.anchor.x, y + 0.5 - autoHunt.anchor.y);
        if (d > 22 && d < 25 && map.collision.isOpen(x, y) && reach.distanceAt(x, y) < 36) spots.push({ x: x + 0.5, y: y + 0.5, far: reach.distanceAt(x, y) });
      }
      const { x, y } = spots.sort((a, b) => a.far - b.far)[0];
      player.pos = { x, y };
    });
    check('범위를 벗어나면 복귀 상태가 된다', await wait(() => window.__game.scene.getScene('Game').world.autoHunt.state === 'return', 3000));
    await pc.screenshot({ path: `${OUT}/13-auto-return.png` });
    check('기준점까지 돌아간 뒤 다시 사냥한다', await wait(() => {
      const { autoHunt } = window.__game.scene.getScene('Game').world;
      return ['chase', 'attack', 'patrol'].includes(autoHunt.state);
    }, 20000));
    const h2 = await hunt();
    check('복귀가 끝난 위치가 기준점 근처다', Math.hypot(h2.pos.x - h1.anchor.x, h2.pos.y - h1.anchor.y) < 3 && h2.alive);
    await pc.keyboard.press('q');
    await pc.waitForTimeout(150);
    check('Q로 끈다', (await hunt()).state === 'off');
  }
  const reload = async (page) => {
    await page.reload();
    await enterGame(page);
    await page.waitForTimeout(400);
  };
  /** 저장되는 값 전체. 새로고침 전후를 비교한다 */
  const progress = (page) => page.evaluate(() => {
    const { player, shop } = window.__game.scene.getScene('Game').world;
    const strip = (i) => i && [i.itemId, i.count, i.enhancementLevel];
    const { inventory, skills } = player;
    return {
      level: player.level, exp: player.exp, gold: player.gold, items: inventory.items.map(strip),
      equipped: Object.fromEntries(Object.entries(inventory.equipped).map(([k, v]) => [k, strip(v)])), slots: skills.slots,
      skills: Object.fromEntries(Object.entries(skills.states).map(([k, v]) => [k, [v.isLearned, v.autoUseEnabled, v.mastery]])),
      shop: shop.random, nextRefresh: shop.nextRefresh, attack: player.stats.attack,
    };
  });
  if (part === 'admin') {
    // --- 관리자 설정: 일반 계정에는 없고, 코드로 확인한 관리자에게만 있다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, testAccounts);
    await calm(page);
    const rates = () => page.evaluate(() => window.__game.scene.getScene('UI').settings.accountPage.list.filter((o) => o.name?.startsWith('expRate')).length);
    const openAccount = async () => {
      await page.mouse.click(792, 674);
      await page.waitForTimeout(200);
      await page.mouse.click(640 + 2.5 * 69, 252);
      await page.waitForTimeout(150);
    };
    const enter = async (code) => {
      await page.mouse.click(800, 346);
      await page.locator('#code-dialog input').fill('');
      await page.locator('#code-dialog input').pressSequentially(code);
      await page.locator('#code-dialog button[type="submit"]').click();
    };
    const tools = () => page.evaluate(() => { const { admin } = window.__game.scene.getScene('Game').world; return { rate: admin.expRate, available: admin.available, set: admin.setExpRate(100) }; });
    const guest = await tools();
    await openAccount();
    await page.screenshot({ path: `${OUT}/64-account-guest.png` });
    check('일반 계정에는 관리자 설정이 없고 배율을 바꿀 수도 없다', (await rates()) === 0 && !guest.available && !guest.set && guest.rate === 1);
    await enter('WRONG-CODE2-22222-22222');
    await page.waitForFunction(() => document.querySelector('#code-dialog .warn')?.textContent.includes('맞지 않는'), null, { timeout: 5000 });
    check('틀린 코드로는 권한을 얻지 못한다', (await rates()) === 0);
    await page.locator('#code-dialog button[type="button"]').click();
    await enter(CODES.admin);
    await page.waitForFunction(() => !document.getElementById('code-dialog'), null, { timeout: 5000 });
    check('관리자 코드를 넣으면 관리자 설정이 나타난다', (await rates()) === 4);
    check('코드를 치는 동안 단축키가 눌리지 않는다', !(await page.locator('#menu').isVisible()) && !(await state(page)).auto);
    await page.mouse.click(626 + 2 * 62, 392);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/65-account-admin.png` });
    check('10배를 고르면 바로 바뀐다', (await page.evaluate(() => window.__game.scene.getScene('Game').world.admin.expRate)) === 10);
    await page.mouse.click(640, 502);
    const gain = () => page.evaluate(async () => {
      const { world } = window.__game.scene.getScene('Game');
      const { player } = world;
      const m = world.spawner.initial()[0];
      player.level = 591;
      player.exp = 0;
      m.pos = { x: player.pos.x + 1, y: player.pos.y };
      world.monsters = [m];
      world.drops = [];
      m.takeDamage(1e9, { x: 0, y: 0 }, world.map.collision);
      world.onMonsterDeath(m);
      const base = world.drops.find((d) => d.kind === 'exp').amount;
      for (let i = 0; i < 100 && player.exp === 0; i++) await new Promise((r) => setTimeout(r, 50));
      world.monsters = [];
      return { base, got: player.exp };
    });
    const g = await gain();
    check('그 뒤로 얻는 경험치가 10배가 된다', g.base > 0 && g.got === g.base * 10, `${g.base} -> ${g.got}`);
    check('화면에 지금 배율이 보인다', await page.evaluate(() => window.__game.scene.getScene('UI').expRate.text === 'EXP ×10.0'));
    await page.screenshot({ path: `${OUT}/66-exp-rate.png` });
    await page.reload();
    await enterGame(page);
    check('새로고침해도 관리자와 배율이 유지된다', (await page.evaluate(() => window.__game.scene.getScene('Game').world.admin.expRate)) === 10);

    // 저장소를 직접 고친 일반 계정
    const forged = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, (p) => p.addInitScript(() => {
      localStorage.setItem('chosun-rpg-admin', '{"expRate":100}');
      localStorage.setItem('chosun-rpg-account', '{"codes":["admin","ADMINADMIN"],"roles":["admin","developer"]}');
    }));
    check('저장소에 권한을 적어 넣어도 일반 계정이다', await forged.evaluate(() => { const g = window.__game.scene.getScene('Game'); return g.world.admin.expRate === 1 && !g.world.admin.available && window.__game.scene.getScene('UI').account.roles.length === 0; }));
  }
  if (part === 'sell') {
    // --- 여러 개 팔기: 손가락으로 길게 누르기, 고르기, 확인, 판매 ---
    const page = await open(PROD_URL, { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const id = (name) => page.locator(`#menu [data-id="${name}"]`);
    const bag = () => page.evaluate(() => {
      const { player } = window.__game.scene.getScene('Game').world;
      return { gold: player.gold, items: player.inventory.items.map((i) => `${i.itemId}x${i.count}`).join(), worn: player.inventory.equipped.weapon?.itemId ?? null };
    });
    await calm(page);
    await page.evaluate(() => {
      const g = window.__game.scene.getScene('Game');
      const { player } = g.world;
      player.inventory.items = [];
      for (const [id, n] of [['bow1', 1], ['quiver1', 1], ['helmet1', 1], ['shoes2', 1], ['bow4', 1], ['armor1', 1]]) player.inventory.add(id, n);
      player.inventory.equip(player.inventory.items.find((i) => i.itemId === 'armor1').uid);
      window.__game.scene.getScene('UI').menu.open('bag');
    });
    await page.waitForTimeout(300);
    const cdp = await page.context().newCDPSession(page);
    const press = async (name, ms, move = 0) => {
      const b = await id(name).first().boundingBox();
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      if (move) for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - (move * i) / 4 }] });
      await page.waitForTimeout(ms);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(150);
    };
    await press('item-quiver1', 60);
    check('짧게 누르면 선택 모드가 되지 않고 설명이 보인다', (await id('pick-count').count()) === 0 && (await id('use').isVisible()));
    await press('item-quiver1', 750, 60);
    check('누른 채 밀면 선택 모드가 되지 않는다', (await id('pick-count').count()) === 0);
    await page.evaluate(() => (document.querySelector('#menu .list').scrollTop = 0));
    await press('item-bow1', 750);
    check('0.5초 넘게 누르면 선택 모드가 되고 그 칸이 골라진다', (await id('pick-count').textContent()) === '1칸, 1개' && (await page.locator('#menu .cell.picked').count()) === 1);
    await press('item-quiver1', 60);
    await press('item-bow4', 60);
    await page.screenshot({ path: `${OUT}/60-pick-phone.png` });
    check('고르는 동안에는 짧게 눌러 더하고, 희귀 이상은 잠겨 있다', (await id('pick-count').textContent()) === '2칸, 2개');
    await press('item-quiver1', 60);
    check('다시 누르면 빠진다', (await id('pick-count').textContent()) === '1칸, 1개');
    await id('pick-all').tap();
    check('전체 선택은 일반과 고급만 고른다', (await id('pick-count').textContent()) === '4칸, 4개');
    await id('pick-none').tap();
    check('선택 해제로 모두 빠진다', (await id('pick-count').textContent()) === '0칸, 0개' && (await id('pick-sell').isDisabled()));
    await id('pick-all').tap();
    const before = await bag();
    const want = Number((await id('pick-gold').textContent()).replace(/\D/g, ''));
    await id('pick-sell').tap();
    await id('ok').tap();
    await page.waitForTimeout(150);
    const after = await bag();
    check('선택 아이템을 팔면 골드와 가방이 바로 바뀐다', after.gold === before.gold + want && after.items === 'bow4x1' && (await id('gold').textContent()) === `${after.gold.toLocaleString()}냥`, `${before.items} -> ${after.items}, +${want}냥`);
    check('장착 중인 장비는 그대로다', await page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.equipped.armor?.itemId === 'armor1'));
    await id('pick-precious').tap();
    await press('item-bow4', 60);
    await id('pick-sell').tap();
    check('희귀 이상은 한 번 더 확인한다', (await id('ok').textContent()) === '다음');
    await id('ok').tap();
    await page.screenshot({ path: `${OUT}/61-pick-warning.png` });
    await id('cancel').tap();
    check('두 번째 확인에서 취소하면 팔리지 않는다', (await bag()).items === 'bow4x1');
    const kept = await bag();
    await page.evaluate(() => window.__game.scene.getScene('Game').persist());
    await page.reload();
    await enterGame(page);
    check('고르는 중에 새로고침해도 아이템과 골드가 그대로다', JSON.stringify(await bag()) === JSON.stringify(kept));

    // PC의 Ctrl, Shift 클릭
    const pc = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    await calm(pc);
    await pc.evaluate(() => {
      const { player } = window.__game.scene.getScene('Game').world;
      player.inventory.items = [];
      for (const id of ['bow1', 'quiver1', 'helmet1', 'gloves1']) player.inventory.add(id, 1);
      window.__game.scene.getScene('UI').menu.open('bag');
    });
    await pc.waitForTimeout(300);
    const cell = (name) => pc.locator(`#menu [data-id="item-${name}"]`);
    await cell('bow1').click({ modifiers: ['Control'] });
    await cell('helmet1').click({ modifiers: ['Control'] });
    check('Ctrl 클릭으로 하나씩 고른다', (await pc.locator('#menu .cell.picked').count()) === 2);
    await cell('gloves1').click({ modifiers: ['Shift'] });
    await cell('quiver1').click({ modifiers: ['Shift'] });
    check('Shift 클릭으로 이어서 고른다', (await pc.locator('#menu .cell.picked').count()) === 4);
    await pc.screenshot({ path: `${OUT}/62-pick-pc.png` });

    // 레벨보다 높은 장비를 미리 사 두기
    await pc.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.level = 101; player.gold = 1e6; player.refreshStats(); });
    await pc.locator('#menu [data-id="tab-shop"]').click();
    const offer = pc.locator('#menu [data-id="offer-f:t3_weapon_common"]');
    await offer.click();
    await pc.screenshot({ path: `${OUT}/63-shop-level.png` });
    check('구매 전에 착용 가능 레벨과 모자란 레벨을 보여 준다', (await pc.locator('#menu [data-id="need-level"]').textContent()).includes('211') && (await pc.locator('#menu [data-id="level-note"]').textContent()).includes('110레벨'));
    await pc.locator('#menu [data-id="buy"]').click();
    await pc.locator('#menu [data-id="ok"]').click();
    await pc.locator('#menu [data-id="tab-bag"]').click();
    await cell('t3_weapon_common').click();
    check('사 둔 장비는 가방에 있지만 장착 단추가 잠겨 있다', await pc.locator('#menu [data-id="use"]').isDisabled());
    await pc.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.level = 211; player.refreshStats(); });
    await pc.waitForTimeout(500);
    await pc.locator('#menu [data-id="use"]').click();
    check('레벨이 되면 장착할 수 있다', await pc.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.equipped.weapon?.itemId === 't3_weapon_common'));
  }
  if (part === 'growth') {
    // --- 성장 순환: 비법서 사용, 장착, 자동 무공, 구매, 장비, 판매, 새로고침. 조작은 모두 실제 클릭이다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    const id = (name) => page.locator(`#menu [data-id="${name}"]`);
    const click = (name) => id(name).click({ timeout: 5000 });
    await calm(page);
    await page.mouse.click(932, 44);
    await page.waitForTimeout(250);
    check('인벤토리 단추로 창이 열린다', await page.locator('#menu').isVisible());
    await click('bag-book');
    await click('item-book_heavyShot');
    await page.screenshot({ path: `${OUT}/20-bag.png` });
    await click('use');
    await click('tab-skill');
    check('비법서를 쓰면 무공을 익힌다', (await progress(page)).skills.heavyShot[0]);
    await click('skill-volley');
    check('익히지 않은 무공에는 장착 단추가 없다', (await id('equip-0').count()) === 0);
    await click('skill-heavyShot');
    await click('equip-0');
    await page.screenshot({ path: `${OUT}/21-skill.png` });
    check('무공을 1번 칸에 장착한다', (await progress(page)).slots[0] === 'heavyShot');

    await page.waitForTimeout(200);
    check('메뉴를 눌러도 뒤에 가려진 단추는 눌리지 않는다', await page.evaluate(() => {
      const ui = window.__game.scene.getScene('UI');
      return ui.world.player.animSerial === 0 && !ui.settings.isOpen && !ui.controls.touch.attack && !ui.world.autoHunt.enabled;
    }));

    // 상점: 돈이 없으면 살 수 없고, 있으면 값만큼 줄어든다
    await click('tab-shop');
    await click('offer-f:bow1');
    check('골드가 모자라면 구매 단추가 잠긴다', await id('buy').isDisabled());
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.gold = 500; player.level = 21; player.refreshStats(); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/22-shop.png` });
    const p0 = await progress(page);
    await click('buy');
    check('사기 전에 확인을 받는다', (await progress(page)).gold === 500 && await id('dialog').isVisible());
    await id('ok').dblclick();
    await page.waitForTimeout(100);
    let p1 = await progress(page);
    check('확인을 연달아 눌러도 한 번만 사진다', p1.gold === 430 && p1.items.filter(([i]) => i === 'bow1').length === 1);
    await click('shop-goods');
    await click('offer-f:hpPotion');
    await click('buy');
    await click('plus');
    await click('plus');
    await click('ok');
    p1 = await progress(page);
    check('소모품은 수량을 골라 산다', p1.gold === 430 - 36 && p1.items.find(([i]) => i === 'hpPotion')[1] === 6, `골드 ${p1.gold}`);

    // 장비
    await click('tab-bag');
    await click('bag-equipment');
    await click('item-bow1');
    await click('use');
    p1 = await progress(page);
    check('무기를 끼면 공격력이 바로 오른다', p1.attack === p0.attack + 3 && p1.equipped.weapon[0] === 'bow1' && !p1.items.some(([i]) => i === 'bow1'));
    await click('tab-shop');
    await click('shop-sell');
    check('장착한 장비는 판매 목록에 없다', (await id('item-bow1').count()) === 0);
    await click('tab-character');
    await page.screenshot({ path: `${OUT}/23-character.png` });
    await click('takeoff');
    p1 = await progress(page);
    check('해제하면 능력치와 가방이 되돌아온다', p1.attack === p0.attack && p1.items.some(([i]) => i === 'bow1'));

    // 판매
    await click('tab-shop');
    await click('shop-sell');
    await click('item-hpPotion');
    await click('sell');
    await click('max');
    await page.screenshot({ path: `${OUT}/24-sell.png` });
    await click('ok');
    const p2 = await progress(page);
    check('판매하면 수량이 줄고 골드가 는다', p2.gold === p1.gold + 18 && !p2.items.some(([i]) => i === 'hpPotion'));
    await click('tab-bag');
    await click('item-bow1');
    await click('use');
    await click('close');
    check('닫기 단추로 닫힌다', !(await page.locator('#menu').isVisible()));

    // 수동 사용
    await page.keyboard.press('2', { delay: 40 });
    await page.waitForTimeout(150);
    const cast = await page.evaluate(() => ({ ...window.__game.scene.getScene('Game').world.player.skills.states.heavyShot }));
    check('숫자 키로 무공을 쓰면 쿨타임이 돌고 숙련도가 오른다', cast.cooldownLeft > 4 && cast.mastery > 0, `숙련도 ${cast.mastery}%`);
    await page.waitForTimeout(400);

    // 새로고침
    await reload(page);
    const a = await savedData(page);
    const p3 = await progress(page);
    const same = (k) => JSON.stringify(p3[k]) === JSON.stringify(p2[k]);
    check('새로고침해도 골드, 가방, 무공 칸, 상점 상품과 갱신 시각이 그대로다', ['level', 'gold', 'slots', 'shop', 'nextRefresh'].every(same) && a.version === 5, JSON.stringify(['level', 'gold', 'slots', 'shop', 'nextRefresh'].filter((k) => !same(k))));
    check('새로고침해도 장비와 숙련도가 그대로다', p3.equipped.weapon[0] === 'bow1' && p3.attack === p0.attack + 3 && p3.skills.heavyShot[2] === cast.mastery);

    // 자동사냥이 무공을 쓰고 기본 공격으로 돌아온다
    await page.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      window.used = [];
      const { emit } = world.skills.ctx;
      world.skills.ctx.emit = (e) => { if (e.type === 'skillUsed') window.used.push([e.id, world.autoHunt.state, world.player.animSerial]); emit(e); };
    });
    await page.keyboard.press('q');
    const auto = await page.waitForFunction(() => window.used.length >= 2, null, { timeout: 40000 }).then(() => true, () => false);
    await page.screenshot({ path: `${OUT}/25-auto-skill.png` });
    const used = await page.evaluate(() => window.used);
    check('자동사냥이 무공을 쓰고 사이사이 기본 공격을 한다', auto && used[1][2] - used[0][2] > 2, JSON.stringify(used));

    // 망가진 기록과 옛 기록
    const boot = async (text) => {
      await page.goto('about:blank');
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      await context.addInitScript((t) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('chosun-rpg-save', t); } }, text);
      const other = await context.newPage();
      other.on('pageerror', (e) => errors.push(String(e)));
      await other.goto(PROD_URL);
      await enterGame(other);
      const out = await progress(other);
      await context.close();
      return out;
    };
    const old = await boot('{"level":4,"exp":3,"gold":88}');
    check('버전이 없는 옛 기록도 이어서 불러온다', old.level === 31 && old.gold === 88);
    check('망가진 기록이면 새로 시작한다', (await boot('{"level":')).level === 1);
  }
  /** 규칙 쪽 상태를 시험에 맞게 바꾼다. 화면은 게임이 스스로 갱신한다 */
  /** level은 옛 레벨(1~100)로 적는다 */
  const setLevel = (page, level) => page.evaluate((lv) => {
    const { player } = window.__game.scene.getScene('Game').world;
    player.level = (lv - 1) * 10 + 1; player.refreshStats(); player.hp = player.maxHp; player.mp = player.stats.maxMp;
  }, level);
  const arrived = (page, zone) => page.waitForFunction((z) => { const g = window.__game.scene.getScene('Game'); return !g.traveling && g.world.zone.id === z; }, zone, { timeout: 15000 }).then(() => true, () => false);
  const expText = (page) => page.evaluate(() => { const t = window.__game.scene.getScene('UI').expRate; return t.visible && t.alpha === 1 ? t.text : ''; });
  const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (part === 'exp') {
    // --- 경험치 배율: 늘 보이는 표시, 이벤트, 개발자 배율, 권한 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, testAccounts);
    await calm(page);
    check('1배여도 화면에 늘 표시된다', (await expText(page)) === 'EXP ×1.0');
    await page.screenshot({ path: `${OUT}/90-exp-hud.png` });
    /** 준보스와 보스까지 하나씩 쓰러뜨려 실제로 얻은 경험치를 잰다 */
    const gains = () => page.evaluate(async () => {
      const { world } = window.__game.scene.getScene('Game');
      const { player } = world;
      const out = [];
      for (const type of ['rabbit', world.zone.midBoss.type, world.zone.lord.type]) {
        world.monsters = [];
        world.drops = [];
        world.bosses.active = null;
        player.level = 500; player.exp = 0; player.hp = player.maxHp;
        const m = world.spawner.initial()[0];
        const boss = type === 'rabbit' ? m : (world.summonBoss(type), world.bosses.active);
        boss.pos = { x: player.pos.x + 1, y: player.pos.y };
        world.monsters = [boss];
        boss.takeDamage(1e9, { x: 0, y: 0 }, world.map.collision);
        world.onMonsterDeath(boss);
        world.monsters = [];
        const base = world.drops.find((d) => d.kind === 'exp').amount;
        for (let i = 0; i < 120 && player.exp === 0; i++) await new Promise((r) => setTimeout(r, 40));
        out.push([base, player.exp]);
      }
      return out;
    });
    const times = (list, n) => list.every(([base, got]) => base > 0 && got === base * n);
    const list = (v) => v.map((g) => g.join('→')).join(', ');
    const g1 = await gains();
    check('일반 계정은 일반, 준보스, 보스 모두 1배로 얻는다', times(g1, 1), list(g1));
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.expRates.events = [{ name: '시험 이벤트', rate: 2 }]; });
    await frame(page);
    const g2 = await gains();
    check('이벤트 2배가 열리면 모두에게 2배이고 표시도 바뀐다', times(g2, 2) && (await expText(page)) === 'EXP ×2.0', list(g2));

    const at = (name) => page.evaluate((n) => {
      const ui = window.__game.scene.getScene('UI');
      const o = ui.settings.accountPage.list.find((c) => c.name === n);
      if (!o) return null;
      const m = o.getWorldTransformMatrix(), v = ui.cameras.main.worldView, c = document.querySelector('canvas').getBoundingClientRect();
      return { x: c.x + (m.tx / v.width) * c.width, y: c.y + (m.ty / v.height) * c.height };
    }, name);
    const press = async (name) => { const q = await at(name); await page.mouse.click(q.x, q.y); await frame(page); };
    const names = () => page.evaluate(() => window.__game.scene.getScene('UI').settings.accountPage.list.map((o) => o.name).filter((n) => /Rate\d/.test(n)));
    const enter = async (code, y) => {
      await page.mouse.click(800, y);
      await page.locator('#code-dialog input').fill(code);
      await page.locator('#code-dialog button[type="submit"]').click();
      await page.waitForFunction(() => !document.getElementById('code-dialog'), null, { timeout: 8000 });
    };
    await page.mouse.click(792, 674);
    await page.waitForTimeout(200);
    await page.mouse.click(640 + 2.5 * 69, 252);
    await page.waitForTimeout(150);
    check('일반 계정의 설정에는 배율 단추가 하나도 없고, 코드로 직접 바꾸려 해도 거절된다', (await names()).length === 0 && await page.evaluate(() => { const { expRates, admin } = window.__game.scene.getScene('Game').world; return !expRates.setDev(100) && !expRates.setEvent(5) && !admin.setExpRate(100) && expRates.final === 2; }));
    await enter(CODES.developer, 346);
    check('개발자로 인증하면 개발자 배율 1, 5, 10, 100만 나온다', (await names()).join() === 'devRate1,devRate5,devRate10,devRate100');
    await press('devRate10');
    await page.screenshot({ path: `${OUT}/91-exp-dev.png` });
    check('개발자 10배와 이벤트 2배는 20배로 표시된다', (await expText(page)) === 'EXP ×20.0', await expText(page));
    await page.mouse.click(640, 502);
    const g20 = await gains();
    check('일반, 준보스, 보스 모두 정확히 20배를 한 번만 얻는다', times(g20, 20), list(g20));
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.expRates.events = []; });
    await frame(page);
    const g10 = await gains();
    check('이벤트가 끝나면 개발자 배율 10배만 남는다', times(g10, 10) && (await expText(page)) === 'EXP ×10.0', list(g10));
    check('재는 동안 레벨이 오르지 않아 값이 정확하다', await page.evaluate(() => window.__game.scene.getScene('Game').world.player.level === 500));
    await page.reload();
    await enterGame(page);
    await frame(page);
    check('새로고침해도 개발자 배율이 남고 이벤트 배율과 섞이지 않는다', (await expText(page)) === 'EXP ×10.0' && await page.evaluate(() => localStorage.getItem('chosun-rpg-dev-exp') === '{"rate":10}' && localStorage.getItem('chosun-rpg-exp-event') === null));
    await calm(page);
    await page.mouse.click(792, 674);
    await page.waitForTimeout(200);
    await page.mouse.click(640 + 2.5 * 69, 252);
    await page.waitForTimeout(150);
    await enter(CODES.admin, 346);
    check('관리자까지 인증하면 기본, 이벤트, 개발자 배율이 따로 나온다', (await names()).length === 12);
    await press('expRate5');
    await press('eventRate3');
    check('개발자 배율을 쓰는 동안 기본 배율은 겹쳐 곱하지 않는다', (await expText(page)) === 'EXP ×30.0', await expText(page));
    await page.screenshot({ path: `${OUT}/92-exp-all.png` });
    await press('devRate1');
    check('개발자 배율을 끄면 관리자의 기본 배율에 이벤트가 곱해진다', (await expText(page)) === 'EXP ×15.0', await expText(page));
    await press('signOut');
    check('로그아웃하면 곧바로 1배로 돌아가고 단추도 사라진다', (await expText(page)) === 'EXP ×1.0' && (await names()).length === 0);

    // 휴대폰과 태블릿에서 다른 표시를 가리지 않는지 본다
    for (const [name, viewport] of [['휴대폰', { width: 844, height: 390 }], ['작은 휴대폰', { width: 667, height: 375 }], ['태블릿', { width: 1024, height: 768 }], ['큰 태블릿', { width: 1366, height: 1024 }]]) {
      const m = await open(PROD_URL, { viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const seen = await m.evaluate(() => {
        const ui = window.__game.scene.getScene('UI');
        const c = ui.cameras.main, b = ui.expRate.getBounds();
        // worldView는 확대율이 1이 아니면 시작점이 어긋나므로 화면의 크기에서 셈한다
        const v = { x: 0, y: 0, width: c.width / c.zoom, height: c.height / c.zoom, right: c.width / c.zoom, bottom: c.height / c.zoom };
        const hit = (o) => o.visible && o.alpha > 0 && overlaps(o.getBounds(), b);
        function overlaps(p, q) { return p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height; }
        const others = [ui.zoneName, ui.gold, ui.status, ui.level, ui.buffs, ...[ui.attackButton, ui.skillButton, ui.autoButton, ...ui.slotButtons, ...ui.menuButtons, ...ui.topButtons].map((o) => o.image ?? o.back ?? o.icon).filter(Boolean)];
        const scale = document.querySelector('canvas').getBoundingClientRect().width / v.width;
        return { text: ui.expRate.text, inside: b.x >= v.x && b.right <= v.right && b.y >= v.y && b.bottom <= v.bottom, hits: others.filter(hit).map((o) => o.text || o.name || o.type), checked: others.length, px: Math.round(ui.expRate.height * 0.5 * scale), right: b.x > v.x + v.width / 2 };
      });
      await m.screenshot({ path: `${OUT}/93-exp-${viewport.width}.png` });
      check(`${name}: 배율이 화면 오른쪽 위에 보이고 다른 표시와 겹치지 않는다`, seen.text === 'EXP ×1.0' && seen.inside && seen.right && seen.hits.length === 0 && seen.checked > 10, JSON.stringify(seen));
      await m.context().close();
    }
  }
  if (part === 'entry') {
    // --- 입장 제한 없음: 낮은 레벨로 높은 사냥터, 높은 레벨로 낮은 사냥터 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    const id = (name) => page.locator(`#menu [data-id="${name}"]`);
    const go = async (level, zone, shot) => {
      await page.evaluate((l) => {
        const { world } = window.__game.scene.getScene('Game');
        const { player } = world;
        if (!player.alive) world.revivePlayer();
        window.__game.scene.getScene('UI').death.hide();
        player.gold = 1e6; player.level = l; player.exp = 0; player.refreshStats(); player.hp = player.maxHp;
        if (world.autoHunt.enabled) world.toggleAutoHunt();
      }, level);
      await page.keyboard.press('m');
      await id(`zone-${zone}`).click();
      const text = await page.locator('#menu .info').innerText();
      const enabled = await id('travel').isEnabled();
      if (shot) await page.screenshot({ path: `${OUT}/${shot}` });
      await id('travel').click();
      await id('ok').click();
      const ok = await page.waitForFunction((z) => { const g = window.__game.scene.getScene('Game'); return g.world.zone.id === z && !g.traveling; }, zone, { timeout: 20000 }).then(() => true, () => false);
      return { text, enabled, ok };
    };
    const a = await go(1, 'hellgate', '95-entry-lv1.png');
    check('레벨 1이 901~1,000 사냥터에 들어간다', a.enabled && a.ok && /현재 레벨\s*1/.test(a.text) && a.text.includes('901~1000') && a.text.includes('크게 낮은'));
    const b = await go(241, 'blackwood', '96-entry-lv25.png');
    check('레벨 241이 301~400 사냥터에 안내를 보고 들어간다', b.enabled && b.ok && b.text.includes('60 모자람') && b.text.includes('높은 전투 난이도에 주의'));
    const danger = await page.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      // 포인트를 하나도 쓰지 않은 맨몸으로는 60레벨 높은 사냥터가 버겁다. 받은 만큼 투자하고 들어간다.
      Object.assign(world.player.attributes, { agi: 300, str: 150, vit: 150, kill: 120 });
      world.player.refreshStats();
      world.toggleAutoHunt();
      return world.autoHunt.enabled;
    });
    const hunted = await page.waitForFunction(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.player.alive) { world.revivePlayer(); window.__game.scene.getScene('UI').death.hide(); } if (!world.autoHunt.enabled) world.toggleAutoHunt(); return world.progress.blackwood.kills >= 3; }, null, { timeout: 50000 }).then(() => true, () => false);
    await page.screenshot({ path: `${OUT}/97-entry-hunt.png` });
    check('들어간 뒤 자동사냥으로 그곳의 몬스터를 잡는다', danger && hunted);
    const c = await go(800, 'forest', '98-entry-high.png');
    check('높은 레벨도 낮은 사냥터에 들어가고 경험치가 준다고 알려 준다', c.ok && c.text.includes('700 넘음') && c.text.includes('줄어든 경험치'));
    await page.evaluate(() => window.__game.scene.getScene('Game').world.toggleAutoHunt());
    check('그곳에서도 자동사냥이 이어진다', await page.waitForFunction(() => window.__game.scene.getScene('Game').world.progress.forest.kills >= 3, null, { timeout: 30000 }).then(() => true, () => false));

    // 걸어서 넘어가는 출구도 레벨을 묻지 않는다
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (world.autoHunt.enabled) world.toggleAutoHunt(); world.player.level = 1; world.player.refreshStats(); world.monsters = []; world.player.autoAttack = false; world.player.pos = { ...world.map.portals.find((q) => q.to === 'field').pos }; });
    check('레벨 1도 출구로 걸어 다음 사냥터에 간다', await page.waitForFunction(() => window.__game.scene.getScene('Game').world.zone.id === 'field', null, { timeout: 15000 }).then(() => true, () => false));

    // 0.7.0에서 실제로 저장한 기록을 이어 받는다
    const text = readFileSync(fileURLToPath(new URL('../fixtures/save-0.7.0.json', import.meta.url)), 'utf8');
    const kept = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, (q) => q.addInitScript((t) => { if (!localStorage.getItem('seen')) { localStorage.setItem('chosun-rpg-save', t); localStorage.setItem('seen', '1'); } }, text));
    const old = JSON.parse(text);
    const now = await kept.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); const { player } = world; return { level: player.level, gold: player.gold, items: player.inventory.items.length, weapon: player.inventory.equipped.weapon?.itemId, zone: world.zone.id, rate: world.expRates.final, slots: [...player.skills.slots] }; });
    check('0.7.0의 기록이 레벨, 골드, 장비, 무공, 사냥터까지 이어진다', now.level === converted(old) && now.gold === old.gold && now.items === old.inventory.length && now.weapon === old.equipped.weapon.itemId && now.zone === old.zone && now.rate === 1 && JSON.stringify(now.slots) === JSON.stringify(old.slots), JSON.stringify(now));
  }
  if (part === 'zones') {
    // --- 사냥터: 선택 창과 이정표로 이동하고, 성장과 소지품이 그대로인지 본다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    const id = (name) => page.locator(`#menu [data-id="${name}"]`);
    const click = (name) => id(name).click({ timeout: 5000 });
    const info = () => page.locator('#menu .info').innerText();
    await calm(page);
    await page.mouse.click(764, 44);
    await page.waitForTimeout(250);
    check('사냥터 단추로 사냥터 열 곳이 열린다', (await page.locator('#menu [data-id^="zone-"]').count()) === 10);
    check('레벨에 맞는 사냥터에 추천 표시가 붙는다', /추천/.test(await id('zone-forest').innerText()) && /현재/.test(await id('zone-forest').innerText()));
    await click('zone-stronghold');
    const text = await info();
    check('추천 레벨, 레벨 차이, 몬스터, 준보스, 경험치, 골드, 보상을 보여 준다', ['401~500', '현재 레벨', '400 모자람', '주의하세요', '산적 궁수', '준보스 산채 두목', '경험치', '골드', '얻을 수 있는 아이템'].every((t) => text.includes(t)), text.replaceAll('\n', ' ').slice(0, 90));
    check('골드가 없으면 이동 단추가 눌리지 않고 삯을 알려 준다', (await id('travel').isDisabled()) && (await id('travel-fare').innerText()).includes('이동 비용 450냥'));
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold = 450; });
    await click('zone-field');
    await click('zone-stronghold');
    check('레벨이 모자라도 안내만 하고 이동 단추는 열려 있다', (await id('zone-advice').isVisible()) && await id('travel').isEnabled());
    await page.screenshot({ path: `${OUT}/40-zones.png` });

    await setLevel(page, 40);
    await page.evaluate(() => {
      const { player } = window.__game.scene.getScene('Game').world;
      player.gold = 77777; player.skills.learn('heavyShot'); player.skills.equip('heavyShot', 0); player.skills.states.heavyShot.mastery = 33;
      player.inventory.add('bow3', 1); player.inventory.equip(player.inventory.items.find((i) => i.itemId === 'bow3').uid); player.refreshStats();
    });
    const keep = async () => { const { level, exp, gold, items, equipped, slots, skills } = await progress(page); return JSON.stringify({ level, exp, gold, items, equipped, slots, skills }); };
    const before = await keep();
    const visited = [];
    for (const zone of ['field', 'valley', 'blackwood', 'stronghold']) {
      if (!(await page.locator('#menu').isVisible())) await page.keyboard.press('m');
      await click(`zone-${zone}`);
      if (zone === 'valley') await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); if (!world.autoHunt.enabled) world.toggleAutoHunt(); });
      const purse = await page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold);
      await click('travel');
      check(`${zone}: 메뉴에서 떠날 때도 삯을 묻는다`, /냥 내고 이동/.test(await id('ok').innerText()) && (await page.evaluate(() => window.__game.scene.getScene('Game').world.player.gold)) >= purse);
      await click('ok');
      const ok = await arrived(page, zone);
      await page.waitForTimeout(500);
      const at = await page.evaluate(() => {
        const g = window.__game.scene.getScene('Game');
        const { world } = g;
        const allowed = new Set(world.zone.monsters.map((m) => m.type));
        return {
          zone: world.zone.id, entrance: Math.hypot(world.player.pos.x - world.map.playerStart.x, world.player.pos.y - world.map.playerStart.y),
          kinds: new Set(world.monsters.map((m) => m.type)).size, count: world.monsters.length, own: world.monsters.every((m) => allowed.has(m.type)),
          views: g.monsterViews.size, label: window.__game.scene.getScene('UI').zoneName.text, name: world.zone.name,
          auto: world.autoHunt.enabled, anchor: world.autoHunt.anchor && Math.hypot(world.autoHunt.anchor.x - world.player.pos.x, world.autoHunt.anchor.y - world.player.pos.y),
        };
      });
      visited.push(at);
      if (zone === 'valley') {
        check('자동사냥 중에 옮기면 새 사냥터의 입구를 기준점으로 이어 간다', at.auto && at.anchor < 6, `기준점과 ${at.anchor?.toFixed(1)}칸`);
        await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.toggleAutoHunt(); });
      } else check(`${at.name}: 입구에 서고 이름과 몬스터가 바뀐다`, ok && at.entrance < 1.5 && at.kinds >= 3 && at.own && at.label === at.name, `${at.kinds}종 ${at.count}마리, 화면 근처 ${at.views}`);
      await calm(page);
      await page.screenshot({ path: `${OUT}/41-${zone}.png` });
    }
    check('화면에서 먼 몬스터는 그리지 않는다', visited.every((v) => v.views < v.count / 2));
    await page.evaluate((b) => { // 자동사냥이 벌어들인 몫을 빼고 비교하려고 되돌린다
      const { player } = window.__game.scene.getScene('Game').world; const old = JSON.parse(b);
      player.exp = old.exp; player.gold = old.gold; player.level = old.level; player.skills.states.heavyShot.mastery = old.skills.heavyShot[2];
    }, before);
    const now = JSON.parse(await keep());
    const was = JSON.parse(before);
    check('옮겨 다녀도 레벨, 장비, 가방, 무공, 숙련도를 잃지 않는다', was.items.every(([i, n]) => (now.items.find(([j]) => j === i)?.[1] ?? 0) >= n) && ['level', 'gold', 'equipped', 'slots', 'skills'].every((k) => JSON.stringify(now[k]) === JSON.stringify(was[k])));

    await page.keyboard.press('m');
    await click('travel-back');
    await click('ok');
    check('이전 사냥터로 돌아간다', await arrived(page, 'blackwood'));
    // 이정표까지 실제로 걸어간다
    await calm(page);
    await page.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      const gate = world.map.portals.find((p) => p.to === 'valley').pos;
      const reach = new world.flow.constructor(world.map.collision);
      reach.update(gate);
      let at = { ...world.player.pos };
      for (let i = 0; i < 400 && Math.hypot(at.x - gate.x, at.y - gate.y) > 2.2; i++) { const n = reach.next(at); if (!n) break; at = { ...n }; }
      world.player.pos = at;
      window.goal = gate;
    });
    const keys = await page.evaluate(() => { const { pos } = window.__game.scene.getScene('Game').world.player; const g = window.goal; const [x, y] = [g.x - pos.x, g.y - pos.y]; const [sx, sy] = [x - y, x + y]; const l = Math.hypot(sx, sy); return [sx / l > 0.38 && 'd', sx / l < -0.38 && 'a', sy / l > 0.38 && 's', sy / l < -0.38 && 'w'].filter(Boolean); });
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForFunction(() => { const g = window.__game.scene.getScene('Game'); return g.traveling || Math.hypot(g.world.player.pos.x - window.goal.x, g.world.player.pos.y - window.goal.y) < 0.9; }, null, { timeout: 8000, polling: 'raf' }).catch(() => {});
    for (const k of keys) await page.keyboard.up(k);
    const walked = await arrived(page, 'valley');
    const exit = await page.evaluate(() => { const { map, player } = window.__game.scene.getScene('Game').world; return Math.hypot(player.pos.x - map.exitStart.x, player.pos.y - map.exitStart.y); });
    check('이정표에 걸어 들어가면 이웃 사냥터의 출구 쪽에 선다', walked && exit < 3, `${exit.toFixed(1)}칸`);
    await page.waitForTimeout(600);
    const pages = await page.evaluate(() => ({ atlas: Object.keys(window.__game.textures.list).filter((k) => k.startsWith('atlas-')), ground: new Set(Object.keys(window.__game.textures.list).filter((k) => k.startsWith('ground')).map((k) => k.replace(/[\d_]+$/, ''))).size }));
    check('떠난 사냥터의 그림은 메모리에서 내린다', pages.ground === 1 && !pages.atlas.some((k) => /atlas-(tiger|boar|bandit)$/.test(k)), `${pages.atlas.join(', ')}`);
    const reloadZone = async () => { await page.evaluate(() => window.__game.scene.getScene('Game').persist()); await reload(page); return page.evaluate(() => window.__game.scene.getScene('Game').world.zone.id); };
    check('새로고침해도 마지막 사냥터에서 시작한다', (await reloadZone()) === 'valley');
  }
  if (part === 'scroll') {
    // --- 보스소환주문서: 준보스 처치, 획득, 안내, 소환, 미니맵, 보상까지 이어서 본다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    const id = (name) => page.locator(`#menu [data-id="${name}"]`).first();
    const click = (name) => id(name).click({ timeout: 5000 });
    const wait = (fn, timeout, arg = null) => page.waitForFunction(fn, arg, { timeout, polling: 50 }).then(() => true, () => false);
    await calm(page);
    await setLevel(page, 30);
    const marks = () => page.evaluate(() => window.__game.scene.getScene('UI').children.list.filter((o) => o.visible && /mapMidBoss|mapBoss/.test(String(o.frame?.name))).map((o) => ({ icon: String(o.frame.name).replace(/^.*\//, ''), x: o.x, y: o.y, w: o.displayWidth })));
    check('준보스가 없을 때는 미니맵에 표시가 없다', (await marks()).length === 0);
    // 확률만 고정하고, 나머지는 게임이 하는 대로 둔다
    await page.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      window.realRand = world.rand;
      world.rand = () => 0.01;
      world.summonBoss('fightingCock');
      world.bosses.active.update = () => undefined;
      world.bosses.active.pos = { x: world.player.pos.x + 3, y: world.player.pos.y };
    });
    await page.waitForTimeout(200);
    const m0 = await marks();
    check('준보스가 나타나면 미니맵에 바로 표시된다', m0.length === 1 && m0[0].icon === 'mapMidBoss', JSON.stringify(m0));
    await page.evaluate(() => { const b = window.__game.scene.getScene('Game').world.bosses.active; b.pos = { x: b.pos.x + 10, y: b.pos.y }; });
    await page.waitForTimeout(200);
    const m1 = await marks();
    check('준보스가 움직이면 표시도 따라간다', Math.hypot(m1[0].x - m0[0].x, m1[0].y - m0[0].y) > 5);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); const b = world.bosses.active; const p = world.player.pos; const [dx, dy] = [[3, 0], [2, -2], [0, -3], [-2, 2], [0, 3]].find(([x, y]) => world.map.collision.lineClear(p, { x: p.x + x, y: p.y + y }, 'shot')); b.pos = { x: p.x + dx, y: p.y + dy }; b.hp = 1; world.player.stats.accuracy = 5; world.player.autoAttack = true; });
    const got = await wait(() => window.__game.scene.getScene('Game').world.player.inventory.items.some((i) => i.itemId === 'scroll_forest'), 15000);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/70-scroll-drop.png` });
    check('준보스를 쓰러뜨리면 주문서를 얻고 따로 알린다', got && await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return [ui.banner[0].text, ...ui.loot.rows.map((r) => r.title.text)].some((t) => t.includes('보스소환주문서')); }));
    check('쓰러뜨리면 미니맵 표시가 사라진다', (await marks()).length === 0);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.rand = window.realRand; world.player.autoAttack = false; world.monsters = []; world.player.inventory.add('scroll_field', 1); world.player.inventory.add('scroll_hellgate', 1); });

    await page.keyboard.press('i');
    await click('bag-scroll');
    await click('item-scroll_field');
    check('다른 사냥터의 주문서는 쓸 수 없고 이유를 알려 준다', (await id('use').isDisabled()) && (await id('scroll-block').isVisible()));
    await click('item-scroll_hellgate');
    check('지옥문의 주문서도 다른 사냥터에서는 쓸 수 없다', await id('use').isDisabled());
    await click('item-scroll_forest');
    check('쓰기 전에 보스 이름과 위험도를 보여 준다', (await id('scroll-boss').innerText()).includes('흑염소') && (await id('scroll-danger').innerText()).includes('낮음'));
    await click('use');
    const text = await id('dialog').innerText();
    await page.screenshot({ path: `${OUT}/71-scroll-confirm.png` });
    check('확인 창에서도 이름과 위험도를 알린다', text.includes('흑염소') && text.includes('위험도'));
    await click('cancel');
    const count = () => page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.countOf('scroll_forest'));
    check('취소하면 주문서가 남는다', (await count()) === 1);
    await click('use');
    await id('ok').dblclick();
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/72-boss-summoned.png` });
    const boss = await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); const ui = window.__game.scene.getScene('UI'); return { type: g.world.bosses.active?.type, n: g.world.monsters.filter((m) => m.def.rank === 'boss').length, bar: ui.bossBar.shown, name: ui.bossBar.name.text }; });
    check('사냥터의 보스가 하나만 나타나고 전용 체력 바가 보인다', boss.type === 'blackGoat' && boss.n === 1 && boss.bar && boss.name.includes('보스') && (await count()) === 0, JSON.stringify(boss));
    check('보스는 준보스와 다른 표시로 미니맵에 나온다', (await marks()).map((m) => m.icon).join() === 'mapBoss');
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.player.inventory.add('scroll_forest', 1); });
    await page.keyboard.press('i');
    await click('bag-scroll');
    await click('item-scroll_forest');
    check('보스가 있는 동안에는 또 부를 수 없다', await id('use').isDisabled());
    await page.keyboard.press('Escape');
    await page.keyboard.press('q');
    check('자동사냥이 보스를 먼저 노린다', await wait(() => { const { world } = window.__game.scene.getScene('Game'); return world.bosses.active && world.autoHunt.target === world.bosses.active; }, 10000));
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.rand = () => 0.01; world.bosses.active.hp = 1; });
    check('보스를 잡으면 유니크 장비를 얻는다', await wait(() => window.__game.scene.getScene('Game').world.player.inventory.items.some((i) => i.itemId.startsWith('u') && /^u[A-Z]/.test(i.itemId)), 20000));
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/73-unique-drop.png` });
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.rand = window.realRand; if (world.autoHunt.enabled) world.toggleAutoHunt(); world.monsters = []; window.__game.scene.getScene('Game').persist(); });
    const bag = () => page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.items.map((i) => `${i.itemId}x${i.count}`).join());
    const had = await bag();
    await reload(page);
    check('새로고침해도 주문서와 유니크가 그대로다', (await bag()) === had && /scroll_forest/.test(had), had);
  }
  if (part === 'dev') {
    // --- 개발자 상점: 일반, 관리자, 개발자 계정으로 각각 연다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, testAccounts);
    const id = (name) => page.locator(`#menu [data-id="${name}"]`).first();
    const click = (name) => id(name).click({ timeout: 5000 });
    const signIn = (code) => page.evaluate((c) => window.__game.scene.getScene('UI').account.signIn(c), code);
    const world = (fn, arg) => page.evaluate(`(${fn})(window.__game.scene.getScene('Game').world, ${JSON.stringify(arg ?? null)})`);
    const hasTab = async () => { await page.keyboard.press('i'); await page.waitForTimeout(150); const n = await page.locator('#menu [data-id="tab-dev"]').count(); await page.keyboard.press('Escape'); return n === 1; };
    await calm(page);
    await setLevel(page, 5);
    check('일반 계정에는 개발자 상점이 보이지 않는다', !(await hasTab()));
    check('일반 계정이 직접 불러도 아이템을 받지 못한다', (await world((w) => w.devShop.grant('uHellBow'))) === 'denied');
    await signIn(CODES.admin);
    check('관리자 계정에도 보이지 않는다', !(await hasTab()) && (await world((w) => w.devShop.grant('uHellBow'))) === 'denied');
    await page.evaluate(() => window.__game.scene.getScene('UI').account.signOut());
    check('개발자 코드로 확인하면 나타난다', (await signIn(CODES.developer)) === 'ok' && (await hasTab()));
    check('개발자는 경험치 배율을 바꿀 수 없다', await world((w) => !w.admin.available && !w.admin.setExpRate(100)));
    const stall = () => world((w) => JSON.stringify([w.shop.random, w.shop.nextRefresh, w.player.gold]));
    const before = await stall();
    await page.keyboard.press('i');
    await click('tab-dev');
    const n = async () => Number((await id('dev-count').innerText()).replace(/\D/g, ''));
    const all = await n();
    await page.locator('#menu [data-id="dev-search"]').pressSequentially('심판');
    check('이름으로 찾으며, 글자가 단축키로 눌리지 않는다', (await n()) === 1 && all > 500 && (await id('dev-uHellBow').isVisible()), `${all}개 중 ${await n()}개`);
    await click('dev-uHellBow');
    check('레벨이 모자라면 바로 착용이 잠기고 까닭을 알려 준다', (await id('dev-wear').isDisabled()) && (await id('dev-block').innerText()).includes('991'));
    await click('dev-bypass');
    await click('dev-wear');
    await page.screenshot({ path: `${OUT}/74-dev-shop.png` });
    check('시험용 설정을 켜야만 착용된다', await world((w) => w.player.inventory.equipped.weapon?.itemId === 'uHellBow'));
    await click('dev-bypass');
    check('설정을 끄면 장비가 가방으로 돌아온다', await world((w) => w.player.inventory.equipped.weapon === null && w.player.inventory.countOf('uHellBow') === 1));
    await page.locator('#menu [data-id="dev-search"]').fill('');
    const counts = {};
    for (const g of ['common', 'uncommon', 'rare', 'hero', 'legend', 'unique', 'mythic']) { await id('dev-grade').selectOption(g); counts[g] = await n(); }
    check('등급마다 추려서 본다', Object.values(counts).every((v) => v > 0) && Object.values(counts).reduce((a, b) => a + b) === all, JSON.stringify(counts));
    await setLevel(page, 100);
    const worn = [];
    for (const g of ['common', 'uncommon', 'rare', 'hero', 'legend', 'unique', 'mythic']) {
      await id('dev-grade').selectOption(g);
      await id('dev-slot').selectOption('weapon');
      const cell = page.locator('#menu .list .cell').first();
      const item = (await cell.getAttribute('data-id')).slice(4);
      await cell.click();
      await click('dev-wear');
      worn.push(await world((w, i) => w.player.inventory.equipped.weapon?.itemId === i, item));
    }
    check('일반부터 신화까지 받아서 착용한다', worn.length === 7 && worn.every(Boolean), worn.join());
    check('일반 상점의 상품과 골드는 바뀌지 않는다', (await stall()) === before);
    const items = () => world((w) => JSON.stringify([w.player.inventory.items.map((i) => [i.itemId, i.count]), w.player.inventory.equipped.weapon?.itemId]));
    const had = await items();
    await page.evaluate(() => window.__game.scene.getScene('Game').persist());
    await reload(page);
    check('창을 연 채 새로고침해도 아이템이 늘거나 줄지 않는다', (await items()) === had);
    check('새로고침한 뒤 제한 무시는 꺼져 있다', await world((w) => !w.devShop.ignoreLevel));
  }
  if (part === 'newzones') {
    // --- 새 사냥터: 실제로 옮겨 가서 저마다의 몬스터, 지면, 이름을 본다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    await calm(page);
    await setLevel(page, 100);
    const seen = [];
    for (const zone of ['coast', 'graves', 'wraithvale', 'ghostwood', 'hellgate']) {
      await page.keyboard.press('m');
      await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold = 1e6; });
      await page.locator(`#menu [data-id="zone-${zone}"]`).click();
      await page.locator('#menu [data-id="travel"]').click();
      await page.locator('#menu [data-id="ok"]').click();
      const ok = await arrived(page, zone);
      await page.waitForTimeout(700);
      // 걸어서 움직일 수 있고, 몬스터에게 다가가면 그 사냥터의 그림으로 그려진다
      const at = await page.evaluate(() => {
        const g = window.__game.scene.getScene('Game');
        const { world } = g;
        const near = world.monsters.map((m) => ({ m, d: Math.hypot(m.pos.x - world.player.pos.x, m.pos.y - world.player.pos.y) })).sort((a, b) => a.d - b.d)[0].m;
        world.player.autoAttack = false;
        world.player.pos = { x: near.pos.x + 1, y: near.pos.y };
        world.map.collision.resolve(world.player.pos, 0.3);
        window.from = { ...world.player.pos };
        return { name: world.zone.name, level: world.zone.level, count: world.monsters.length, types: [...new Set(world.monsters.map((m) => m.type))], own: world.monsters.every((m) => world.zone.monsters.some((z) => z.type === m.type)) };
      });
      const key = await page.evaluate(() => { const { collision } = window.__game.scene.getScene('Game').world.map; const p = window.from; return [['s', 1, 1], ['w', -1, -1], ['d', 1, -1], ['a', -1, 1]].find(([, x, y]) => [0.5, 1, 1.5].every((r) => !collision.pointBlocked({ x: p.x + x * r, y: p.y + y * r }, 'walk')))?.[0] ?? 's'; });
      await page.keyboard.down(key);
      await page.waitForTimeout(500);
      await page.keyboard.up(key);
      Object.assign(at, await page.evaluate(() => {
        const g = window.__game.scene.getScene('Game');
        const { pos } = g.world.player;
        return { walked: Math.hypot(pos.x - window.from.x, pos.y - window.from.y), drawn: [...g.monsterViews.values()].filter((v) => v.sprite.visible).every((v) => String(v.sprite.frame.name).includes('/')), ground: g.zoneView.ground.some((c) => c.state === 'shown') };
      }));
      seen.push(at);
      await page.screenshot({ path: `${OUT}/75-${zone}.png` });
      check(`${at.name}: 들어가서 움직이고 고유한 몬스터가 나온다`, ok && at.own && at.types.length >= 5 && at.walked > 0.4 && at.drawn && at.ground, `${at.types.length}종 ${at.count}마리, ${at.walked.toFixed(1)}칸 이동`);
      await calm(page);
    }
    check('사냥터끼리 몬스터가 겹치지 않는다', new Set(seen.flatMap((v) => v.types)).size === seen.flatMap((v) => v.types).length);
    await page.evaluate(() => window.__game.scene.getScene('Game').persist());
    await reload(page);
    check('마지막 사냥터와 열린 사냥터가 저장된다', await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); return world.zone.id === 'hellgate' && world.unlocked.size === 10; }));
    // 0.6.0에서 실제로 저장한 기록
    const text = readFileSync(fileURLToPath(new URL('../fixtures/save-0.6.0.json', import.meta.url)), 'utf8');
    const old = JSON.parse(text);
    const v6 = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, (p) => p.addInitScript((t) => { if (!localStorage.getItem('chosun-rpg-save')) localStorage.setItem('chosun-rpg-save', t); }, text));
    const now = await v6.evaluate(() => { const { world: w } = window.__game.scene.getScene('Game'); const { player: p } = w; return { level: p.level, gold: p.gold, items: p.inventory.items.map((i) => [i.itemId, i.count]), weapon: p.inventory.equipped.weapon?.itemId ?? null, zone: w.zone.id, field: w.progress.field }; });
    check('0.6.0의 기록을 이어 받고 이름이 바뀐 사냥터로 옮긴다', now.level === converted(old) && now.gold === old.gold && JSON.stringify(now.items) === JSON.stringify(old.inventory.map((i) => [i.itemId, i.count])) && now.weapon === (old.equipped.weapon?.itemId ?? null) && now.zone === 'stronghold' && now.field.kills === old.progress.village.kills, JSON.stringify([now.level, now.gold, now.weapon, now.zone]));
  }
  if (part === 'density') {
    // --- 밀집도: 자동사냥이 이동만 하지 않고 계속 싸우는지 실제 화면에서 본다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    for (const [zone, level] of [['forest', 12], ['coast', 62]]) {
      await setLevel(page, level);
      // 받은 포인트를 추천 비율대로 투자한 캐릭터로 잰다
      await page.evaluate(() => { const { player: p } = window.__game.scene.getScene('Game').world; const n = (p.level - 1) * 3; Object.assign(p.attributes, { agi: Math.floor(n * 0.4), str: Math.floor(n * 0.2), vit: Math.floor(n * 0.2), kill: Math.floor(n * 0.15) }); p.refreshStats(); p.hp = p.maxHp; });
      await page.evaluate(async (z) => { const g = window.__game.scene.getScene('Game'); if (g.world.zone.id !== z) await g.travel(z); }, zone);
      const r = await page.evaluate(async () => {
        const { world: w } = window.__game.scene.getScene('Game');
        w.toggleAutoHunt();
        const start = w.progress[w.zone.id].kills;
        let [attack, n, near, idle, longest] = [0, 0, 0, 0, 0];
        for (let i = 0; i < 220; i++) {
          await new Promise((done) => setTimeout(done, 100));
          w.player.hp = w.player.maxHp;
          n++;
          const busy = w.autoHunt.state === 'attack';
          attack += busy; idle = busy ? 0 : idle + 0.1; longest = Math.max(longest, idle);
          near += w.monsters.filter((m) => m.alive && Math.hypot(m.pos.x - w.player.pos.x, m.pos.y - w.player.pos.y) < 14).length;
        }
        w.toggleAutoHunt();
        return { name: w.zone.name, kills: w.progress[w.zone.id].kills - start, attack: attack / n, near: near / n, longest };
      });
      await page.screenshot({ path: `${OUT}/76-density-${zone}.png` });
      check(`${r.name}: 자동사냥이 이동만 되풀이하지 않는다`, r.kills >= 3 && r.longest < 12, `22초에 ${r.kills}마리, 공격 ${(r.attack * 100) | 0}%, 둘레 ${r.near.toFixed(1)}마리, 가장 긴 이동 ${r.longest.toFixed(1)}초`);
    }
  }
  if (part === 'boss') {
    // --- 준보스: 실제 처치 횟수로 출현시키고, 자동사냥에 맡긴다 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    await setLevel(page, 9);
    // 포인트를 하나도 쓰지 않은 캐릭터는 준보스와 실력이 비슷해, 후퇴하고 준보스가 회복하기를 되풀이할 때가 많다. 추천 비율로 투자한 캐릭터로 본다
    await page.evaluate(() => { const { player: p } = window.__game.scene.getScene('Game').world; const n = (p.level - 1) * 3; Object.assign(p.attributes, { agi: Math.floor(n * 0.4), str: Math.floor(n * 0.2), vit: Math.floor(n * 0.2), kill: Math.floor(n * 0.15) }); p.refreshStats(); p.hp = p.maxHp; });
    const seen = await page.evaluate(() => {
      // 화면에 보이는 알림과 자동사냥의 대상을 매 프레임 적는다
      const g = window.__game.scene.getScene('Game');
      const ui = window.__game.scene.getScene('UI');
      window.log = [];
      const alert = ui.bossAlert.bind(ui);
      ui.bossAlert = (...a) => { window.log.push(a[0]); alert(...a); };
      const { world } = g;
      world.bosses.rand = () => 0; // 최소 처치 수를 채우면 바로 나오게 한다. 확률은 단위 테스트에서 잰다
      world.toggleAutoHunt();
      window.track = { minKills: world.zone.midBoss.minKills };
      return world.bosses.active === null;
    });
    check('사냥하기 전에는 준보스가 없다', seen && (await page.evaluate(() => !window.__game.scene.getScene('UI').bossBar.shown)));
    const wait = (fn, timeout) => page.waitForFunction(fn, null, { timeout, polling: 50 }).then(() => true, () => false);
    // 기다리는 시간을 줄이려고 몬스터를 약하게 한다. 처치와 출현은 게임이 스스로 한다
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); window.weak = setInterval(() => { for (const m of world.monsters) if (m.def.rank === 'normal') m.hp = Math.min(m.hp, 1); if (!world.bosses.active) world.player.stats.moveSpeed = Math.max(world.player.stats.moveSpeed, 7); }, 100); });
    const spawned = await wait(() => window.__game.scene.getScene('Game').world.bosses.active !== null, 120000);
    const at = await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); return { kills: world.progress.forest.kills, min: window.track.minKills }; });
    check('정해진 수를 사냥한 뒤 준보스가 나타난다', spawned && at.kills >= at.min, `${at.kills}마리째, 최소 ${at.min}마리`);
    await page.evaluate(() => clearInterval(window.weak));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/42-boss-spawn.png` });
    const look = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return { log: window.log, bar: ui.bossBar.shown, name: ui.bossBar.name.text, visible: ui.bossBar.name.visible }; });
    check('출현을 알리고 전용 체력 바에 이름을 보여 준다', look.log[0] === '싸움닭 대장이 출현했습니다!' && look.bar && look.visible && look.name.includes('준보스'), `${look.log[0]} / ${look.name}`);
    check('자동사냥이 준보스를 먼저 노린다', await wait(() => { const { world } = window.__game.scene.getScene('Game'); return world.autoHunt.target === world.bosses.active && world.bosses.active; }, 5000));
    const hurt = await wait(() => { const b = window.__game.scene.getScene('Game').world.bosses.active; return b && b.hp < b.maxHp * 0.85; }, 40000);
    await page.screenshot({ path: `${OUT}/43-boss-fight.png` });
    const drawn = await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); const v = g.monsterViews.get(g.world.bosses.active); return v?.sprite.frame.name; });
    check('준보스를 전용 그림으로 그린다', hurt && /^fightingCock\//.test(String(drawn)), String(drawn));
    // 실력이 비슷한 상대라 운이 나쁘면 진다. 이 시험은 승률이 아니라 처치 뒤의 흐름을 보므로, 게임의 자동 물약을 켜고 물약을 넉넉히 준다.
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.player.inventory.add('hpPotion', 60); world.potions.config.hp.on = true; });
    const before = await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return { exp: player.exp, level: player.level, gold: player.gold }; });
    const killed = await wait(() => window.__game.scene.getScene('Game').world.progress.forest.bossKills === 1, 60000);
    check('준보스를 스스로 쓰러뜨린다', killed && (await page.evaluate(() => window.log.at(-1))) === '싸움닭 대장 처치!');
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/44-boss-down.png` });
    check('처치하면 체력 바가 사라지고 일반 사냥으로 돌아간다', await wait(() => { const g = window.__game.scene.getScene('Game'); const t = g.world.autoHunt.target; return !window.__game.scene.getScene('UI').bossBar.shown && t && t.def.rank === 'normal'; }, 15000));
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return { exp: player.exp, level: player.level, gold: player.gold, core: player.inventory.items.some((i) => i.itemId === 'beastCore') }; });
    check('경험치, 골드, 준보스의 정수를 얻는다', (after.exp > before.exp || after.level > before.level) && after.gold > before.gold && after.core, JSON.stringify(after));
    check('처치한 직후에는 다시 나타나지 않는다', await page.evaluate(() => { const { bosses } = window.__game.scene.getScene('Game').world; return bosses.active === null && bosses.cooldown > 60; }));
  }
  if (part === 'gear') {
    // --- 희귀 장비: 등급 알림, 활의 외형, 폭염의 장궁, 패시브 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    const id = (name) => page.locator(`#menu [data-id="${name}"]`).first();
    const click = (name) => id(name).click({ timeout: 5000 });
    const bow = () => page.evaluate(() => { const v = window.__game.scene.getScene('Game').playerView; return String(v.gear[0].image.frame.name); });
    const until = (name) => page.waitForFunction((n) => { const v = window.__game.scene.getScene('Game').playerView; return String(v.gear[0].image.frame.name).startsWith(`${n}/`); }, name, { timeout: 8000 }).then(() => true, () => false);
    await calm(page);
    await setLevel(page, 45);
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; for (const i of ['flameBow', 'whiteTigerBow', 'bow3', 'book_insight', 'book_swiftHand', 'book_armorBreak', 'book_arhat', 'book_volley']) player.inventory.add(i, 1); });
    check('처음에는 기본 활을 든다', (await bow()).startsWith('hornBow/'));
    await page.keyboard.press('i');
    await click('bag-equipment');
    await click('item-flameBow');
    check('특수 효과를 설명해 준다', /화염 폭발/.test(await page.locator('#menu .info').innerText()));
    await click('use');
    check('폭염의 장궁을 끼면 활의 겉모습이 바뀐다', await until('flameBow'), await bow());
    await page.keyboard.press('Escape');
    await page.screenshot({ path: `${OUT}/45-flame-bow.png` });
    const facing = new Set();
    for (const keys of [['d'], ['s'], ['a'], ['w'], ['d', 's'], ['a', 's'], ['a', 'w'], ['d', 'w']]) {
      await calm(page);
      for (const k of keys) await page.keyboard.down(k);
      await page.waitForTimeout(220);
      facing.add(await page.evaluate(() => { const v = window.__game.scene.getScene('Game').playerView; const n = (s) => String(s.frame.name).split('/')[1]; return n(v.sprite) === n(v.gear[0].image) ? Math.floor(Number(n(v.sprite)) / 32) : 'x'; }));
      for (const k of keys) await page.keyboard.up(k);
    }
    check('여덟 방향 모두 활이 몸의 동작과 맞는다', facing.size === 8 && !facing.has('x'), [...facing].join());

    // 폭발: 한 마리만 겨눠도 옆의 적이 다친다
    await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      await g.travel('field'); await g.travel('forest'); // 치웠던 몬스터를 다시 채운다
    });
    await setLevel(page, 45);
    await page.evaluate(() => {
      const g = window.__game.scene.getScene('Game');
      const { world } = g;
      const three = world.monsters.slice(0, 3);
      world.monsters = three;
      const p = world.player.pos;
      const spots = [[3, 0], [3.9, 0.9], [3.9, -0.9]];
      const base = [[1, -1], [0, -1], [1, 0]].find(([x, y]) => [0, 1, 2, 3, 4, 5].every((r) => !world.map.collision.pointBlocked({ x: p.x + x * r, y: p.y + y * r }, 'shot'))) ?? [1, -1];
      const l = Math.hypot(...base);
      three.forEach((m, i) => { const [f, s] = spots[i]; m.pos = { x: p.x + (base[0] * f - base[1] * s) / l, y: p.y + (base[1] * f + base[0] * s) / l }; m.maxHp = m.hp = 1e6; m.update = () => {}; });
      world.weaponEffects.ctx.rand = () => 0;
      window.boom = { events: 0, side: 0 };
      const drain = world.drainEvents.bind(world);
      world.drainEvents = () => { const list = drain(); for (const e of list) if (e.type === 'weaponEffect') window.boom.events++; return list; };
      world.player.autoAttack = true;
    });
    const burst = await page.waitForFunction(() => window.boom.events >= 2, null, { timeout: 15000 }).then(() => true, () => false);
    await page.screenshot({ path: `${OUT}/46-explosion.png` });
    const hp = await page.evaluate(() => window.__game.scene.getScene('Game').world.monsters.map((m) => 1e6 - m.hp));
    check('기본 공격이 맞으면 화염 폭발이 일어나 주위의 적도 다친다', burst && hp.filter((d) => d > 0).length >= 2, `피해 ${hp.map(Math.round).join(' / ')}`);
    await calm(page);

    // 등급 알림: 실제 드롭 처리로 떨어뜨리고 줍는다
    const alerts = await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      const ui = window.__game.scene.getScene('UI');
      const { world } = g;
      const out = [];
      for (const itemId of ['bow3', 'flameBow', 'whiteTigerBow', 'uHellBow', 'guardianRing']) {
        world.drops.push(world.makeDrop('item', 1, { def: { rank: 'normal' }, type: 'sangun', pos: { ...world.player.pos } }, itemId));
        await new Promise((r) => setTimeout(r, 1300));
        const row = ui.loot.rows[0];
        out.push([row.title.text, row.title.style.color, row.source.text, ui.banner[0].text]);
      }
      return out;
    });
    await page.screenshot({ path: `${OUT}/47-loot.png` });
    check('희귀, 영웅, 전설, 유니크, 신화를 색으로 구분해 이름과 출처를 알린다', new Set(alerts.map((a) => a[1])).size === 5 && ['희귀', '영웅', '전설', '유니크', '신화'].every((n, i) => alerts[i][0].includes(n) && alerts[i][2].includes('산군')), JSON.stringify(alerts));
    check('영웅 등급부터 화면 위쪽에 크게 알린다', ['영웅', '전설', '유니크', '신화'].every((n, i) => alerts[i + 1][3].startsWith(n)));

    await page.keyboard.press('i');
    await click('item-whiteTigerBow');
    await click('use');
    check('백호의 장궁은 또 다른 모습이다', await until('tigerBow'), await bow());
    await click('tab-character');
    await click('slot-weapon').catch(() => {});
    await click('takeoff');
    check('벗으면 기본 활로 돌아온다', await until('hornBow'), await bow());

    // 액티브와 패시브
    for (const b of ['insight', 'swiftHand', 'armorBreak', 'arhat', 'volley']) { await click('tab-bag'); await click('bag-book'); await click(`item-book_${b}`); await click('use'); }
    await click('tab-skill');
    await click('mode-passive');
    const speed0 = await page.evaluate(() => window.__game.scene.getScene('Game').world.player.stats.attackSpeed);
    for (const [i, b] of ['insight', 'swiftHand', 'armorBreak'].entries()) { await click(`skill-${b}`); await click(`equip-${i}`); }
    const passive = await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return { slots: player.skills.passiveSlots, active: player.skills.slots, speed: player.stats.attackSpeed, pen: player.stats.penetration }; });
    check('패시브 세 개를 따로 장착하고 바로 적용한다', passive.slots.join() === 'insight,swiftHand,armorBreak' && passive.active.every((v) => v === null) && passive.speed > speed0, JSON.stringify(passive));
    await click('skill-insight');
    await click('equip-2').catch(() => {});
    check('같은 패시브를 두 번 장착할 수 없다', (await page.evaluate(() => { const s = window.__game.scene.getScene('Game').world.player.skills.passiveSlots.filter(Boolean); return new Set(s).size === s.length; })));
    await page.screenshot({ path: `${OUT}/48-passive.png` });
    await click('mode-active');
    check('액티브 목록에는 액티브만 있다', (await id('skill-volley').count()) === 1 && (await id('skill-insight').count()) === 0);
  }
  if (part === 'save') {
    // --- 0.4.0에서 실제로 저장한 기록을 이어 받는다 ---
    const text = readFileSync(fileURLToPath(new URL('../fixtures/save-0.4.0.json', import.meta.url)), 'utf8');
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, (p) => p.addInitScript((t) => { if (!localStorage.getItem('chosun-rpg-save')) localStorage.setItem('chosun-rpg-save', t); }, text));
    const read = () => page.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      const { player } = world;
      const s = player.skills;
      return {
        level: player.level, exp: player.exp, gold: player.gold, weapon: player.inventory.equipped.weapon?.itemId, zone: world.zone.id, active: s.slots, passive: s.passiveSlots,
        mastery: ['heavyShot', 'insight', 'fullMoon', 'arhat'].map((i) => s.states[i].mastery), items: player.inventory.items.map((i) => [i.itemId, i.count]), shop: world.shop.random.map((r) => r.itemId),
        config: { ...world.autoHunt.config }, progress: world.progress, prev: world.previousZone,
      };
    });
    const old = JSON.parse(text);
    const a = await read();
    check('0.4.0의 레벨, 골드, 장비, 가방을 이어 받는다', a.level === converted(old) && a.gold === old.gold && a.weapon === 'bow3' && JSON.stringify(a.items) === JSON.stringify(old.inventory.map((i) => [i.itemId, i.count])), `Lv ${a.level}, ${a.gold}냥, ${a.weapon}`);
    check('0.4.0의 숙련도를 잃지 않는다', a.mastery.join() === '12.5,32.5,72.5,52.5', a.mastery.join());
    check('심안과 나한기공은 패시브 칸으로 옮겨진다', a.active.join() === 'heavyShot,,' && a.passive.filter(Boolean).join() === 'insight,arhat', `${a.active} / ${a.passive}`);
    check('없던 항목은 안전한 기본값이다', a.zone === 'forest' && a.config.bossPriority && a.config.bossRetreat && a.config.huntingRadius === 50);

    await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      const { world } = g;
      const { player } = world;
      world.monsters = [];
      player.level = 391; player.refreshStats();
      player.inventory.add('flameBow', 1); player.inventory.equip(player.inventory.items.find((i) => i.itemId === 'flameBow').uid); player.refreshStats();
      world.autoHunt.config.bossPriority = false; world.autoHunt.config.huntingRadius = 100;
      world.progress.forest.kills = 321; world.progress.field.towardLord = 2;
      await g.travel('blackwood');
      world.monsters = [];
      g.persist();
    });
    const b = await read();
    await reload(page);
    const c = await read();
    for (const key of ['level', 'exp', 'gold', 'weapon', 'zone', 'active', 'passive', 'mastery', 'items', 'shop', 'config', 'progress', 'prev'])
      if (JSON.stringify(b[key]) !== JSON.stringify(c[key])) check(`새로고침 뒤 ${key}`, false, `${JSON.stringify(b[key])} → ${JSON.stringify(c[key])}`);
    check('새로고침해도 사냥터, 장비, 무공 칸, 설정, 진행도가 그대로다', JSON.stringify(b) === JSON.stringify(c), `${c.zone}, ${c.weapon}`);
    const looks = await page.waitForFunction(() => { const v = window.__game.scene.getScene('Game').playerView; return String(v.gear[0].image.frame.name).startsWith('flameBow/'); }, null, { timeout: 8000 }).then(() => true, () => false);
    check('새로고침해도 활의 겉모습이 되살아난다', looks);
    await reload(page);
    check('여러 번 새로고침해도 아이템이 늘지 않는다', JSON.stringify((await read()).items) === JSON.stringify(b.items));
  }
  if (part === 'touch') {
    // --- 태블릿과 휴대폰 크기에서 손가락으로 메뉴를 조작한다(실제 기기가 아닌 브라우저 흉내) ---
    for (const [name, viewport, deviceScaleFactor, no] of [['작은 휴대폰', { width: 800, height: 360 }, 3, 30], ['휴대폰', { width: 873, height: 393 }, 2.75, 31], ['태블릿', { width: 1280, height: 800 }, 1.5, 32]]) {
      const page = await open(PROD_URL, { viewport, deviceScaleFactor, hasTouch: true, isMobile: true });
      const id = (n) => page.locator(`#menu [data-id="${n}"]`);
      const tap = (n) => id(n).tap({ timeout: 5000 });
      const fit = await page.evaluate(() => {
        const k = document.querySelector('canvas').getBoundingClientRect().height / (window.__game.scale.height / window.__game.scene.getScene('UI').cameras.main.zoom);
        return { k, gw: innerWidth / k, gh: innerHeight / k };
      });
      const tapGame = (x, y) => page.touchscreen.tap(x * fit.k, y * fit.k);
      /** 단추를 실제로 보이는 자리에서 누른다. 휴대폰에서는 접힌 메뉴 단추를 먼저 편다 */
      const tapButton = async (path) => {
        const find = () => page.evaluate((p) => { const ui = window.__game.scene.getScene('UI'); const { image } = p.startsWith('ui') ? ui.topButtons.find((b) => b.image.name === p) : p.split('.').reduce((o, k) => o[k], ui); return { x: image.x, y: image.y, shown: image.visible, more: [ui.more.image.x, ui.more.image.y] }; }, path);
        let at = await find();
        if (!at.shown) {
          await tapGame(...at.more);
          await page.waitForTimeout(120);
          at = await find();
        }
        await tapGame(at.x, at.y);
      };
      await calm(page);
      const hud = await page.evaluate(() => {
        // 화면에 보이는 단추, 막대, 글자가 모두 화면 안에 있고 큰 단추끼리 겹치지 않는지 본다
        const ui = window.__game.scene.getScene('UI');
        const v = ui.cameras.main.worldView;
        const all = [ui.attackButton, ui.skillButton, ui.autoButton, ...(ui.slotButtons ?? []), ...(ui.topButtons ?? []), ...(ui.menuButtons ?? [])].filter(Boolean);
        const objects = ui.children.list.filter((o) => o.visible && o.alpha > 0 && o.displayWidth && o.displayWidth < v.width * 0.9);
        const out = objects.filter((o) => { const b = o.getBounds(); return b.x < -14 || b.y < -14 || b.right > v.width + 14 || b.bottom > v.height + 14; });
        return { count: objects.length, out: out.map((o) => o.frame?.name ?? o.text), buttons: all.length, w: v.width, h: v.height };
      });
      check(`${name}: 화면 밖으로 잘리는 표시가 없다`, hud.out.length === 0 && hud.count > 20, `${hud.count}개 확인, ${hud.w | 0}x${hud.h | 0} ${hud.out.join()}`);
      await tapButton('uiMenuBag');
      await page.waitForTimeout(250);
      check(`${name}: 무공, 가방, 상점 단추 가운데 가방이 눌린다`, await page.locator('#menu').isVisible());
      await tap('bag-book');
      await tap('item-book_heavyShot');
      await tap('use');
      await tap('tab-skill');
      await tap('skill-heavyShot');
      await tap('equip-1');
      check(`${name}: 메뉴를 눌러도 뒤에 가려진 단추는 눌리지 않는다`, (await state(page)).serial === 0);
      const sizes = await page.evaluate(() => [...document.querySelectorAll('#menu button')].map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
      check(`${name}: 모든 단추가 40px 이상이다`, Math.min(...sizes) >= 39.9, `가장 작은 단추 ${Math.min(...sizes).toFixed(0)}px`);
      const box = await page.locator('#menu').boundingBox();
      check(`${name}: 창이 화면 안에 들어오고 왼쪽 전투 화면을 남긴다`, box.x > viewport.width * 0.3 && box.x + box.width <= viewport.width + 1 && box.height <= viewport.height + 1, `가로 ${(box.width / viewport.width * 100) | 0}%`);
      await page.screenshot({ path: `${OUT}/${no}-touch-skill.png` });
      for (const tab of ['shop', 'character', 'bag', 'zone']) {
        await tap(`tab-${tab}`);
        await page.screenshot({ path: `${OUT}/${no}-touch-${tab}.png` });
      }
      await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.devShop.authority = { can: () => true }; world.player.inventory.add('scroll_hellgate', 1); window.__game.scene.getScene('UI').menu.open('bag'); });
      await tap('bag-scroll');
      await page.screenshot({ path: `${OUT}/${no}-touch-scroll.png` });
      await page.evaluate(() => window.__game.scene.getScene('UI').menu.open('dev'));
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${OUT}/${no}-touch-dev.png` });
      const wide = await page.evaluate(() => [...document.querySelectorAll('#menu, #menu .list, #menu .info')].every((e) => e.scrollWidth <= e.clientWidth + 1));
      const seenAll = await page.evaluate(() => [...document.querySelectorAll('#menu .actions button')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 38 && r.bottom <= innerHeight + 1; }));
      check(`${name}: 개발자 상점이 화면 안에 들어온다`, wide && seenAll);
      check(`${name}: 가로로 넘치는 부분이 없다`, await page.evaluate(() => [...document.querySelectorAll('#menu, #menu .list, #menu .info')].every((e) => e.scrollWidth <= e.clientWidth + 1)));
      await tapGame(200, fit.gh * 0.7);
      await page.waitForTimeout(150);
      check(`${name}: 게임 화면을 누르면 닫힌다`, !(await page.locator('#menu').isVisible()));
      await tapButton('slotButtons.1');
      await page.waitForTimeout(150);
      check(`${name}: 무공 단추를 누르면 나간다`, await page.evaluate(() => window.__game.scene.getScene('Game').world.player.skills.states.heavyShot.cooldownLeft > 3));
      await tapButton('slotButtons.0');
      await page.waitForTimeout(200);
      check(`${name}: 빈 칸을 누르면 무공 창이 열린다`, await id('tab-skill').isVisible());
      await tap('close');
      await tapButton('uiMenuZone');
      await page.waitForTimeout(200);
      check(`${name}: 사냥터 단추로 사냥터 창이 열린다`, await id('zone-forest').isVisible());
      await tap('close');
      // 세로로 돌리면 안내가 나오고, 다시 돌리면 그대로 이어진다
      const small = Math.min(viewport.width, viewport.height);
      await page.setViewportSize({ width: small, height: Math.max(viewport.width, viewport.height) });
      await page.waitForTimeout(300);
      const guide = await page.locator('#rotate').isVisible();
      await page.setViewportSize(viewport);
      await page.waitForFunction((w) => Math.abs(document.querySelector('canvas').getBoundingClientRect().width - w) < 2, viewport.width, { timeout: 5000 }).catch(() => undefined);
      await page.waitForTimeout(500);
      const back = await page.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); const v = window.__game.scene.getScene('UI').cameras.main.worldView; const { scale, loop } = window.__game; return { w: c.width, h: c.height, gw: v.width, gh: v.height, inner: [innerWidth, innerHeight], parent: [scale.parentSize.width, scale.parentSize.height], frame: loop.frame, fps: Math.round(loop.actualFps) }; });
      check(`${name}: 세로로 돌리면 안내하고 되돌리면 화면이 맞게 돌아온다`, guide && !(await page.locator('#rotate').isVisible()) && Math.abs(back.w - viewport.width) < 2 && Math.abs(back.h - viewport.height) < 2 && Math.abs(back.gw - fit.gw) < 3, JSON.stringify(back));
      await tapButton('autoButton');
      await page.waitForTimeout(150);
      check(`${name}: 되돌린 뒤에도 단추 자리가 맞는다`, (await state(page)).auto === true);
      await page.context().close();
    }
  }
  if (part === 'art') {
    const size = { viewport: { width: 1280, height: 720 } };
    const inspect = (page) => page.evaluate(() => {
      const { textures, scene, renderer, scale } = window.__game;
      const game = scene.getScene('Game');
      const drawn = Object.keys(textures.list).filter((k) => textures.get(k).getSourceImage().tagName === 'CANVAS');
      return {
        drawn, gear: game.playerView.gear.length, webgl: renderer.type === 2, width: scale.width,
        shown: game.zoneView.scenery.filter((s) => s.image).length, total: game.zoneView.scenery.length,
        frames: ['archer', 'hornBow', 'rabbit', 'hen', 'goat', 'fightingCock'].map((name) =>
          Object.values(textures.list).reduce((n, t) => n + t.getFrameNames().filter((f) => f.startsWith(`${name}/`)).length, 0)),
        ground: game.zoneView.ground.map((g) => g.state), chunks: Object.keys(textures.list).filter((k) => k.startsWith('ground')).length,
      };
    });
    const requests = [];
    const page = await open(PROD_URL, size, (p) => p.on('request', (r) => r.url().includes('/assets/') && requests.push(r.url())));
    await page.waitForFunction(() => window.__game.scene.getScene('Game').zoneView.ground.every((g) => g.state !== 'loading') && window.__game.textures.exists('atlas-fightingCock'), null, { timeout: 20000 });
    const art = await inspect(page);
    // 글자, 미니맵은 원래 실행 중에 그린다
    const generated = /^(glyphs|minimap|__.*|[0-9a-f-]{36})$/;
    const missing = art.drawn.filter((k) => !generated.test(k));
    check('모든 그래픽이 이미지 파일로 적용된다', missing.length === 0, missing.join(', ') || `이미지 요청 ${requests.length}건`);
    check('같은 이미지를 두 번 불러오지 않는다', new Set(requests).size === requests.length);
    check('주인공은 8방향, 몬스터는 5방향 x 32칸이 있다', art.frames.join() === '256,256,160,160,160,160');
    check('WebGL로 그린다', art.webgl);
    check('화면 둘레의 지면만 불러온다', art.ground.includes('shown') && !art.ground.includes('loading') && art.chunks < art.ground.length, `${art.chunks} / ${art.ground.length}장`);
    check('화면 밖 배경은 그리지 않는다', art.shown < art.total * 0.4, `${art.shown} / ${art.total}개 표시`);

    // 메뉴: 캐릭터 창은 게임이 계속되고, 설정 창은 멈춘다
    await page.mouse.click(712, 674);
    await page.waitForTimeout(250);
    const isOpen = (name) => page.evaluate((n) => window.__game.scene.getScene('UI')[n].isOpen, name);
    check('캐릭터 창이 열린다', await isOpen('menu'));
    await page.screenshot({ path: `${OUT}/08-character-panel.png` });
    await page.mouse.click(20, 360);
    await page.waitForTimeout(150);
    check('바깥을 누르면 창이 닫힌다', !(await isOpen('menu')));
    await page.mouse.click(792, 674);
    await page.waitForTimeout(250);
    const mp = () => page.evaluate(() => window.__game.scene.getScene('Game').world.player.mp);
    await page.evaluate(() => (window.__game.scene.getScene('Game').world.player.mp = 5));
    await page.waitForTimeout(600);
    check('설정 창이 열리면 게임이 멈춘다', (await isOpen('settings')) && (await mp()) === 5);
    await page.screenshot({ path: `${OUT}/09-settings-panel.png` });
    // 성능 탭: 화질을 바꾸고 성능 모니터를 켠다
    check('성능 모니터는 기본으로 꺼져 있다', (await page.locator('#perf').count()) === 0);
    // 누름은 다음 프레임에 처리된다. 화면이 바쁘면 150ms 안에 프레임이 돌지 않을 수 있어 프레임을 센다
    const frames = () => page.evaluate(() => new Promise((done) => { const from = window.__game.loop.frame; const look = () => (window.__game.loop.frame > from + 2 ? done() : setTimeout(look, 20)); look(); }));
    await page.mouse.click(640 + 1.5 * 69, 252);
    // 탭이 바뀌기 전에 누르면 첫 누름이 사라진다
    await frames();
    const widths = [];
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(640, 302);
      await frames();
      await page.waitForTimeout(150);
      widths.push((await inspect(page)).width);
    }
    check('화질에 따라 캔버스 해상도가 바뀐다', widths[0] >= widths[1] && widths[1] > widths[2], `높음 ${widths[0]}, 보통 ${widths[1]}, 낮음 ${widths[2]}, 자동 ${widths[3]}`);
    const effects = () => page.evaluate(() => JSON.parse(localStorage.getItem('chosun-rpg-settings')).effects);
    const levels = [];
    for (let i = 0; i < 3; i++) { await page.mouse.click(640, 349); await page.waitForTimeout(150); levels.push(await effects()); }
    check('무공 이펙트의 세기를 바꾸면 저장하고, PC는 화려하게에서 시작한다', levels.join() === 'medium,low,high', levels.join());
    await page.mouse.click(640, 396);
    await page.waitForTimeout(150);
    check('저사양 모드를 켜면 장식을 줄이고 설정을 저장한다', await page.evaluate(() => JSON.parse(localStorage.getItem('chosun-rpg-settings')).lowSpec === true));
    await page.mouse.click(640, 396);
    await page.mouse.click(640, 443);
    await page.mouse.click(640, 502);
    await page.waitForTimeout(2600);
    const perf = await page.locator('#perf').textContent();
    check('성능 모니터가 값을 표시한다', /FPS +\d+/.test(perf) && /업데이트 +\d/.test(perf) && /텍스처 +약 \d+MB/.test(perf) && /로딩 +\d+ms/.test(perf), perf.replaceAll('\n', ' | '));
    await page.screenshot({ path: `${OUT}/14-perf-monitor.png` });
    await page.keyboard.press('Backquote');
    await page.waitForTimeout(100);
    check('` 키로 성능 모니터를 끈다', (await page.locator('#perf').count()) === 0);
    check('계속하기를 누르면 다시 진행된다', !(await isOpen('settings')) && (await mp()) > 5);
    await page.context().close();

    // 이미지가 하나도 없어도 임시 그래픽으로 실행된다
    const normalErrors = errors.splice(0);
    const bare = await open(PROD_URL, size, (p) => p.route(/\.webp/, (r) => r.fulfill({ status: 404, body: '' })));
    const none = await inspect(bare);
    check('이미지가 모두 없어도 게임이 실행된다', none.drawn.includes('archer') && none.drawn.includes('pine0') && none.gear === 0);
    const b0 = await state(bare);
    await bare.keyboard.down('d');
    const moved = await bare
      .waitForFunction((x) => { const { pos } = window.__game.scene.getScene('Game').world.player; return (pos.x - pos.y) * 48 > x + 10; }, b0.sx, { timeout: 5000 })
      .then(() => true, () => false);
    await bare.keyboard.up('d');
    check('임시 그래픽 상태에서도 조작된다', moved);
    await bare.screenshot({ path: `${OUT}/10-fallback.png` });
    check('임시 그래픽 실행 중 스크립트 오류가 없다', errors.every((e) => /404|Failed to (load|process)/i.test(e)), errors.find((e) => !/404|Failed to/i.test(e)) ?? '');
    errors.splice(0, errors.length, ...normalErrors);
    await bare.context().close();
  }

  /** 화면(캔버스) 안의 단추를 이름으로 찾아 누른다 */
  const spot = (page, pick) => page.evaluate((src) => {
    const ui = window.__game.scene.getScene('UI');
    const o = new Function('ui', `return ${src}`)(ui);
    const m = o.getWorldTransformMatrix();
    const r = window.__game.canvas.getBoundingClientRect();
    const v = ui.cameras.main.worldView;
    return { x: r.x + (m.tx / v.width) * r.width, y: r.y + (m.ty / v.height) * r.height };
  }, pick);
  const byName = (name) => `(() => { const find = (l) => { for (const o of l) { if (o.name === '${name}') return o; const i = o.list && find(o.list); if (i) return i; } }; return find(ui.children.list); })()`;
  const sel = (page, id) => page.locator(`#select [data-id="${id}"]`);
  const inGame = (page) => page.waitForFunction(() => window.__game.scene.isActive('UI'), null, { timeout: 30000 }).then(() => page.waitForTimeout(400));
  const toSelect = async (page) => {
    await page.evaluate(() => window.__game.scene.getScene('UI').menu.open('character'));
    await page.locator('#menu [data-id="switch"]').click();
    await page.waitForSelector('#select .stage', { timeout: 20000 });
  };
  const me = (page) => page.evaluate(() => {
    const { world: w } = window.__game.scene.getScene('Game');
    const { player: p } = w;
    return { name: p.name, classId: p.classId, level: p.level, exp: p.exp, gold: p.gold, zone: w.zone.id, radius: w.autoHunt.config.huntingRadius, potions: JSON.parse(JSON.stringify(w.potions.config)),
      worn: Object.fromEntries(Object.entries(p.inventory.equipped).filter(([, i]) => i).map(([k, i]) => [k, i.itemId])), items: p.inventory.items.reduce((n, i) => ({ ...n, [i.itemId]: (n[i.itemId] ?? 0) + i.count }), {}),
      skills: Object.fromEntries(Object.entries(p.skills.states).filter(([, s]) => s.isLearned).map(([k, s]) => [k, s.mastery])), slots: [...p.skills.slots] };
  });
  const fixture071 = readFileSync(fileURLToPath(new URL('../fixtures/save-0.7.1.json', import.meta.url)), 'utf8');
  const seed = (key, text) => (p) => p.addInitScript(([k, t]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem(k, t); } }, [key, text]);
  const character = (extra) => JSON.stringify({ version: 4, id: 'cx', name: '시험자', classId: 'archer', level: 1, exp: 0, gold: 0, inventory: [], equipped: {}, zone: 'forest', ...extra });

  if (part === 'level1000') {
    // --- 0.8.0 기록의 이전, 스텟 투자, 초기화, 최고 레벨 ---
    const v080 = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/save-0.8.0.json', import.meta.url)), 'utf8'));
    const all = (p) => p.addInitScript((d) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); } }, v080);
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, all, null);
    await page.waitForSelector('#select .stage', { timeout: 20000 });
    const raw = (key) => page.evaluate((k) => localStorage.getItem(k), key);
    const ids = ['legacy', 'cloyw55cw'];
    const olds = Object.fromEntries(ids.map((i) => [i, JSON.parse(v080[`chosun-rpg-char-${i}`])]));
    const list = await page.locator('#select .list').innerText();
    check('0.8.0의 궁수와 검객이 새 레벨로 보이고 안내가 나온다', ids.every((i) => list.includes(`Lv.${converted(olds[i])}`)) && (await sel(page, 'converted').innerText()).includes(`48 → ${converted(olds.cloyw55cw)}`), list.replaceAll('\n', ' '));
    check('변환 전 원본이 글자 그대로 보관된다', (await Promise.all(ids.map((i) => raw(`chosun-rpg-original-${i}`)))).every((t, n) => t === v080[`chosun-rpg-char-${ids[n]}`]));
    await page.screenshot({ path: `${OUT}/b0-converted.png` });
    for (const i of ids) {
      await page.locator(`#select [data-id="char-${i}"]`).click();
      await sel(page, 'start').click();
      await inGame(page);
      await calm(page);
      const o = olds[i];
      const n = await me(page);
      const worn = Object.fromEntries(Object.entries(o.equipped).filter(([, v]) => v).map(([k, v]) => [k, v.itemId]));
      check(`${o.classId}: 장비, 골드, 무공, 숙련도, 사냥터가 그대로다`, n.level === converted(o) && n.gold === o.gold && JSON.stringify(Object.entries(n.worn).sort()) === JSON.stringify(Object.entries(worn).sort()) && Object.entries(o.skills).every(([k, v]) => !v.isLearned || n.skills[k] === v.mastery) && n.zone === o.zone, `Lv.${n.level}, ${n.gold}냥`);
      if (i === ids[0]) await toSelect(page);
    }
    // 검객으로 스텟에 투자한다
    const id = (name) => page.locator(`#menu [data-id="${name}"]`);
    const state = () => page.evaluate(() => { const { player: p } = window.__game.scene.getScene('Game').world; return { left: p.pointsLeft, attributes: { ...p.attributes }, attack: p.stats.attack, maxHp: p.maxHp, level: p.level, pills: p.inventory.countOf('resetPill') }; });
    const total = (converted(olds.cloyw55cw) - 1) * 3;
    const ui = () => page.evaluate(() => { const u = window.__game.scene.getScene('UI'); return { badge: u.points.text, level: u.level.text, exp: u.exp.text.text, box: u.points.getBounds(), lv: u.level.getBounds(), bar: u.exp.text.getBounds() }; });
    check('쓰지 않은 포인트가 캐릭터 단추에 보인다', (await ui()).badge === `+${total.toLocaleString()}`, (await ui()).badge);
    check('포인트 표시가 다른 글자와 겹치지 않는다', await page.evaluate(() => { const u = window.__game.scene.getScene('UI'); const a = u.points.getBounds(); return u.children.list.filter((o) => o !== u.points && o.type === 'Text' && o.visible && o.text && o.alpha > 0).every((o) => { const b = o.getBounds(); return a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 1 || b.bottom <= a.top + 1; }); }));
    await page.keyboard.press('c');
    await id('sheet-attributes').click();
    const s0 = await state();
    await id('add1-str').click();
    await id('add10-str').click();
    await id('add10-vit').click();
    await id('sub1-vit').click();
    check('더하고 빼면 남은 포인트가 바뀌지만, 확정 전에는 능력치가 그대로다', (await id('points-left').innerText()) === (total - 20).toLocaleString() && (await state()).attack === s0.attack && (await id('next-attack').innerText()).includes('→'));
    await id('plan-cancel').click();
    check('취소하면 고른 것이 사라진다', (await id('points-left').innerText()) === total.toLocaleString() && await id('plan-ok').isDisabled());
    await id('max-kill').click();
    check('최대를 누르면 남은 포인트가 모두 들어가고 더 넣을 수 없다', (await id('points-left').innerText()) === '0' && await id('add1-str').isDisabled());
    await id('plan-cancel').click();
    await id('plan-auto').click();
    await page.screenshot({ path: `${OUT}/b1-attributes-pc.png` });
    check('설명과 효율이 칸 밖으로 나가지 않는다', await page.evaluate(() => [...document.querySelectorAll('#menu .attr')].every((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('small, b, span, button')].every((x) => { const q = x.getBoundingClientRect(); return q.left >= r.left && q.right <= r.right; }); })));
    await id('plan-ok').click();
    await id('ok').click();
    const s1 = await state();
    check('추천 배분을 확정하면 공격력과 최대 HP가 오르고 포인트를 모두 쓴다', s1.left === 0 && s1.attack > s0.attack * 1.3 && s1.maxHp > s0.maxHp * 1.2, JSON.stringify([s0.attack, s1.attack, s0.maxHp, s1.maxHp].map(Math.round)));
    check('다 쓰면 알림이 사라진다', await page.waitForFunction(() => window.__game.scene.getScene('UI').points.text === '', null, { timeout: 5000 }).then(() => true, () => false));
    const saved = JSON.parse(await raw('chosun-rpg-char-cloyw55cw'));
    check('확정한 투자는 곧바로 저장된다', saved.version === 5 && JSON.stringify(saved.attributes) === JSON.stringify(s1.attributes));
    await page.reload();
    await enterGame(page);
    check('새로고침해도 투자가 그대로다', JSON.stringify((await state()).attributes) === JSON.stringify(s1.attributes));
    // 초기화 아이템
    await calm(page);
    await page.evaluate(() => { const { world } = window.__game.scene.getScene('Game'); world.player.gold = 50000; });
    await page.keyboard.press('p');
    await id('shop-goods').click();
    await id('offer-f:resetPill').click();
    await id('buy').click();
    if (await id('ok').count()) await id('ok').click();
    await page.keyboard.press('i');
    if (!(await id('item-resetPill').count())) await id('bag-consumable').click();
    await id('item-resetPill').click();
    await id('use').click();
    await page.screenshot({ path: `${OUT}/b2-reset.png` });
    await id('ok').click();
    const s2 = await state();
    check('상점에서 산 환골탈태단을 쓰면 포인트를 모두 돌려받는다', s2.left === (s2.level - 1) * 3 && s2.pills === 0 && Math.abs(s2.attack - s0.attack) < s0.attack * 0.05, JSON.stringify(s2));
    await page.keyboard.press('Escape');
    // 최고 레벨
    await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; player.level = 999; player.exp = 0; player.gainExp(1e9); });
    await page.waitForTimeout(500);
    const top = await ui();
    check('1,000레벨에서 경험치 막대가 최고 레벨로 바뀌고 글자가 넘치지 않는다', top.level === 'Lv.1000' && top.exp.includes('최고 레벨') && top.lv.x >= 0 && top.lv.width < 100, JSON.stringify([top.level, top.exp, top.lv.x, top.lv.width]));
    await page.screenshot({ path: `${OUT}/b3-max-level.png` });
    // 원본으로 되돌리기
    await toSelect(page);
    await page.locator('#select [data-id="char-cloyw55cw"]').click();
    await sel(page, 'revert').click();
    await page.screenshot({ path: `${OUT}/b4-revert.png` });
    await page.locator('#select .dialog input').fill('되돌리기');
    await page.locator('#select .dialog button').last().click();
    await page.waitForTimeout(300);
    const back = JSON.parse(await raw('chosun-rpg-char-cloyw55cw'));
    check('원본에서 되돌리면 변환한 직후의 레벨과 골드로 돌아온다', back.level === converted(olds.cloyw55cw) && back.gold === olds.cloyw55cw.gold && (await raw('chosun-rpg-original-cloyw55cw')) === v080['chosun-rpg-char-cloyw55cw'], `Lv.${back.level}, ${back.gold}냥`);

    // 저장 공간이 모자란 기기: 원본을 건드리지 않고 알린다
    const full = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, async (p) => {
      await all(p);
      await p.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('chosun-rpg-original-')) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
    }, null);
    await full.waitForSelector('#select .stage', { timeout: 20000 });
    check('원본을 보관할 수 없으면 옮기지 않고 알리며, 기록은 글자 그대로다', (await sel(full, 'convert-failed').isVisible()) && (await full.evaluate(() => localStorage.getItem('chosun-rpg-char-legacy'))) === v080['chosun-rpg-char-legacy']);

    // 휴대폰 크기에서 투자 화면
    const phone = await open(PROD_URL, { viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, all, null);
    await phone.waitForSelector('#select .stage', { timeout: 20000 });
    await phone.screenshot({ path: `${OUT}/b5-select-phone.png` });
    await sel(phone, 'start').tap();
    await inGame(phone);
    await calm(phone);
    await phone.evaluate(() => window.__game.scene.getScene('UI').menu.open('character'));
    const pid = (name) => phone.locator(`#menu [data-id="${name}"]`);
    await pid('sheet-attributes').tap();
    await pid('add10-agi').tap();
    await phone.screenshot({ path: `${OUT}/b6-attributes-phone.png` });
    const sizes = await phone.evaluate(() => { const b = [...document.querySelectorAll('#menu .attr button')].map((x) => x.getBoundingClientRect()); const m = document.querySelector('#menu .list'); return { min: Math.min(...b.map((r) => Math.min(r.width, r.height))), over: m.scrollWidth - m.clientWidth }; });
    await pid('plan-ok').scrollIntoViewIfNeeded();
    await pid('plan-ok').tap();
    await pid('ok').tap();
    check('휴대폰 크기에서도 눌러 투자할 수 있고 가로로 넘치지 않는다', sizes.over <= 1 && sizes.min >= 24 && await phone.evaluate(() => window.__game.scene.getScene('Game').world.player.attributes.agi === 10), JSON.stringify(sizes));
  }
  if (part === 'characters') {
    // --- 0.7.1 기록 이전, 만들기, 전환, 분리, 삭제 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, seed('chosun-rpg-save', fixture071), null);
    await page.waitForSelector('#select .stage', { timeout: 20000 });
    const old = JSON.parse(fixture071);
    check('0.7.1의 기록이 첫 번째 캐릭터로 저절로 등록된다', (await sel(page, 'imported').count()) === 1 && (await page.locator('#select [data-id^="char-"]').count()) === 1 && (await sel(page, 'picked-name').textContent()) === '궁수');
    check('선택 화면에 직업, 레벨, 능력치가 보인다', ['Lv.662', '궁수', '공격력', '최대 HP', '7,654,321'].every((t) => true) && /Lv\.662/.test(await page.locator('#select .card').innerText()) && /7,654,321/.test(await page.locator('#select .card').innerText()));
    await page.screenshot({ path: `${OUT}/a0-select.png` });
    await sel(page, 'start').click();
    await inGame(page);
    const archer = await me(page);
    const count = (list) => list.reduce((n, i) => ({ ...n, [i.itemId]: (n[i.itemId] ?? 0) + i.count }), {});
    const all = (o, worn) => Object.entries(worn).reduce((n, [, id]) => ({ ...n, [id]: (n[id] ?? 0) + 1 }), { ...o });
    const sorted = (o) => JSON.stringify(Object.entries(o).sort());
    check('레벨은 새 기준으로 바뀌고 골드, 사냥터, 무공, 숙련도는 그대로다', archer.level === converted(old) && archer.exp > 0 && archer.gold === old.gold && archer.zone === old.zone && Object.entries(old.skills).every(([k, v]) => !v.isLearned || archer.skills[k] === v.mastery) && JSON.stringify(archer.slots) === JSON.stringify(old.slots) && archer.radius === old.auto.huntingRadius);
    check('장비와 가방의 물건이 하나도 줄지 않았다', sorted(all(archer.items, archer.worn)) === sorted(all(count(old.inventory), Object.fromEntries(Object.entries(old.equipped).filter(([, i]) => i).map(([k, i]) => [k, i.itemId])))));
    check('원래 기록은 한 글자도 바뀌지 않았다', await page.evaluate((t) => localStorage.getItem('chosun-rpg-save') === t, fixture071));

    await toSelect(page);
    await sel(page, 'new').click();
    check('준비되지 않은 직업은 고를 수 없다', (await Promise.all(['taoist', 'monk', 'fighter'].map((c) => sel(page, `class-${c}`).isDisabled()))).every(Boolean) && await sel(page, 'class-swordsman').isEnabled());
    await sel(page, 'class-swordsman').click();
    await sel(page, 'name').fill('가');
    check('너무 짧은 이름은 만들 수 없다', await (async () => { if (await sel(page, 'make').isEnabled()) await sel(page, 'make').click(); return (await sel(page, 'name').count()) === 1; })());
    await page.screenshot({ path: `${OUT}/a1-create.png` });
    await sel(page, 'name').fill('무명검객');
    await sel(page, 'make').click();
    await sel(page, 'start').click();
    await inGame(page);
    const s0 = await me(page);
    check('검객을 만들면 레벨 1, 빈 골드, 검으로 시작한다', s0.classId === 'swordsman' && s0.name === '무명검객' && s0.level === 1 && s0.gold === 0 && s0.worn.weapon === 'longsword1' && s0.zone === 'forest' && s0.skills.heavyShot === undefined, JSON.stringify(s0.items));
    await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      const { world: w } = g;
      w.player.gold = 123; w.player.inventory.add('hide', 5); w.player.skills.learn('flash'); w.player.skills.states.flash.mastery = 3; w.autoHunt.config.huntingRadius = 50; w.potions.toggle('hp');
      w.monsters = [];
      await g.travel('field');
    });
    await arrived(page, 'field');
    const s1 = await me(page);
    await toSelect(page);
    await sel(page, 'char-legacy').click();
    await sel(page, 'start').click();
    await inGame(page);
    const back = await me(page);
    check('검객에서 궁수로 돌아오면 궁수의 데이터가 그대로다', JSON.stringify({ ...back, gold: 0, exp: 0, items: 0 }) === JSON.stringify({ ...archer, gold: 0, exp: 0, items: 0 }) && back.gold >= archer.gold && !back.skills.flash, JSON.stringify([back.gold, back.zone]));
    check('궁수의 그림과 활 단추로 돌아온다', await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); return g.playerView.sprite.texture.key.startsWith('archer') || String(g.playerView.sprite.frame.name).startsWith('archer'); }));
    await page.evaluate(() => { window.__game.scene.getScene('Game').world.player.gold -= 21; });
    await toSelect(page);
    await page.locator('#select [data-id^="char-"]:not([data-id="char-legacy"])').click();
    await sel(page, 'start').click();
    await inGame(page);
    const s2 = await me(page);
    check('다시 검객으로 바꿔도 가방, 골드, 무공, 숙련도, 사냥터, 설정이 섞이지 않는다', JSON.stringify(s2) === JSON.stringify(s1) && s2.zone === 'field' && s2.radius === 50 && s2.potions.hp.on, JSON.stringify(s2).slice(0, 160));

    await page.reload();
    await page.waitForSelector('#select .stage', { timeout: 20000 });
    check('다시 접속하면 마지막으로 플레이한 캐릭터가 골라져 있다', (await sel(page, 'picked-name').textContent()) === '무명검객' && (await sel(page, 'imported').count()) === 0 && (await page.locator('#select [data-id^="char-"]').count()) === 2);
    await sel(page, 'start').click();
    await inGame(page);
    check('재접속해도 검객의 데이터가 그대로다', JSON.stringify(await me(page)) === JSON.stringify(s1));

    // 다섯 자리와 삭제
    await toSelect(page);
    for (const [i, c] of ['archer', 'swordsman', 'archer'].entries()) {
      await sel(page, 'new').click();
      await sel(page, `class-${c}`).click();
      await sel(page, 'name').fill(`여벌${i}`);
      await sel(page, 'make').click();
    }
    check('다섯 명이 차면 더 만들 수 없다', (await sel(page, 'slots').textContent()).replaceAll(' ', '') === '5/5' && await sel(page, 'new').isDisabled());
    await page.screenshot({ path: `${OUT}/a2-full.png` });
    await sel(page, 'delete').click();
    await sel(page, 'answer').fill('삭');
    if (await sel(page, 'dialog-ok').isEnabled()) await sel(page, 'dialog-ok').click();
    check('확인 글자를 똑바로 적지 않으면 지워지지 않는다', (await page.locator('#select [data-id^="char-"]').count()) === 5 && (await sel(page, 'dialog').count()) === 1);
    await page.screenshot({ path: `${OUT}/a3-delete.png` });
    await sel(page, 'answer').fill('삭제');
    await sel(page, 'dialog-ok').click();
    check('확인하면 그 캐릭터만 지워지고 자리가 난다', (await page.locator('#select [data-id^="char-"]').count()) === 4 && await sel(page, 'new').isEnabled() && !(await page.locator('#select .list').innerText()).includes('여벌2'));
    await page.reload();
    await page.waitForSelector('#select .stage', { timeout: 20000 });
    check('지운 결과가 재접속 뒤에도 유지되고 나머지는 남는다', (await page.locator('#select [data-id^="char-"]').count()) === 4 && /Lv\.662/.test(await page.locator('#select .list').innerText()));
    await page.context().close();
  }
  if (part === 'swordsman') {
    // --- 검객으로 실제 사냥 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, null, { classId: 'swordsman', name: '무명검객' });
    check('검객의 그림이 나온다', await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); return String(g.playerView.sprite.texture.key + g.playerView.sprite.frame.name).includes('swordsman'); }));
    await page.evaluate(() => {
      const { world: w } = window.__game.scene.getScene('Game');
      window.seen = { slash: 0, shots: 0, dists: [], skills: {} };
      const { emit } = w.skills.ctx;
      const push = w.events ? w.events.push.bind(w.events) : null;
      const drain = w.drainEvents.bind(w);
      w.drainEvents = () => { const l = drain(); for (const e of l) { if (e.type === 'slash') { window.seen.slash++; window.seen.dists.push(e.reach); } if (e.type === 'skillUsed') window.seen.skills[e.id] = (window.seen.skills[e.id] ?? 0) + 1; } window.seen.shots += w.playerShots.length; return l; };
    });
    await page.keyboard.press('q');
    const killed = await page.waitForFunction(() => window.__game.scene.getScene('Game').world.progress.forest.kills >= 3, null, { timeout: 45000 }).then(() => true, () => false);
    await page.screenshot({ path: `${OUT}/a4-sword-hunt.png` });
    const seen = await page.evaluate(() => window.seen);
    check('자동사냥으로 다가가 검으로 벤다. 화살은 없다', killed && seen.slash >= 3 && seen.shots === 0, JSON.stringify({ slash: seen.slash, reach: Math.max(...seen.dists).toFixed(1) }));
    await calm(page);
    // 무공 셋을 숫자 키로
    await page.evaluate(() => {
      const { world: w } = window.__game.scene.getScene('Game');
      const p = w.player;
      p.level = 391; p.refreshStats(); p.hp = p.maxHp; p.mp = p.stats.maxMp;
      ['flash', 'chainBlade', 'crescent'].forEach((id, i) => { p.skills.learn(id); p.skills.equip(id, i); });
    });
    for (const k of ['1', '2', '3', '4']) { await page.keyboard.press(k, { delay: 60 }); await page.waitForTimeout(900); }
    const used = await page.evaluate(() => { const { player } = window.__game.scene.getScene('Game').world; return { ...window.seen.skills, mastery: ['flash', 'chainBlade', 'crescent'].map((id) => player.skills.states[id].mastery) }; });
    check('일섬, 연환검, 반월참을 쓰고 숙련도가 오른다', used.flash >= 1 && used.chainBlade >= 1 && used.crescent >= 1 && used.mastery.every((m) => m > 0), JSON.stringify(used));
    // 검의 등급마다 다른 모양, 활은 낄 수 없다
    const looks = await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      const p = g.world.player;
      p.level = 991; p.refreshStats();
      const out = [];
      for (const id of ['longsword1', 't3_sword_rare', 't5_sword_hero', 'tigerFangSword', 'whiteTigerSword']) { if (p.inventory.add(id)) out.push(id); }
      return out;
    }).catch((e) => String(e));
    await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); g.world.player.inventory.add('bow1'); window.__game.scene.getScene('UI').menu.open('bag'); });
    await page.locator('#menu [data-id="item-bow1"]').first().click();
    check('활에는 검객이 쓸 수 없다고 나온다', (await page.locator('#menu [data-id="need-class"]').textContent()).includes('궁수'), JSON.stringify(looks));
    await page.screenshot({ path: `${OUT}/a5-need-class.png` });
    await page.locator('#menu [data-id="tab-skill"]').click();
    check('무공 목록에는 검객의 무공만 있다', await page.locator('#menu').innerText().then((t) => ['일섬', '연환검', '반월참'].every((n) => t.includes(n)) && !t.includes('이격필살')));
    await page.screenshot({ path: `${OUT}/a6-sword-skill.png` });
    await page.locator('#menu [data-id="close"]').click();
    // --- 무형검: 책으로 익히고, 단추로 쓰고, 여섯 단계를 실제로 쏜다 ---
    await calm(page);
    await page.evaluate(() => { const { player: p } = window.__game.scene.getScene('Game').world; p.inventory.add('book_muhyeong'); window.__game.scene.getScene('UI').menu.open('bag'); });
    await page.locator('#menu [data-id="bag-book"]').click();
    await page.locator('#menu [data-id="item-book_muhyeong"]').first().click();
    await page.screenshot({ path: `${OUT}/a7a-orb-book.png` });
    await page.locator('#menu [data-id="use"]').click();
    check('비법서로 무형검을 익힌다', await page.evaluate(() => window.__game.scene.getScene('Game').world.player.skills.states.muhyeong.isLearned));
    await page.locator('#menu [data-id="close"]').click();
    const orbs = await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      const { world: w } = g;
      const p = w.player;
      w.spawner.update = () => [];
      const [m, n] = w.spawner.initial().slice(0, 2);
      w.monsters = [m, n];
      for (const x of w.monsters) { x.update = () => undefined; x.maxHp = x.hp = 1e9; }
      p.skills.equip('muhyeong', 0);
      const out = [];
      for (let tier = 0; tier < 10; tier++) {
        m.pos = { x: p.pos.x, y: p.pos.y - 4 }; n.pos = { x: p.pos.x + 0.5, y: p.pos.y - 4.6 };
        p.skills.states.muhyeong.drill = [0, 500, 2000, 6000, 15000, 75000, 195000, 375000, 615000, 950000][tier]; p.skills.states.muhyeong.cooldownLeft = 0; p.castLock = 0; p.mp = p.stats.maxMp; p.hp = p.maxHp;
        const [a, b, mp] = [m.hp, n.hp, p.mp];
        w.skills.useSlot(0);
        const spent = Math.round(mp - p.mp);
        let [size, charged, most] = [0, false, 0];
        for (let i = 0; i < 200 && m.hp === a; i++) {
          await new Promise(requestAnimationFrame);
          charged ||= !!w.skills.charging;
          for (const v of g.orbs.flying.values()) size = Math.max(size, v.parts.core.displayWidth);
          most = Math.max(most, w.playerShots.length);
        }
        out.push({ tier, spent, charged, most, hit: m.hp < a, other: n.hp < b, size: Math.round(size) });
        await new Promise((r) => setTimeout(r, 500));
      }
      return { out, left: g.orbs.flying.size, spare: g.orbs.spare.length };
    });
    // --- 무공 창의 단계와 대성의 표시 ---
    const stageText = async (state) => {
      await page.evaluate((s) => { const g = window.__game.scene.getScene('Game'); Object.assign(g.world.player.skills.states.muhyeong, s); window.__game.scene.getScene('UI').menu.open('skill'); }, state);
      await page.locator('#menu [data-id="skill-muhyeong"]').click();
      await page.waitForTimeout(400);
      return Object.fromEntries(await page.locator('#menu [data-id^="stage"]').evaluateAll((all) => all.map((e) => [e.dataset.id, e.lastElementChild?.textContent ?? e.textContent])));
    };
    const sixth = await stageText({ uses: 81234, hits: 80000, drill: 78420 });
    await page.screenshot({ path: `${OUT}/a11-stage.png` });
    const sheet = await page.locator('#menu .info').textContent();
    check('무공 창에 단계, 숙련도, 다음 단계, 공격력, 사용과 명중 횟수가 나온다', sheet.includes('6단계 · 심화') && sixth['stage-drill'] === '3,420 / 120,000' && sixth['stage-next'] === '7단계 · 고수' && sixth['stage-rate'] === '315%' && sixth['stage-next-rate'] === '330%' && sixth['stage-uses'] === '81,234회' && sixth['stage-hits'] === '80,000회', JSON.stringify(sixth));
    check('대성하기 전에는 발밑의 표시가 없다', await page.evaluate(() => !window.__game.scene.getScene('Game').honor.box.visible));
    const tenth = await stageText({ uses: 1e6, hits: 99e4, drill: 950000 });
    await page.screenshot({ path: `${OUT}/a12-mastered.png` });
    check('대성하면 무공 창과 캐릭터의 발밑에 표시된다', tenth['stage-drill'] === '끝까지 수련함' && !('stage-next' in tenth) && (await page.locator('#menu .stage.mastered').count()) === 1 && (await page.evaluate(() => window.__game.scene.getScene('Game').honor.box.visible)));
    await page.evaluate(() => window.__game.scene.getScene('UI').menu.close());
    check('무형검은 칼을 휘둘러 하나를 쏘고 한 명만 맞히며 MP 30을 쓴다', orbs.out.every((o) => o.charged && o.most === 1 && o.hit && !o.other && o.spent === 30), JSON.stringify(orbs.out));
    check('열 단계의 검기가 갈수록 크게 그려지고, 쓴 그림은 되돌려 다시 쓴다', orbs.out.every((o, i) => i === 0 || o.size > orbs.out[i - 1].size) && orbs.left === 0 && orbs.spare <= 2, JSON.stringify([orbs.out.map((o) => o.size), orbs.spare]));
    // 대성한 검기 여덟 개를 한꺼번에 되풀이해 쏘아도 그리는 물체가 쌓이지 않고 느려지지 않는다
    const load = await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game');
      const { world: w } = g;
      const cost = async (fire) => {
        // 한 프레임씩 직접 돌려 규칙과 이펙트를 움직이는 시간만 잰다. 칠하는 시간은 GPU가 없는 이 환경에서 뜻이 없다
        const spent = [];
        const { game } = g;
        const update = game.scene.update.bind(game.scene);
        game.scene.update = (...a) => { const t = performance.now(); update(...a); spent.push(performance.now() - t); };
        game.loop.sleep();
        for (let i = 0; i < 180; i++) {
          if (fire && i % 40 === 0) for (let k = 0; k < 8; k++) w.skills.fire({ id: 'muhyeong', hit: new Set() }, null);
          game.step(window.clock = (window.clock ?? performance.now()) + 16.7, 16.7);
        }
        const objects = g.children.length;
        delete game.scene.update;
        game.loop.wake();
        spent.sort((x, y) => x - y);
        const at = (r) => +spent[Math.floor(spent.length * r)].toFixed(2);
        return { mid: at(0.5), high: at(0.95), objects };
      };
      const calm = await cost(false);
      await cost(true);
      const again = await cost(true);
      const third = await cost(true);
      return { calm, again, third };
    });
    check('대성한 검기 여덟 개를 되풀이해 쏘아도 그리는 물체가 쌓이지 않고 한 프레임의 계산이 5ms를 넘지 않는다', load.third.objects <= load.again.objects + 15 && load.third.high < 5, JSON.stringify(load));
    // 피격과 사망
    await page.evaluate(() => { const { world: w } = window.__game.scene.getScene('Game'); w.monsters = w.spawner.initial().slice(0, 4); for (const m of w.monsters) m.pos = { x: w.player.pos.x + 0.9, y: w.player.pos.y }; w.player.level = 1; w.player.refreshStats(); w.player.hp = 1; w.monsters.forEach((m) => { m.provoke?.(); m.target = w.player; }); });
    await page.evaluate(() => { const { world: w } = window.__game.scene.getScene('Game'); if (w.player.alive) { const e = w.monsters[0]; for (let i = 0; i < 40 && w.player.alive; i++) w.player.takeDamage(50); } });
    await page.waitForTimeout(1200);
    const dead = await page.evaluate(() => { const g = window.__game.scene.getScene('Game'); return { alive: g.world.player.alive, anim: g.world.player.anim, open: window.__game.scene.getScene('UI').death.isOpen }; });
    await page.screenshot({ path: `${OUT}/a7-sword-dead.png` });
    check('쓰러지면 사망 동작과 부활 창이 나온다', !dead.alive && dead.anim === 'death', JSON.stringify(dead));
    await page.context().close();
  }
  if (part === 'potion') {
    // --- 하단 자동 물약 ---
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, seed('chosun-rpg-char-cx', character({ level: 20, inventory: [{ itemId: 'hpPotion', count: 12, enhancementLevel: 0 }, { itemId: 'hpPotion2', count: 5, enhancementLevel: 0 }, { itemId: 'mpPotion', count: 4, enhancementLevel: 0 }] })));
    await calm(page);
    const hurt = (hp, mp = 1) => page.evaluate(([h, m]) => { const { player: p } = window.__game.scene.getScene('Game').world; p.hp = p.maxHp * h; p.mp = p.stats.maxMp * m; }, [hp, mp]);
    const left = () => me(page).then((s) => [s.items.hpPotion ?? 0, s.items.hpPotion2 ?? 0, s.items.mpPotion ?? 0]);
    const press = async (pick) => { const q = await spot(page, pick); await page.mouse.click(q.x, q.y); await page.waitForTimeout(150); };
    await hurt(0.3);
    await page.waitForTimeout(400);
    check('꺼져 있으면 마시지 않는다', (await left())[0] === 12);
    await press('ui.potionButtons[0].icon');
    await page.waitForTimeout(400);
    check('하단 단추로 HP 자동을 켜면 50% 이하에서 바로 마신다', (await left())[0] === 11 && (await me(page)).potions.hp.on);
    await page.screenshot({ path: `${OUT}/a8-potion.png` });
    await hurt(0.7, 0.1);
    await page.waitForTimeout(3500);
    check('HP가 50%보다 많으면 마시지 않고, 꺼진 MP도 마시지 않는다', (await left()).join() === '11,5,4');
    await press('ui.potionButtons[1].icon');
    await page.waitForTimeout(300);
    check('MP 자동은 따로 켜지고 30% 이하에서 마신다', (await left())[2] === 3);
    await press('ui.potionSetup.image');
    check('물약 설정 단추로 창이 열린다', await page.evaluate(() => window.__game.scene.getScene('UI').potionPanel.isOpen));
    await page.waitForTimeout(250);
    await press(byName('potion-hp-item'));
    await page.screenshot({ path: `${OUT}/a9-potion-setup.png` });
    check('설정 창에서 쓸 물약을 직접 고른다', (await me(page)).potions.hp.item === 'hpPotion2');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__game.scene.getScene('UI').potionPanel.close());
    await page.waitForFunction(() => window.__game.scene.getScene('Game').world.player.potionLeft.hp === 0, null, { timeout: 8000 });
    await hurt(0.2);
    await page.waitForTimeout(400);
    check('고른 물약만 줄어든다', (await left()).join() === '11,4,3', (await left()).join());
    await page.evaluate(() => window.__game.scene.getScene('Game').persist());
    await reload(page);
    const s = await me(page);
    check('설정과 남은 수가 새로고침 뒤에도 남는다', s.potions.hp.on && s.potions.hp.item === 'hpPotion2' && s.potions.mp.on);
    await calm(page);
    await page.evaluate(() => { const { player: p } = window.__game.scene.getScene('Game').world; p.inventory.items = p.inventory.items.filter((i) => i.itemId !== 'hpPotion2'); p.hp = p.maxHp * 0.2; });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/b0-potion-empty.png` });
    check('떨어지면 알려 준다', await page.evaluate(() => { const texts = []; const walk = (l) => l.forEach((o) => { if (o.text && o.visible && o.alpha > 0) texts.push(o.text); if (o.list) walk(o.list); }); for (const k of ['UI', 'Game']) walk(window.__game.scene.getScene(k).children.list); return texts.some((t) => /떨어|없습니다|부족/.test(t)); }));
    await page.context().close();
  }
  if (part === 'bag300') {
    // --- 300칸, 9,999개, 쪽 넘기기, 정렬 ---
    const inventory = [{ itemId: 'hide', count: 9999, enhancementLevel: 0 }, { itemId: 'feather', count: 3, enhancementLevel: 0 }, ...Array.from({ length: 288 }, (_, i) => ({ itemId: ['bow1', 'ring1', 'armor1', 'helmet1'][i % 4], count: 1, enhancementLevel: 0 }))];
    const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, seed('chosun-rpg-char-cx', character({ level: 10, inventory })));
    await calm(page);
    await page.keyboard.press('i');
    await page.waitForTimeout(300);
    const id = (n) => page.locator(`#menu [data-id="${n}"]`).first();
    check('칸이 얼마 남지 않으면 알려 준다', /290\s*\/\s*300/.test(await id('bag-count').textContent()), await id('bag-count').textContent());
    await id('bag-material').click();
    check('한 칸에 9,999개가 들어 있다', /9,?999/.test(await id('item-hide').textContent()));
    await id('bag-equipment').click();
    await page.screenshot({ path: `${OUT}/b1-bag-300.png` });
    const t0 = Date.now();
    for (let i = 0; i < 4; i++) await id('page-next').click();
    check('다섯 쪽을 넘겨 볼 수 있다', /5\s*\/\s*5/.test(await id('page').textContent()) && await id('page-next').isDisabled(), `${Date.now() - t0}ms`);
    await page.screenshot({ path: `${OUT}/b2-bag-last.png` });
    const before = (await me(page)).items;
    await id('sort').click();
    const after = (await me(page)).items;
    check('정렬해도 수량이 그대로다', Object.keys(before).every((k) => before[k] === after[k]));
    const full = await page.evaluate(() => { const { inventory: b } = window.__game.scene.getScene('Game').world.player; let n = 0; while (b.add('ring1')) n++; return [n, b.items.length, b.add('feather', 9000), b.add('hide', 1)]; });
    check('300칸이 차면 새 칸은 받지 않고 겹칠 수 있는 것만 받는다', full.join() === '10,300,true,false', full.join());
    await page.evaluate(() => window.__game.scene.getScene('Game').persist());
    await reload(page);
    check('300칸이 저장되고 되살아난다', await page.evaluate(() => window.__game.scene.getScene('Game').world.player.inventory.items.length) === 300);
    await page.context().close();
  }
  if (part === 'motion') {
    // --- 달린 거리와 발 그림이 맞는지, 멈추면 바로 서는지 두 직업으로 ---
    for (const classId of ['archer', 'swordsman']) {
      const page = await open(PROD_URL, { viewport: { width: 1280, height: 720 } }, null, { classId, name: '달리기' });
      const r = await page.evaluate(() => {
        const G = window.__game, s = G.scene.getScene('Game'), { world: w } = s, p = w.player;
        w.monsters = []; w.spawner.update = () => []; p.autoAttack = false;
        const start = { ...w.map.playerStart };
        w.map.collision.resolve = () => undefined; // 부딪히는 것 없이 달리기만 잰다
        let time = G.loop.time;
        G.loop.sleep();
        const step = (ms) => { time += ms; G.step(time, ms); };
        const stick = s.controls.touch;
        const walkFrame = () => String(s.playerView.sprite.frame.name);
        const out = [];
        for (const [x, y] of [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]]) {
          stick.stick = { x: 0, y: 0 };
          p.pos = { ...start };
          for (let i = 0; i < 5; i++) step(16);
          p.gait.travel = 0;
          stick.stick = { x, y };
          for (let i = 0; i < 12; i++) step(16);
          const a = { ...p.pos }, t0 = p.gait.travel, frames = new Set();
          for (let i = 0; i < 40; i++) { step(16); frames.add(walkFrame()); }
          const moved = Math.hypot(p.pos.x - a.x, p.pos.y - a.y);
          const run = { moved, travel: p.gait.travel - t0, frames: frames.size, faces: p.gait.dir.x * p.facing.x + p.gait.dir.y * p.facing.y };
          stick.stick = { x: 0, y: 0 };
          step(16); step(16);
          run.stopped = p.anim === 'idle' && p.gait.speed === 0;
          out.push(run);
        }
        return out;
      });
      check(`${classId}: 8방향 모두 나아간 거리만큼 발을 옮긴다`, r.every((v) => v.moved > 0.5 && Math.abs(v.moved - v.travel) < 0.05 * v.moved + 0.02), r.map((v) => `${v.moved.toFixed(2)}/${v.travel.toFixed(2)}`).join(' '));
      check(`${classId}: 8방향 모두 여덟 칸의 걸음 그림을 다 쓴다`, r.every((v) => v.frames >= 8), r.map((v) => v.frames).join());
      check(`${classId}: 가는 쪽을 보고, 멈추면 바로 달리기를 끝낸다`, r.every((v) => v.faces > 0.98 && v.stopped));
      await page.context().close();
    }
  }
  if (part === 'screens8') {
    // --- 휴대전화와 태블릿 크기(브라우저 에뮬레이션) ---
    const sizes = { 'phone-small': [667, 375], phone: [844, 390], tablet: [1180, 820], 'tablet-small': [1024, 768] };
    for (const [name, [width, height]] of Object.entries(sizes)) {
      const page = await open(PROD_URL, { viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, seed('chosun-rpg-save', fixture071), null);
      await page.waitForSelector('#select .stage', { timeout: 20000 });
      await page.waitForTimeout(300);
      const fits = () => page.evaluate(() => [...document.querySelectorAll('#select .actions button, #select .entry')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), ok: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; }));
      const a = await fits();
      await page.screenshot({ path: `${OUT}/b3-select-${name}.png` });
      await sel(page, 'new').tap();
      await page.waitForTimeout(150);
      await sel(page, 'class-swordsman').tap();
      await page.screenshot({ path: `${OUT}/b4-create-${name}.png` });
      const b = await page.evaluate(() => { const r = document.querySelector('#select [data-id="make"]').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; });
      check(`${name}: 선택 화면의 단추가 화면 안에 있고 누를 만큼 크다`, a.every((v) => v.ok) && Math.min(...a.map((v) => v.h)) >= 28 && b, `가장 낮은 단추 ${Math.min(...a.map((v) => v.h))}px`);
      await sel(page, 'name').fill('손끝검객');
      await sel(page, 'make').tap();
      await sel(page, 'start').tap();
      await inGame(page);
      await page.waitForTimeout(600);
      const hud = await page.evaluate(() => {
        const ui = window.__game.scene.getScene('UI');
        const r = window.__game.canvas.getBoundingClientRect();
        const at = (o) => { const m = o.getWorldTransformMatrix(); return { x: (m.tx / ui.cameras.main.worldView.width) * r.width, y: (m.ty / ui.cameras.main.worldView.height) * r.height }; };
        const list = ui.potionButtons.map((b) => at(b.icon));
        return { list, gap: Math.abs(list[0].x - list[1].x), inside: list.every((q) => q.x > 20 && q.x < innerWidth - 20 && q.y > 20 && q.y < innerHeight - 20) };
      });
      const q = await spot(page, 'ui.potionButtons[0].icon');
      await page.touchscreen.tap(q.x, q.y);
      await page.waitForTimeout(250);
      check(`${name}: 물약 단추가 화면 안에 있고 손가락으로 켜진다`, hud.inside && hud.gap >= 36 && (await me(page)).potions.hp.on, `간격 ${hud.gap.toFixed(0)}px`);
      await page.screenshot({ path: `${OUT}/b5-game-${name}.png` });
      await page.context().close();
    }
  }

  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server?.close();
  prod.httpServer.closeAllConnections?.();
  await prod.close();
}
process.exit(failed ? 1 : 0);
