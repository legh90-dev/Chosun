/**
 * 해상도가 바뀌는 순간에도 보이는 자리와 눌리는 자리가 같은지 본다. 마우스(PC)와 터치(태블릿, 휴대전화)를 모두 쓴다.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다. 화면은 한 장면씩 직접 넘겨, 바뀐 바로 그 장면에서 누른다.
 * 사용법: npm run test:rescale                 세 기기를 함께
 *         node tests/e2e/rescale.mjs pc        하나만(pc, tablet, phone)
 *         RESCALE_DIST=<빌드 폴더>             다른 빌드를 같은 항목으로 본다(고치기 전과 견줄 때)
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const SIZES = { pc: [1920, 1080], tablet: [1280, 800], phone: [844, 390] };
const part = process.argv[2];
if (!SIZES[part]) {
  const codes = await Promise.all(Object.keys(SIZES).map((n) => new Promise((done) => spawn(process.execPath, [process.argv[1], n], { stdio: 'inherit' }).on('exit', done))));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [rescale ${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 4530 + Object.keys(SIZES).indexOf(part);
const web = await preview({ build: { outDir: process.env.RESCALE_DIST || 'dist-preview' }, preview: { port, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const touch = part !== 'pc';
const [width, height] = SIZES[part];
const context = await browser.newContext({ viewport: { width, height }, ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const cdp = await context.newCDPSession(page);
/** 누르고, 옮기고, 떼기. 마우스와 손가락이 같은 순서를 지난다 */
const down = ([x, y]) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : page.mouse.move(x, y).then(() => page.mouse.down()));
const move = ([x, y]) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y));
const up = () => (touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
const press = async (at) => { await down(at); await up(); };

const boot = async () => {
  await page.goto(`http://127.0.0.1:${port}/?debug`);
  await page.waitForSelector('#select .stage', { timeout: 40000 });
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  if (await at('name').count()) {
    await at('class-swordsman').click();
    await at('name').fill('시험손님');
    await at('make').click();
  }
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI') && window.__game.scene.getScene('Game').settled, null, { timeout: 40000 });
  await page.evaluate(() => {
    const g = window.__game, s = g.scene.getScene('Game'), ui = g.scene.getScene('UI');
    g.loop.sleep();
    let now = performance.now();
    /** ms는 자동 화질이 재는 한 장면의 시간이다. 느린 기기를 흉내 낸다 */
    // 오래 넘기는 장면은 카메라만 그릴 때처럼 맞추고 화소는 칠하지 않는다. 누르기 앞뒤의 짧은 장면은 실제로 그린다
    const render = g.scene.render.bind(g.scene);
    let paint = true;
    g.scene.render = (r) => { if (paint) render(r); else for (const v of [s, ui]) v.cameras.cameras.forEach((c) => c.preRender()); };
    window.step = (n = 1, ms = 1000 / 60) => { for (let i = 0; i < n; i++) { paint = n < 5 && ms < 20; now += 1000 / 60; g.loop.rawDelta = ms; g.loop.frame++; g.step(now, 1000 / 60); } };
    window.res = () => g.canvas.width;
    /** 캔버스 안의 점을 브라우저 화면의 자리로 */
    const css = (x, y) => { const b = g.canvas.getBoundingClientRect(); return [b.left + (x / g.canvas.width) * b.width, b.top + (y / g.canvas.height) * b.height]; };
    /** 마지막으로 그린 화면에서 주민의 몸통이 보이는 자리 */
    window.folkAt = (id) => {
      const f = s.townView.folk.find((v) => v.npc.id === id), c = s.cameras.main, m = c.matrix.matrix;
      return css((f.at.x - c.scrollX) * m[0] + m[4], (f.at.y - 45 - c.scrollY) * m[3] + m[5]);
    };
    window.hudAt = (o) => { const m = ui.cameras.main.matrix.matrix; return css(o.x * m[0] + m[4], o.y * m[3] + m[5]); };
    window.stand = (id) => { const { pos } = s.world.map.town.npcs.find((n) => n.id === id); s.world.player.pos = { x: pos.x, y: pos.y + 0.9 }; window.step(150); };
    /** 말은 누른 다음 장면에서 열린다 */
    window.talking = () => (window.step(1), ui.talk.isOpen ? ui.talk.npc?.id : null);
    window.hush = () => { ui.talk.close(); ui.menu.close(); s.world.stay(); window.step(2); };
    /** 설정의 '화질' 줄을 누른 것과 같다. 장면과 장면 사이에 해상도가 바뀐다 */
    window.quality = () => { const before = window.res(); for (let i = 0; i < 4 && window.res() === before; i++) window.nextQuality(); return window.res() !== before; };
  });
};
await boot();
await page.evaluate(() => {
  // 설정판에서 화질 줄의 글자와 같은 높이에 있는 판을 찾는다
  const ui = window.__game.scene.getScene('UI');
  const walk = (o, out = []) => { for (const c of o.list ?? []) { out.push(c); walk(c, out); } return out; };
  const all = walk({ list: ui.children.list });
  const label = all.find((o) => o.text === '화질');
  const same = all.filter((o) => o.type === 'Rectangle' && o.input && o.width === 404 && o.y === label.y && o.parentContainer === label.parentContainer);
  if (!label || !same.length) throw new Error('화질 줄을 찾지 못했다');
  const value = all.filter((o) => o.type === 'Text' && o.y === label.y && o.parentContainer === label.parentContainer && o !== label)[0];
  window.autoQuality = () => { for (let i = 0; i < 5 && value.text !== '자동'; i++) window.nextQuality(); window.nextQuality(); for (let i = 0; i < 5 && value.text !== '자동'; i++) window.nextQuality(); if (value.text !== '자동') throw new Error(value.text); };
  window.nextQuality = () => same[0].emit('pointerdown', window.__game.input.activePointer, 0, 0, { stopPropagation() {} });
});
const FOLK = await page.evaluate(() => window.__game.scene.getScene('Game').world.map.town.npcs.map((n) => n.id));
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const gap = (list) => Math.max(...list).toFixed(1);

{
  // 시험 자체가 맞는지부터: 해상도가 그대로면 모두 눌려야 한다
  const wrong = [];
  for (const id of FOLK) {
    await page.evaluate((v) => window.stand(v), id);
    await press(await page.evaluate((v) => window.folkAt(v), id));
    const got = await page.evaluate(() => window.talking());
    if (got !== id) wrong.push(`${id}→${got}`);
    await page.evaluate(() => window.hush());
  }
  check('해상도가 그대로일 때 주민이 눌린다(대조)', wrong.length === 0, wrong.join(', '));
}

/** 느린 장면을 넘겨 자동 화질이 해상도를 바꾸는 바로 그 장면까지 간다. 바뀌기 바로 전 장면에서 보이던 자리도 돌려준다 */
const auto = (id, ms) => page.evaluate(([id, ms]) => {
  const from = window.res();
  for (let i = 0; i < 400; i++) { const seen = window.folkAt(id); window.step(1, ms); if (window.res() !== from) return { seen, now: window.folkAt(id), from, to: window.res() }; }
  return null;
}, [id, ms]);
{
  // 1단계 낮추기, 한 번 더 낮추기, 나아지지 않아 되돌리기를 차례로 지나며, 바뀐 뒤 장면마다 이어서 누른다
  const rows = [], wrong = [], jump = [];
  for (const id of FOLK) {
    await page.evaluate((v) => { window.stand(v); window.autoQuality(); window.step(120, 5); }, id);
    for (const ms of [40, 30, 30]) {
      const r = await auto(id, ms);
      if (!r) break;
      rows.push(`${r.from}→${r.to}`);
      jump.push(far(r.seen, r.now));
      for (const wait of [0, 1, 1, 2, 4]) {
        await page.evaluate((n) => window.step(n, 5), wait);
        await press(r.seen);
        const got = await page.evaluate(() => window.talking());
        if (got !== id) wrong.push(`${r.from}→${r.to} ${id}→${got}`);
        await page.evaluate(() => window.hush());
      }
    }
  }
  check('자동 화질이 해상도를 바꾸는 장면에 화면이 튀지 않는다', jump.length >= FOLK.length * 2 && jump.every((d) => d < 2), `${jump.length}번, 가장 크게 ${gap(jump)}px, ${[...new Set(rows)].join(' ')}`);
  check(`바뀐 바로 그 장면부터 이어서 눌러도 보이던 주민과 이야기한다(${FOLK.length}명)`, rows.length > 0 && wrong.length === 0, `${rows.length * 5}번 중 ${wrong.length}번 빗나감${wrong.length ? `: ${wrong.slice(0, 4).join(', ')}` : ''}`);
}
{
  const wrong = [], jump = [];
  for (const id of FOLK) {
    await page.evaluate((v) => window.stand(v), id);
    for (let k = 0; k < 4; k++) {
      const r = await page.evaluate((id) => { const seen = window.folkAt(id); return { ok: window.quality(), seen, now: window.folkAt(id) }; }, id);
      jump.push(far(r.seen, r.now));
      for (const wait of [0, 1, 3]) {
        await page.evaluate((n) => window.step(n), wait);
        await press(r.seen);
        const got = await page.evaluate(() => window.talking());
        if (got !== id || !r.ok) wrong.push(`${id}→${got}`);
        await page.evaluate(() => window.hush());
      }
    }
  }
  check('설정에서 화질을 바꾸고 다음 장면이 그려지기 전에 눌러도 맞는다', wrong.length === 0 && jump.every((d) => d < 2), `${FOLK.length * 12}번 중 ${wrong.length}번 빗나감, 어긋남 ${gap(jump)}px`);
}
{
  // 누른 채 해상도가 바뀌고 나서 뗀다
  const wrong = [];
  for (const id of ['smith', 'board', 'grocer', 'inn']) for (let k = 0; k < 2; k++) {
    await page.evaluate((v) => window.stand(v), id);
    const at = await page.evaluate((v) => window.folkAt(v), id);
    await down(at);
    await page.evaluate(() => { window.quality(); window.step(1); });
    await up();
    const got = await page.evaluate(() => window.talking());
    if (got !== id) wrong.push(`${id}→${got}`);
    await page.evaluate(() => window.hush());
  }
  check('누르고 있는 사이에 해상도가 바뀌어도 누른 것으로 친다', wrong.length === 0, wrong.join(', '));
}
{
  // 조이스틱을 쥔 채 해상도가 바뀐다
  const list = [];
  await page.evaluate(() => { window.stand('board'); });
  const spot = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); return window.hudAt(ui.joystick.base); });
  for (const [dx, dy] of [[40, 0], [0, -40], [30, 30], [-40, 0]]) {
    await down(spot); await move([spot[0] + dx, spot[1] + dy]);
    const r = await page.evaluate(() => {
      const { stick } = window.__game.scene.getScene('Game').controls.touch;
      const read = () => { const k = window.__game.scene.getScene('UI').joystick; return { a: Math.atan2(stick.y, stick.x), on: Math.hypot(stick.x, stick.y), knob: window.hudAt(k.knob), base: window.hudAt(k.base) }; };
      window.step(2); const a = read(); const all = [];
      for (let i = 0; i < 4; i++) { window.quality(); window.step(1); all.push(read()); }
      return { a, all };
    });
    await up(); await page.evaluate(() => window.step(2));
    for (const v of r.all) list.push({ turn: Math.abs(Math.atan2(Math.sin(v.a - r.a.a), Math.cos(v.a - r.a.a))) * 57.3, on: v.on, far: Math.max(far(v.knob, r.a.knob), far(v.base, r.a.base)) });
  }
  check('조이스틱을 쥔 채 해상도가 바뀌어도 걷는 방향과 손잡이의 자리가 그대로다', list.every((v) => v.turn < 1 && v.on > 0.99 && v.far < 1.5), `방향 ${gap(list.map((v) => v.turn))}도, 자리 ${gap(list.map((v) => v.far))}px`);
  check('손을 떼면 멈춘다', await page.evaluate(() => { const { stick } = window.__game.scene.getScene('Game').controls.touch; return stick.x === 0 && stick.y === 0; }));
}
{
  // HUD의 단추: 자리가 그대로이고 바뀐 직후에 눌린다
  const r = await page.evaluate(() => {
    const ui = window.__game.scene.getScene('UI');
    window.buttons = () => {
      // 휴대전화에서는 메뉴 단추가 접혀 있으므로 펼쳐 놓고 센다
      if (ui.more.image.visible && !ui.menuOpen) { ui.menuOpen = true; ui.layout(); }
      return [ui.attackButton, ui.skillButton, ui.autoButton, ui.potionSetup, ui.more, ...ui.menuButtons, ...ui.topButtons].filter((b) => b.image.visible && b.image.name !== 'uiMenuFullscreen');
    };
    const out = [];
    for (let i = 0; i < 4; i++) { const a = window.buttons().map((b) => window.hudAt(b.at)); window.quality(); const b = window.buttons().map((v) => window.hudAt(v.at)); out.push(...a.map((p, k) => Math.hypot(p[0] - b[k][0], p[1] - b[k][1]))); }
    return { out, n: window.buttons().length };
  });
  check('HUD 단추가 보이는 자리는 해상도와 상관없이 같다', r.n > 4 && r.out.every((d) => d < 1), `단추 ${r.n}개, 가장 크게 ${gap(r.out)}px`);
  const wrong = [];
  // 처음 한 바퀴는 해상도를 바꾸지 않고 눌러 시험 자체가 맞는지 본다
  for (const change of [false, true]) for (let k = 0; k < r.n; k++) {
    const at = await page.evaluate(([k, change]) => { window.hush(); const p = window.hudAt(window.buttons()[k].at); const b = window.buttons()[k]; window.hit = null; b.image.once('pointerdown', () => (window.hit = k)); if (change) window.quality(); return p; }, [k, change]);
    await down(at);
    if ((await page.evaluate(() => window.hit)) !== k) wrong.push(`${change ? '' : '대조 '}${k}`);
    await up();
    await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); window.step(2); for (const v of [ui.settings, ui.potionPanel, ui.hudPanel, ui.townMap, ui.worldMap, ui.guide, ui.menu]) if (v?.isOpen) v.close(); const s = window.__game.scene.getScene('Game'); if (s.world.autoHunt.enabled) s.world.toggleAutoHunt(); window.step(30); });
  }
  check('해상도가 바뀐 직후 HUD 단추를 누르면 그 단추가 눌린다', wrong.length === 0, `${r.n}개 중 ${wrong.length}개 빗나감${wrong.length ? `: ${wrong}` : ''}`);
}
{
  // 캔버스 안에서 눌리는 것 전부: 바뀌기 전에 보이던 자리를 바뀐 직후에 눌렀을 때 걸리는 것이 똑같은지
  const r = await page.evaluate(() => {
    const g = window.__game, s = g.scene.getScene('Game'), ui = g.scene.getScene('UI'), out = { n: 0, bad: [], names: [] };
    const hits = (scene, [x, y]) => {
      const p = { x: g.scale.transformX(x + window.scrollX), y: g.scale.transformY(y + window.scrollY) };
      return [...g.input.hitTest(p, scene.input._list, scene.cameras.main)];
    };
    const spots = () => [ui, s].flatMap((scene) => {
      const c = scene.cameras.main, m = c.matrix.matrix, box = g.canvas.getBoundingClientRect();
      return scene.input._list.filter((o) => o.input?.enabled && g.input.inputCandidate(o, c)).map((o) => {
        const v = o.getBounds(), x = (v.centerX - c.scrollX) * m[0] + m[4], y = (v.centerY - c.scrollY) * m[3] + m[5];
        return { scene, o, at: [box.left + (x / g.canvas.width) * box.width, box.top + (y / g.canvas.height) * box.height] };
      });
    });
    window.stand('smith');
    for (const panel of [null, ui.settings, ui.potionPanel]) {
      window.hush();
      panel?.open(); window.step(3);
      for (let k = 0; k < 4; k++) {
        const before = spots().map((v) => ({ ...v, hit: hits(v.scene, v.at) }));
        if (!window.quality()) out.bad.push('해상도가 그대로다');
        for (const v of before) {
          const now = hits(v.scene, v.at);
          out.n++;
          if (!v.hit.includes(v.o)) out.names.push(v.o.name || v.o.type);
          if (now.length !== v.hit.length || now.some((o) => !v.hit.includes(o))) out.bad.push(v.o.name || v.o.type);
        }
      }
      panel?.close(); window.step(3);
    }
    return out;
  });
  check('캔버스에서 눌리는 모든 것이 해상도가 바뀐 직후에도 보이던 자리에서 걸린다(HUD, 미니맵, 설정, 물약 설정, 주민)', r.n > 100 && r.bad.length === 0 && r.names.length === 0, `${r.n}번 중 ${r.bad.length}번 다름${r.bad.length + r.names.length ? `: ${[...new Set([...r.bad, ...r.names.map((v) => `가운데가 안 눌림 ${v}`)])].slice(0, 8)}` : ''}`);
}
{
  // 가방과 상점은 HTML이라 캔버스의 해상도와 떨어져 있다. 그래도 실제로 눌러 확인한다
  const out = [];
  for (const tab of ['bag', 'shop']) {
    await page.evaluate((t) => { window.hush(); window.__game.scene.getScene('UI').menu.open(t); window.step(3); }, tab);
    await page.waitForTimeout(350);
    const sel = '#menu.open button:visible, #game-menu.open button:visible, .menu.open button:visible';
    const box = await page.locator(sel).first().boundingBox();
    await page.evaluate(() => { window.quality(); window.step(1); });
    const box2 = await page.locator(sel).first().boundingBox();
    out.push(far([box.x, box.y], [box2.x, box2.y]));
    const under = await page.evaluate(([x, y]) => { window.got = 0; document.elementFromPoint(x, y).closest('button').addEventListener('click', () => (window.got = 1), { once: true }); return 1; }, [box.x + box.width / 2, box.y + box.height / 2]);
    if (touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    out.push(under && (await page.evaluate(() => window.got)) ? 0 : 99);
    await page.evaluate(() => { window.hush(); window.step(30); });
  }
  check('가방과 상점이 열린 채 해상도가 바뀌어도 단추의 자리와 누름이 그대로다', out.every((d) => d < 1), out.join(' '));
}
{
  // 창 크기를 바꾸거나 기기를 돌린 바로 다음 장면
  const sizes = { pc: [[1366, 768], [1024, 700], [2560, 1080], [1920, 1080]], tablet: [[800, 1280], [1280, 800], [1024, 768], [1280, 800]], phone: [[390, 844], [844, 390], [915, 412], [800, 360]] }[part];
  const wrong = [];
  let n = 0;
  await page.evaluate(async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
  for (const [w, h] of sizes) for (const id of ['smith', 'pedlar', 'station']) {
    await page.evaluate((v) => window.stand(v), id);
    await page.setViewportSize({ width: w + (n % 2), height: h });
    if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
    const at = await page.evaluate(async (id) => { await new Promise((r) => setTimeout(r, 120)); window.__game.scale.dirty = true; window.step(1); return window.folkAt(id); }, id);
    n++;
    const mid = await page.evaluate(() => { const g = window.__game, s = g.scene.getScene('Game'), c = s.cameras.main; return Math.hypot(c.midPoint.x - s.playerView.sprite.x, c.midPoint.y - s.playerView.sprite.y + 46); });
    await press(at);
    const got = await page.evaluate(() => window.talking());
    if (got !== id || mid > 3) wrong.push(`${w}x${h} ${id}→${got} 가운데에서 ${mid.toFixed(0)}px`);
    await page.evaluate(() => window.hush());
  }
  check('창 크기를 바꾸거나 기기를 돌린 바로 다음 장면에도 주인공이 가운데에 있고 주민이 눌린다', wrong.length === 0, `${n}번 중 ${wrong.length}번 빗나감${wrong.length ? `: ${wrong.slice(0, 3).join(', ')}` : ''}`);
}
check('오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
await web.close();
console.log(failed ? `실패 ${failed}건` : '모두 통과');
process.exit(failed ? 1 : 0);
