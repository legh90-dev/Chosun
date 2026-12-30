/**
 * 검객의 베는 무공 셋을 1~10단계까지 실제 화면에 그려, 단계마다 모습이 다른지와 표시되는 범위가 실제로 닿는 거리와 같은지 본다.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다. 화면은 1/60초씩 직접 넘겨 늘 같은 순간을 찍는다.
 * 사용법: npm run test:sword-arts            네 부분을 함께
 *         node tests/e2e/sword-arts.mjs flash   하나만(flash, chainBlade, crescent, phone)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
/** 무공마다 찍을 순간(ms). 앞의 것으로 단계를 견준다 */
const ARTS = { flash: [170, 280], chainBlade: [300, 1000], crescent: [210, 330] };
const PARTS = [...Object.keys(ARTS), 'phone'];
const part = process.argv[2];
if (!PARTS.includes(part)) {
  const run = (name) => new Promise((done) => spawn(process.execPath, [...process.execArgv, process.argv[1], name], { stdio: 'inherit' }).on('exit', done));
  // 시간을 재는 phone은 다른 부분과 겹치지 않게 따로 돌린다
  const codes = await Promise.all(PARTS.filter((p) => p !== 'phone').map(run));
  process.exit([...codes, await run('phone')].some(Boolean) ? 1 : 0);
}
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [sword-arts ${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
mkdirSync('test-output', { recursive: true });
const PORT = 4470 + PARTS.indexOf(part);
const web = await preview({ build: { outDir: 'dist-preview' }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const phone = part === 'phone';
const context = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1152, height: 720 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const at = (id) => page.locator(`[data-id="${id}"]`);
// 견주는 데 방해가 되는 흔들림, 낙엽, 숫자는 설정에서 끈다. 휴대전화 시험은 처음 설정 그대로 잰다
if (!phone) await context.addInitScript(() => localStorage.setItem('chosun-rpg-settings', JSON.stringify({ shake: false, ambient: false, damageNumbers: false })));
const boot = async () => {
  await page.goto(`http://127.0.0.1:${PORT}/?debug`);
  await page.waitForSelector('#select .stage', { timeout: 40000 });
  if (await at('make').count()) {
    await at('class-swordsman').click();
    await at('name').fill('시험검객');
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
    const [arc, flash, slash] = ['arc', 'flash', 'slash'].map((k) => effects[k].bind(effects));
    effects.arc = (key, x, y, o) => { window.drawn.push({ key, reach: o.reachTo ?? o.reach, alpha: o.alpha ?? 1 }); arc(key, x, y, o); };
    effects.flash = (key, x, y, o) => { window.drawn.push({ key }); flash(key, x, y, o); };
    effects.slash = (x, y, f, a, o) => { window.drawn.push({ key: 'SLASH', reach: o.reach, arc: o.arc }); slash(x, y, f, a, o); };
    window.shot = () => new Promise((r) => { const keep = window.draw; window.draw = true; g.renderer.snapshot((i) => r(i.src)); window.step(1); window.draw = keep; });
    window.draw = false;
    window.step(330);
  });
};
await boot();
const play = (skill, stage, frames) => page.evaluate(async ([skill, stage, frames, cost]) => {
  const s = window.__game.scene.getScene('Game');
  window.step(100);
  window.drawn.length = window.costs.length = 0;
  // 칼은 번갈아 휘두르므로 늘 같은 쪽부터 벤다
  s.swings = 0;
  window.draw = cost;
  s.previewArt({ skill, stage });
  let most = 0;
  const shots = [];
  for (let f = 1; f <= Math.max(90, ...frames); f++) {
    if (frames.includes(f)) shots.push(await window.shot()); else window.step(1);
    most = Math.max(most, s.effects.layers);
  }
  window.draw = false;
  window.step(60);
  return { most, left: s.effects.layers, shots, drawn: window.drawn.slice(), reach: s.trial.art.world.player.skills.artLevel(skill) + 1, costs: window.costs.slice(0, 90) };
}, [skill, stage, frames, phone]);
/** 캐릭터 둘레만 견준 두 장의 차이(0~255) */
const differ = (a, b) => page.evaluate(async (srcs) => {
  const [p, q] = await Promise.all(srcs.map(async (src) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 420, height: 320 });
    const g = c.getContext('2d', { willReadFrequently: true });
    const f = i.width / 1152;
    g.drawImage(i, 366 * f, 200 * f, 420 * f, 320 * f, 0, 0, 420, 320);
    return g.getImageData(0, 0, 420, 320).data;
  }));
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
  return sum / (p.length / 4) / 3;
}, [a, b]);
const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

if (!phone) {
  const runs = [];
  for (const stage of STAGES) {
    const r = await play(part, stage, ARTS[part].map((ms) => Math.round(ms * 0.06)));
    r.shots.forEach((src, i) => writeFileSync(`test-output/sword-${part}-${stage}-${ARTS[part][i]}.png`, Buffer.from(src.split(',')[1], 'base64')));
    runs.push(r);
  }
  check('열 단계를 모두 고른 단계로 그린다', runs.every((r, i) => r.reach === i + 1));
  const kinds = runs.map((r) => r.drawn.length);
  check('그리는 겹이 단계마다 는다', kinds.every((n, i) => !i || n > kinds[i - 1]), kinds.join(' → '));
  const gaps = [];
  for (let i = 1; i < 10; i++) gaps.push(await differ(runs[i - 1].shots[0], runs[i].shots[0]));
  // 물결, 나뭇잎처럼 늘 움직이는 것의 차이를 바탕으로 삼는다
  const again = await play(part, 1, [Math.round(ARTS[part][0] * 0.06)]);
  const noise = await differ(runs[0].shots[0], again.shots[0]);
  check('이웃한 단계끼리 화면이 다르다', gaps.every((g) => g > noise), `가만히 둘 때 ${noise.toFixed(1)} / ${gaps.map((g) => g.toFixed(1)).join(' ')}`);
  const far = await differ(runs[0].shots[0], runs[9].shots[0]);
  check('1단계와 10단계는 크게 다르다', far > noise * 3, far.toFixed(1));

  // 표시 범위: 실제로 닿는 거리의 검기는 단계와 상관없이 늘 같은 크기로 그리고, 그보다 넓은 것은 옅다
  const slashes = runs.map((r) => r.drawn.filter((d) => d.key === 'SLASH'));
  const { reach } = slashes[0][0];
  check('닿는 거리와 각도, 검격 수가 열 단계에서 같다', slashes.every((l) => JSON.stringify(l) === JSON.stringify(slashes[0])), `${slashes[0].length}번, ${reach.toFixed(2)}칸`);
  check('닿는 거리의 검기가 모든 검격에 그려진다', runs.every((r) => r.drawn.filter((d) => d.key === 'slashArc' && d.alpha === 1 && Math.abs(d.reach - reach * 1.04) < 1e-6).length >= slashes[0].length));
  // 고리 그림은 반지름이 92가 아니라 60이다
  const wide = runs.flatMap((r) => r.drawn).filter((d) => d.key !== 'SLASH').map((d) => (d.key === 'orbWave' ? { ...d, reach: (d.reach * 60) / 92 } : d)).filter((d) => d.reach > reach * 1.05);
  check('닿는 곳보다 넓은 검기는 옅은 잔상뿐이다', wide.every((d) => d.alpha <= 0.3 && d.reach <= reach * 1.2001), `${wide.length}개`);
  check('끝나면 이펙트가 남김없이 사라진다', runs.every((r) => r.left === 0), `남은 것 ${runs.map((r) => r.left).join(' ')}, 가장 많을 때 ${runs.map((r) => r.most).join(' ')}`);

  // 진짜 게임에서도 그 단계의 모습이 나온다
  const live = await page.evaluate(async (skill) => {
    const s = window.__game.scene.getScene('Game');
    const picked = {};
    for (const stage of [1, 10]) { s.previewArt({ skill, stage }); picked[stage] = s.trial.art.world.player.skills.states[skill].art; }
    s.previewArt(null);
    let there = false;
    s.travel('forest').then(() => (there = true));
    while (!there || !s.settled) { window.step(1); await new Promise((r) => setTimeout(r, 5)); }
    window.step(60);
    const { player } = s.world;
    player.skills.learn(skill);
    player.skills.equip(skill, 0);
    const out = {};
    for (const stage of [1, 10]) {
      Object.assign(player.skills.states[skill], { art: picked[stage], cooldownLeft: 0 });
      player.castLock = 0; player.mp = player.stats.maxMp;
      const m = s.world.monsters.find((x) => x.alive);
      player.moveTo({ x: m.pos.x - 0.8, y: m.pos.y }, { x: 1, y: 0 });
      window.step(1);
      window.drawn.length = 0;
      out[`used${stage}`] = s.world.skills.useSlot(0);
      window.step(80);
      out[stage] = window.drawn.length;
      out[`runes${stage}`] = window.drawn.filter((d) => d.key === 'orbRunes').length;
    }
    return out;
  }, part);
  check('사냥터의 실제 캐릭터도 자기 단계의 모습으로 벤다', live.used1 === 'ok' && live.used10 === 'ok' && live.runes1 === 0 && live.runes10 === 1 && live[10] > live[1] + 10, JSON.stringify(live));
} else {
  // --- 휴대전화 크기. 처리 장치를 4배 느리게 하고 한 장면을 만드는 시간을 잰다 ---
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const pick = (list, q) => [...list].sort((a, b) => a - b)[Math.floor(list.length * q)];
  const table = [];
  const measure = async (low) => {
    // 게임을 켜고 처음 그릴 때는 그림과 코드를 준비하느라 느리다. 따로 재어 적고, 그다음부터를 견준다
    const [first, second] = [await play('flash', 1, []), await play('flash', 1, [])].map((r) => r.costs);
    const slowest = (l) => [...l].sort((a, b) => b - a).slice(0, 5).map((v) => v.toFixed(0)).join(' ');
    console.log(`      ${low ? '저사양' : '보통  '} 일섬 1단계의 가장 느린 다섯 장면  처음 ${slowest(first)}ms, 두 번째 ${slowest(second)}ms`);
    for (const skill of Object.keys(ARTS)) for (const stage of [1, 5, 10]) {
      const costs = [];
      let r;
      for (let i = 0; i < 2; i++) costs.push(...(r = await play(skill, stage, [])).costs);
      table.push({ low, skill, stage, mid: pick(costs, 0.5), slow: pick(costs, 0.95), most: r.most, layers: r.drawn.length });
    }
  };
  await measure(false);
  // 저사양 모드를 켠 기기로 다시 들어온다
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.evaluate(() => localStorage.setItem('chosun-rpg-settings', JSON.stringify({ lowSpec: true })));
  await boot();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await measure(true);
  for (const t of table) console.log(`      ${t.low ? '저사양' : '보통  '} ${t.skill.padEnd(10)} ${String(t.stage).padStart(2)}단계  한 장면 ${t.mid.toFixed(1)}ms, 느린 5% ${t.slow.toFixed(1)}ms  겹 ${t.layers}, 한때 ${t.most}`);
  const of = (l, skill, stage) => table.find((t) => t.low === l && t.skill === skill && t.stage === stage);
  check('10단계도 한 장면을 만드는 시간이 1/30초를 넘지 않는다(4배 느린 처리 장치)', table.every((t) => t.slow < 33), `가장 느린 5% ${Math.max(...table.map((t) => t.slow)).toFixed(1)}ms`);
  check('저사양 모드에서는 10단계의 겹이 절반 아래로 준다', Object.keys(ARTS).every((k) => of(true, k, 10).layers <= of(false, k, 10).layers * 0.55), Object.keys(ARTS).map((k) => `${of(false, k, 10).layers}→${of(true, k, 10).layers}`).join(' '));
  check('저사양 모드에서도 5단계와 10단계는 1단계보다 화려하다', Object.keys(ARTS).every((k) => of(true, k, 10).layers > of(true, k, 1).layers && of(true, k, 5).layers > of(true, k, 1).layers));
  await play('crescent', 10, [13]).then((r) => writeFileSync('test-output/sword-phone-lowspec.png', Buffer.from(r.shots[0].split(',')[1], 'base64')));
}
check('오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
await web.close();
console.log(failed ? `실패 ${failed}건` : '모두 통과');
process.exit(failed ? 1 : 0);
