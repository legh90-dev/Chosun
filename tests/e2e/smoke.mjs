/**
 * 실제 브라우저에서 키보드/터치로 게임을 조작해 보는 검증 스크립트.
 * 사용법: npm run build && npm run test:e2e           전체 실행
 *         node tests/e2e/smoke.mjs hunt               한 묶음만 실행
 * playwright와 Chromium이 필요하다. 스크린샷은 test-output/에 저장된다.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';

const PARTS = ['screens', 'controls', 'hunt', 'death', 'mobile', 'art', 'auto'];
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
async function open(url, options, prepare) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await prepare?.(page);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 20000 });
  await page.waitForTimeout(500);
  return page;
}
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
        await pc.evaluate(() => window.__game.scene.getScene('Game').playerView.sprite.anims.currentAnim.key),
      );
      for (const k of keys) await pc.keyboard.up(k);
      const b = await state(pc);
      const ex = Number(keys.includes('d')) - Number(keys.includes('a'));
      const ey = Number(keys.includes('s')) - Number(keys.includes('w'));
      const sign = (v) => (Math.abs(v) < 1 ? 0 : Math.sign(v));
      check(`키보드 이동: ${name}`, sign(b.sx - a.sx) === ex && sign(b.sy - a.sy) === ey);
    }
    check('방향마다 다른 걷기 애니메이션을 쓴다', sprites.size === 8 && [...sprites].every((s) => s.includes('walk')));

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
    check('계속 걸어도 장애물과 맵 밖으로 들어가지 않는다', !cam.blocked && cam.pos.x > 1.9 && cam.pos.y < 42.1);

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
    // --- 4. 사망과 부활: 도깨비 옆에 세워 두고 실제로 맞아 죽게 한다 ---
    const pc = await open(PROD_URL, { viewport: { width: 1280, height: 720 } });
    await pc.evaluate(() => {
      const { world } = window.__game.scene.getScene('Game');
      const m = world.monsters.find((v) => v.type === 'dokkaebi' && v.alive);
      world.player.autoAttack = false;
      world.player.pos = { x: m.pos.x + 0.9, y: m.pos.y };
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
    const attack = [2, fit.gw - 118, fit.gh - 128];
    const skill = [3, fit.gw - 252, fit.gh - 98];
    s0 = await state(mobile);
    await touch('touchStart', [[1, 200, 500]]);
    await touch('touchMove', [[1, 290, 500]]);
    await mobile.waitForTimeout(300);
    await touch('touchStart', [[1, 290, 500], attack]);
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
    await touch('touchStart', [[1, 290, 500], skill]);
    await mobile.waitForTimeout(120);
    s1 = await state(mobile);
    check('이동 중 스킬 버튼이 동작한다', s1.skillCooldown > 3);
    await touch('touchEnd', []);
    await mobile.waitForTimeout(100);
    s0 = await state(mobile);
    await mobile.waitForTimeout(300);
    s1 = await state(mobile);
    check('손을 모두 떼면 멈춘다', s0.sx === s1.sx && s0.sy === s1.sy);
    await mobile.touchscreen.tap((fit.gw - 72) * fit.k, (fit.gh - 262) * fit.k);
    await mobile.waitForTimeout(100);
    check('자동 버튼으로 자동사냥을 켠다', (await state(mobile)).auto === true);
    await mobile.setViewportSize({ width: 390, height: 844 });
    check('세로 화면에서는 회전 안내를 보여 준다', await mobile.locator('#rotate').isVisible());
    await mobile.context().close();
  }
  if (part === 'screens') {
    // --- 1. 개발 서버 ---
    const devPage = await open('http://127.0.0.1:4190/', { viewport: { width: 1280, height: 720 } });
    check('개발 서버에서 게임이 실행된다', (await state(devPage)).monsters === 23);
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
      player.pos = { x: 22.5, y: 41.5 };
      map.collision.resolve(player.pos, player.radius);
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
  if (part === 'art') {
    const size = { viewport: { width: 1280, height: 720 } };
    const inspect = (page) => page.evaluate(() => {
      const { textures, scene, renderer, scale } = window.__game;
      const game = scene.getScene('Game');
      const drawn = Object.keys(textures.list).filter((k) => textures.get(k).getSourceImage().tagName === 'CANVAS');
      return {
        drawn, gear: game.playerView.gear.length, webgl: renderer.type === 2, width: scale.width,
        shown: game.forest.scenery.filter((s) => s.image.displayList).length, total: game.forest.scenery.length,
        frames: ['archer', 'hornBow', 'dhole', 'wraith', 'dokkaebi'].map((name) =>
          Object.values(textures.list).reduce((n, t) => n + t.getFrameNames().filter((f) => f.startsWith(`${name}/`)).length, 0)),
        ground: game.forest.ground.length,
      };
    });
    const requests = [];
    const page = await open(PROD_URL, size, (p) => p.on('request', (r) => r.url().includes('/assets/') && requests.push(r.url())));
    await page.waitForTimeout(1500);
    const art = await inspect(page);
    // 글자, 미니맵은 원래 실행 중에 그린다
    const generated = /^(glyphs|minimap|__.*|[0-9a-f-]{36})$/;
    const missing = art.drawn.filter((k) => !generated.test(k));
    check('모든 그래픽이 이미지 파일로 적용된다', missing.length === 0, missing.join(', ') || `이미지 요청 ${requests.length}건`);
    check('같은 이미지를 두 번 불러오지 않는다', new Set(requests).size === requests.length);
    check('캐릭터마다 8방향 x 32칸이 있다', art.frames.every((n) => n === 256));
    check('WebGL로 그린다', art.webgl);
    check('나중에 불러오는 지면까지 모두 깔린다', art.ground === 14, `${art.ground}장`);
    check('화면 밖 배경은 그리지 않는다', art.shown < art.total * 0.4, `${art.shown} / ${art.total}개 표시`);

    // 메뉴: 캐릭터 창은 게임이 계속되고, 설정 창은 멈춘다
    await page.mouse.click(712, 674);
    await page.waitForTimeout(250);
    const isOpen = (name) => page.evaluate((n) => window.__game.scene.getScene('UI')[n].isOpen, name);
    check('캐릭터 창이 열린다', await isOpen('character'));
    await page.screenshot({ path: `${OUT}/08-character-panel.png` });
    await page.mouse.click(20, 360);
    await page.waitForTimeout(150);
    check('바깥을 누르면 창이 닫힌다', !(await isOpen('character')));
    await page.mouse.click(792, 674);
    await page.waitForTimeout(250);
    const mp = () => page.evaluate(() => window.__game.scene.getScene('Game').world.player.mp);
    await page.evaluate(() => (window.__game.scene.getScene('Game').world.player.mp = 5));
    await page.waitForTimeout(600);
    check('설정 창이 열리면 게임이 멈춘다', (await isOpen('settings')) && (await mp()) === 5);
    await page.screenshot({ path: `${OUT}/09-settings-panel.png` });
    // 성능 탭: 화질을 바꾸고 성능 모니터를 켠다
    check('성능 모니터는 기본으로 꺼져 있다', (await page.locator('#perf').count()) === 0);
    await page.mouse.click(776, 252);
    const widths = [];
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(640, 310);
      await page.waitForTimeout(150);
      widths.push((await inspect(page)).width);
    }
    check('화질에 따라 캔버스 해상도가 바뀐다', widths[0] >= widths[1] && widths[1] > widths[2], `높음 ${widths[0]}, 보통 ${widths[1]}, 낮음 ${widths[2]}, 자동 ${widths[3]}`);
    await page.mouse.click(640, 366);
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

  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server?.close();
  prod.httpServer.closeAllConnections?.();
  await prod.close();
}
process.exit(failed ? 1 : 0);
