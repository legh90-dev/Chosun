/**
 * 무공 이펙트 시험이 함께 쓰는 화면. 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다.
 * 시간은 1/60초씩 직접 넘겨 늘 같은 순간을 찍는다.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
export const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** 부분을 고르지 않았으면 셋씩 나누어 모두 돌리고 끝낸다. 시간을 재는 tablet과 phone은 다른 부분과 겹치지 않게 하나씩 따로 돌린다 */
const TIMED = ['tablet', 'phone'];
export async function runParts(parts) {
  if (parts.includes(process.argv[2])) return process.argv[2];
  const run = (name) => new Promise((done) => spawn(process.execPath, [...process.execArgv, process.argv[1], name], { stdio: 'inherit' }).on('exit', done));
  const codes = [];
  const rest = parts.filter((p) => !TIMED.includes(p));
  while (rest.length) codes.push(...(await Promise.all(rest.splice(0, 3).map(run))));
  for (const name of TIMED.filter((p) => parts.includes(p))) codes.push(await run(name));
  process.exit(codes.some(Boolean) ? 1 : 0);
}

/** box는 두 화면을 견줄 자리(왼쪽, 위, 너비, 높이) */
export async function openArts({ label, part, port, classId, name, box = [366, 200, 420, 320], dist = 'dist-preview' }) {
  const phone = part === 'phone';
  let failed = 0;
  const check = (name, ok, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  [${label} ${part}] ${name}${detail ? `  (${detail})` : ''}`);
  };
  mkdirSync('test-output', { recursive: true });
  const web = await preview({ build: { outDir: dist }, preview: { port, host: '127.0.0.1', strictPort: true } });
  const browser = await chromium.launch();
  const context = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1152, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const at = (id) => page.locator(`[data-id="${id}"]`);
  // 견주는 데 방해가 되는 흔들림, 낙엽, 숫자는 설정에서 끈다. 휴대전화 시험은 가장 무거운 '화려하게'로 잰다
  await context.addInitScript((first) => { if (!localStorage.getItem('chosun-rpg-settings')) localStorage.setItem('chosun-rpg-settings', first); }, JSON.stringify(phone ? { effects: 'high' } : { shake: false, ambient: false, damageNumbers: false }));
  const boot = async () => {
    await page.goto(`http://127.0.0.1:${port}/?debug`);
    await page.waitForSelector('#select .stage', { timeout: 40000 });
    if (await at('make').count()) {
      await at(`class-${classId}`).click();
      await at('name').fill(name);
      await at('make').click();
    }
    await at('start').click();
    await page.waitForFunction(() => window.__game?.scene.isActive('UI') && window.__game.scene.getScene('Game').settled, null, { timeout: 40000 });

    // 시간을 직접 넘긴다. 그린 것은 이름, 닿는 거리, 진하기를 적어 둔다.
    await page.evaluate(() => {
      const g = window.__game;
      const s = g.scene.getScene('Game');
      s.world.player.level = 200;
      s.world.player.refreshStats();
      g.loop.sleep();
      let now = performance.now();
      const gap = Date.now() - now;
      const real = performance.now.bind(performance);
      performance.now = () => now;
      Date.now = () => Math.round(gap + now);
      window.costs = [];
      // 찍지 않는 장면은 계산만 하고 그리지 않는다
      const render = g.scene.render.bind(g.scene);
      window.draw = true;
      g.scene.render = (r) => { if (window.draw) render(r); };
      window.step = (n) => { for (let i = 0; i < n; i++) { now += 1000 / 60; const t = real(); g.step(now, 1000 / 60); window.costs.push(real() - t); } };
      window.drawn = [];
      const { effects } = s;
      const [arc, flash, slash, skill] = ['arc', 'flash', 'slash', 'skill'].map((k) => effects[k].bind(effects));
      effects.arc = (key, x, y, o) => { window.drawn.push({ key, reach: o.reachTo ?? o.reach, alpha: o.alpha ?? 1 }); arc(key, x, y, o); };
      effects.flash = (key, x, y, o) => { window.drawn.push({ key }); flash(key, x, y, o); };
      effects.skill = (id, x, y, radius, ...o) => { window.radius = radius; skill(id, x, y, radius, ...o); };
      effects.slash = (x, y, f, a, o) => { window.drawn.push({ key: 'SLASH', reach: o.reach, arc: o.arc }); slash(x, y, f, a, o); };
      window.shot = () => new Promise((r) => { const keep = window.draw; window.draw = true; g.renderer.snapshot((i) => r(i.src)); window.step(1); window.draw = keep; });
      window.draw = false;
      window.step(330);
    });
  };
  const play = (skill, stage, frames) => page.evaluate(async ([skill, stage, frames, cost]) => {
    const s = window.__game.scene.getScene('Game');
    window.step(100);
    window.drawn.length = window.costs.length = 0;
    // 칼은 번갈아 휘두르므로 늘 같은 쪽부터 벤다
    s.swings = 0;
    window.draw = cost;
    s.previewArt({ skill, stage });
    const { player } = s.trial.art.world;
    const path = [];
    let most = 0;
    const shots = [];
    for (let f = 1; f <= Math.max(90, ...frames); f++) {
      if (frames.includes(f)) shots.push(await window.shot()); else window.step(1);
      most = Math.max(most, s.effects.layers);
      path.push([player.pos, ...s.trial.art.world.playerShots.map((x) => x.pos)].map((v) => `${v.x.toFixed(3)},${v.y.toFixed(3)}`).join(' '));
    }
    window.draw = false;
    window.step(60);
    return { most, left: s.effects.layers, shots, path, drawn: window.drawn.slice(), radius: window.radius, reach: s.trial.art.world.player.skills.artLevel(skill) + 1, costs: window.costs.slice(0, 90) };
  }, [skill, stage, frames, phone]);
  /** 캐릭터 둘레만 견준 두 장의 차이(0~255) */
  const differ = (a, b) => page.evaluate(async ([srcs, [x, y, w, h]]) => {
    const [p, q] = await Promise.all(srcs.map(async (src) => {
      const i = new Image(); i.src = src; await i.decode();
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = c.getContext('2d', { willReadFrequently: true });
      const f = i.width / 1152;
      g.drawImage(i, x * f, y * f, w * f, h * f, 0, 0, w, h);
      return g.getImageData(0, 0, w, h).data;
    }));
    let sum = 0;
    for (let i = 0; i < p.length; i += 4) sum += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
    return sum / (p.length / 4) / 3;
  }, [[a, b], box]);
  const save = (file, src) => writeFileSync(`test-output/${file}.png`, Buffer.from(src.split(',')[1], 'base64'));
  const finish = async () => {
    check('오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    await web.close();
    console.log(failed ? `실패 ${failed}건` : '모두 통과');
    process.exit(failed ? 1 : 0);
  };
  await boot();
  return { phone, check, page, context, boot, play, differ, save, finish };
}
