/**
 * 실제 브라우저에서 게임을 하며 소리가 나는지, 겹쳐도 한도를 넘지 않는지 본다. 귀로 듣는 시험은 아니다.
 * 사용법: npm run test:sound           전체
 *         node tests/e2e/sound.mjs bow 한 묶음만(npm run build:town 뒤에)
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';

const PARTS = ['files', 'limit', 'sword', 'bow', 'boss', 'town', 'settings', 'phone', 'missing'];
const part = process.argv[2];
if (!part) {
  const queue = [...PARTS];
  const codes = {};
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) codes[name] = await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', done));
  };
  await Promise.all([worker(), worker(), worker()]);
  const bad = PARTS.filter((name) => codes[name] !== 0);
  console.log(bad.length ? `실패한 묶음: ${bad.join(', ')}` : '모두 통과');
  process.exit(bad.length ? 1 : 0);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
const port = 4300 + PARTS.indexOf(part);
const dev = part === 'limit';
const server = dev ? await createServer({ server: { port, host: '127.0.0.1', strictPort: true }, logLevel: 'error' }) : await preview({ build: { outDir: process.env.SOUND_DIST ?? 'dist-town' }, preview: { port, host: '127.0.0.1', strictPort: true } });
if (dev) await server.listen();
const URL_ = `http://127.0.0.1:${port}/?debug`;
const browser = await chromium.launch();
const errors = [];

async function open(options, { classId = 'swordsman', prepare } = {}) {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await prepare?.(page);
  await page.goto(URL_);
  if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  await page.waitForSelector('#select .stage', { timeout: 20000 });
  check('화면을 누르기 전에는 소리 장치를 만들지 않는다', (await page.evaluate(() => window.__audio.state.context)) === 'none');
  if (!(await at('start').count()) && !(await at('name').count())) await at('new').click();
  await at(`class-${classId}`).click();
  await at('name').fill('소리시험');
  await at('make').click();
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 30000 });
  return page;
}
const state = (page) => page.evaluate(() => window.__audio.state);
const played = (page) => page.evaluate(() => Object.fromEntries(window.__audio.played));
/** 불러올 것을 다 불러올 때까지 */
const loaded = (page) => page.evaluate(async () => { for (let last = -1; last !== window.__audio.state.loaded;) { last = window.__audio.state.loaded; await window.__audio.queue; await new Promise((d) => setTimeout(d, 400)); } return window.__audio.state.loaded; });
/** 제한기의 앞과 뒤에서 모든 표본을 재는 장치를 붙인다 */
const listen = (page) => page.evaluate(async () => {
  const { ctx, sfx, bgm, limiter } = window.__audio.rig;
  const code = `registerProcessor('peak', class extends AudioWorkletProcessor { constructor() { super(); this.peak = [0, 0]; this.bad = 0; this.voiced = 0; this.port.onmessage = () => { this.port.postMessage({ peak: this.peak, bad: this.bad, voiced: this.voiced }); this.peak = [0, 0]; this.voiced = 0; }; } process(inputs) { inputs.forEach((input, i) => { for (const ch of input) for (const v of ch) { if (!Number.isFinite(v)) this.bad++; const a = Math.abs(v); if (a > this.peak[i]) this.peak[i] = a; if (i === 1 && a > 0.01) this.voiced++; } }); return true; } });`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const node = new AudioWorkletNode(ctx, 'peak', { numberOfInputs: 2, numberOfOutputs: 1 });
  sfx.connect(node, 0, 0); bgm.connect(node, 0, 0); limiter.output.connect(node, 0, 1);
  node.connect(ctx.destination);
  window.__peak = () => new Promise((done) => { node.port.onmessage = (e) => done(e.data); node.port.postMessage(0); });
});
const peak = (page) => page.evaluate(() => window.__peak());
const game = (page, code) => page.evaluate(`((g, ui) => { ${code} })(window.__game.scene.getScene('Game'), window.__game.scene.getScene('UI'))`);
const travel = async (page, to) => {
  await page.evaluate((id) => void window.__game.scene.getScene('Game').travel(id), to);
  await page.waitForFunction((id) => { const g = window.__game.scene.getScene('Game'); return !g.traveling && g.place === id; }, to, { timeout: 30000 });
};
/** 4KB보다 작아 코드 안에 함께 묶이는 소리. 파일을 받지 못해도 난다 */
const SMALL = ['ui-click', 'ui-open', 'ui-item', 'monster-hit'];
const PC = { viewport: { width: 1280, height: 720 } };
const dress = `const p = g.world.player; p.level = 620; p.gold = 1e9; p.attributes.str = 600; p.attributes.agi = 600; p.attributes.vit = 600; p.refreshStats(); p.hp = p.maxHp; p.mp = p.stats.maxMp; p.inventory.add('hpPotion', 99); p.inventory.add('mpPotion', 99);`;

try {
  if (part === 'files') {
    const page = await open(PC);
    await loaded(page);
    const result = await page.evaluate(async () => {
      const a = window.__audio;
      const wanted = { 'swordsman-orb': 2, 'swordsman-orbhit': 2, 'swordsman-crescent': 2, 'swordsman-heavy': 3, 'swordsman-slash': 4, 'swordsman-charge': 1, 'swordsman-swing': 4, 'swordsman-chilswing': 3, 'swordsman-chilhit': 4, 'archer-fullmoon': 1, 'archer-power': 2, 'archer-hit': 3, 'archer-shoot': 4, 'archer-draw': 2, 'common-levelup': 1, 'common-artup': 1, 'common-artevolve': 1, 'common-artlegend': 1, 'common-guard': 1, 'common-hurt': 2, 'common-heal': 1, 'common-travel': 1, 'common-dash': 1, 'common-potion': 1, 'monster-bossdie': 1, 'monster-summon': 1, 'monster-boss': 1, 'monster-die': 3, 'monster-slam': 1, 'monster-roar': 1, 'monster-blink': 1, 'monster-hit': 3, 'weapon-flame': 1, 'weapon-spark': 1, 'item-legend': 1, 'item-epic': 1, 'item-rare': 1, 'item-common': 1, 'forge-great': 1, 'forge-win': 1, 'forge-start': 1, 'forge-fail': 1, 'forge-break': 1, 'ui-buy': 1, 'ui-item': 1, 'ui-open': 1, 'ui-click': 1 };
      a.preload('archer', 'forge', 'item', 'weapon', 'monster', 'common', 'ui', 'swordsman');
      await a.queue;
      const bad = [], silent = [], seen = {};
      let files = 0, seconds = 0, bytes = 0;
      for (const [id, n] of Object.entries(wanted)) for (let k = 1; k <= n; k++) {
        const b = await a.sample(id, k);
        if (!b) { bad.push(`${id}_${k}`); continue; }
        files++; seconds += b.duration; bytes += b.length * b.numberOfChannels * 4;
        if (b.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0) < 0.02) silent.push(`${id}_${k}`);
      }
      // 실제로 트는 길로 47종의 변형을 모두 한 번 넘게 낸다.
      const Source = window.AudioBufferSourceNode;
      const used = new Set();
      const names = new Map();
      for (const [id, n] of Object.entries(wanted)) for (let k = 1; k <= n; k++) names.set(await a.sample(id, k), `${id}_${k}`);
      window.AudioBufferSourceNode = class extends Source { constructor(c, o) { super(c, o); used.add(names.get(o.buffer)); } };
      for (let round = 0; round < 40 && used.size < 75; round++) {
        for (const id of Object.keys(wanted)) { const wait = a.voices.last.get(id); if (wait) wait.at = -99; a.voices.clear(); if (a.play(id)) seen[id] = (seen[id] ?? 0) + 1; }
        await new Promise((d) => setTimeout(d, 30));
      }
      window.AudioBufferSourceNode = Source;
      return { kinds: Object.keys(wanted).length, files, seconds, mb: bytes / 2 ** 20, bad, silent, played: Object.keys(seen).length, variants: [...used].filter(Boolean).length };
    });
    check('47종 75개가 모두 풀리고 빈 소리가 없다', result.kinds === 47 && result.files === 75 && !result.bad.length && !result.silent.length, JSON.stringify(result));
    check('47종의 변형 75개가 모두 게임이 쓰는 길로 재생된다', result.played === 47 && result.variants === 75, `${result.played}종 ${result.variants}개`);
    check('풀어 놓은 소리가 차지하는 메모리가 20MB 아래다', result.mb < 20, `${result.mb.toFixed(1)}MB, ${result.seconds.toFixed(0)}초`);
  }

  if (part === 'limit') {
    const page = await (await browser.newContext(PC)).newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(URL_);
    const got = await page.evaluate(async () => {
      const { createLimiter, volumeOf } = await import('/src/systems/AudioManager.ts');
      const { SOUNDS, SOUND_IDS } = await import('/src/data/sounds.ts');
      const pick = async (id, n) => { const r = await fetch(`/src/assets/audio/sfx/${id}_${n}.mp3`); return new OfflineAudioContext(1, 1, 44100).decodeAudioData(await r.arrayBuffer()); };
      const buffers = await Promise.all(SOUND_IDS.map((id) => pick(id, 1)));
      const run = async (list, gain) => {
        const ctx = new OfflineAudioContext(2, 44100 * 5, 44100);
        const { input, output } = createLimiter(ctx);
        const raw = new Float32Array(ctx.length);
        for (const [buffer, at] of list) {
          const s = new AudioBufferSourceNode(ctx, { buffer }), g = new GainNode(ctx, { gain });
          s.connect(g).connect(input); s.start(at);
          const d = buffer.getChannelData(0), from = Math.round(at * 44100);
          for (let i = 0; i < d.length && from + i < raw.length; i++) raw[from + i] += d[i] * gain;
        }
        output.connect(ctx.destination);
        const out = await ctx.startRendering();
        const top = (d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        const d = out.getChannelData(0);
        // 압축기가 미리 보느라 늦추는 만큼을 맞추어 원래 소리와 견준다.
        let best = 0;
        for (let lag = 0; lag < 800; lag += 1) { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < 60000; i += 13) { const a = raw[i], b = d[i + lag]; ab += a * b; aa += a * a; bb += b * b; } best = Math.max(best, ab / Math.sqrt(aa * bb || 1)); }
        const rms = (x) => Math.sqrt(x.reduce((m, v) => m + v * v, 0) / x.length);
        return { raw: top(raw), out: top(d), same: best, level: rms(d) / rms(raw), bad: d.some((v) => !Number.isFinite(v)) };
      };
      const loud = [...SOUND_IDS].filter((id) => SOUNDS[id].rank >= 2);
      const at = (id) => buffers[SOUND_IDS.indexOf(id)];
      return {
        everything: await run(buffers.map((b) => [b, 0]), 1),
        voices: await run(Array.from({ length: 20 }, (_, i) => [at(loud[i % loud.length]), 0.01 * (i % 3)]), 1),
        fight: await run(['swordsman-orb', 'swordsman-orbhit', 'swordsman-heavy', 'monster-die', 'monster-hit', 'common-hurt', 'weapon-flame'].map((id, i) => [at(id), i * 0.03]), volumeOf(100)),
        // 압축기는 켜진 직후 잠깐 소리를 줄이므로 자리를 잡은 뒤부터 잰다. 게임에서는 처음 누를 때 한 번뿐이다.
        alone: await run([[at('swordsman-slash'), 0.3]], volumeOf(80)),
        legend: await run([[at('item-legend'), 0.3]], volumeOf(80)),
      };
    });
    const f = (r) => `넣은 최대 ${r.raw.toFixed(2)} → 나온 최대 ${r.out.toFixed(3)}, 닮음 ${r.same.toFixed(3)}, 크기 ${r.level.toFixed(2)}배`;
    check('47종을 한순간에 모두 틀어도 1을 넘지 않는다', got.everything.raw > 3 && got.everything.out <= 0.981 && !got.everything.bad, f(got.everything));
    check('가장 많은 20개가 큰 소리로 겹쳐도 1을 넘지 않는다', got.voices.raw > 2 && got.voices.out <= 0.981, f(got.voices));
    check('음량 100의 격한 전투도 1을 넘지 않는다', got.fight.out <= 0.981, f(got.fight));
    check('기본 음량의 소리 하나는 제한기를 지나도 그대로다', got.alone.same > 0.999 && Math.abs(got.alone.level - 1) < 0.02 && got.legend.same > 0.999 && Math.abs(got.legend.level - 1) < 0.02, `${f(got.alone)} / ${f(got.legend)}`);
  }

  if (part === 'sword' || part === 'bow') {
    const bow = part === 'bow';
    const page = await open(PC, { classId: bow ? 'archer' : 'swordsman' });
    await game(page, dress);
    await game(page, bow
      ? `const s = g.world.player.skills; for (const id of ['heavyShot', 'volley', 'fullMoon']) s.learn(id); ['heavyShot', 'volley', 'fullMoon'].forEach((id, i) => s.equip(id, i));`
      : `const s = g.world.player.skills; for (const id of ['muhyeong', 'chainBlade', 'crescent', 'flash']) s.learn(id); ['muhyeong', 'chainBlade', 'crescent'].forEach((id, i) => s.equip(id, i));`);
    await travel(page, 'coast');
    await loaded(page);
    await listen(page);
    await game(page, 'if (!g.world.autoHunt.enabled) g.world.toggleAutoHunt();');
    const most = { raw: 0, out: 0, voices: 0, bad: 0, voiced: 0 };
    const seen = () => page.evaluate(() => { const g = window.__game.scene.getScene('Game'); return { t: g.world.progress.coast.kills, alive: g.world.player.alive }; });
    let kills = 0;
    for (let i = 0; i < 28; i++) {
      await page.waitForTimeout(1000);
      if (i === 14) await game(page, `g.controls.pressSkill();`);
      // 둘레를 치는 무공은 적이 모여야 자동으로 나가므로 운에 맡기지 않고 눌러서도 쓴다
      if (i >= 16 && i < 22) await game(page, `g.controls.pressSlot(2);`);
      const [p, s, k] = [await peak(page), await state(page), await seen()];
      most.raw = Math.max(most.raw, p.peak[0]); most.out = Math.max(most.out, p.peak[1]); most.bad += p.bad; most.voices = Math.max(most.voices, s.voices); most.voiced += p.voiced;
      kills = k.t;
      if (!k.alive) await game(page, 'g.world.revivePlayer(); g.world.toggleAutoHunt();');
    }
    const n = await played(page);
    check('자동사냥을 하며 몬스터를 잡는다', kills > 3, `${kills}마리`);
    const need = bow ? ['archer-shoot', 'archer-hit', 'archer-power', 'archer-fullmoon', 'archer-draw', 'monster-die'] : ['swordsman-slash', 'swordsman-heavy', 'swordsman-crescent', 'swordsman-orb', 'swordsman-orbhit', 'monster-hit', 'monster-die'];
    check(`${bow ? '궁수' : '검객'}의 사냥에서 무기, 무공, 명중, 처치의 소리가 모두 난다`, need.every((id) => n[id] > 0), JSON.stringify(n));
    check('다른 직업의 소리는 섞이지 않는다', Object.keys(n).every((id) => !id.startsWith(bow ? 'swordsman' : 'archer')));
    check('사냥하는 내내 나가는 소리가 한도 안이다', most.voiced > 0 && most.out <= 0.981 && most.bad === 0, JSON.stringify(most));
    if (!bow) {
      const orb = await page.evaluate(() => ({ cast: window.__game.scene.getScene('Game').world.player.skills.states.muhyeong.uses, orb: window.__audio.played.get('swordsman-orb'), charge: window.__audio.played.get('swordsman-charge') ?? 0 }));
      check('무형검은 쏠 때마다 방출음이 한 번씩만 나고, 모으는 소리는 없다', orb.cast > 1 && Math.abs(orb.cast - orb.orb) <= 1 && orb.charge === 0, JSON.stringify(orb));
    }
    // 허공에 휘두른 칼은 바람 소리만 난다.
    if (!bow) {
      const strikes = await page.evaluate(async () => {
        const g = window.__game.scene.getScene('Game'), w = g.world, p = w.player, a = window.__audio;
        const wait = (ms) => new Promise((d) => setTimeout(d, ms));
        const log = [], real = a.play.bind(a);
        a.play = (id, o) => { const ok = real(id, o); if (ok && id.startsWith('swordsman')) log.push([id, performance.now()]); return ok; };
        if (w.autoHunt.enabled) w.toggleAutoHunt();
        p.autoAttack = false;
        const foe = w.monsters.find((m) => m.alive);
        const out = { foe: !!foe };
        // 세 번 휘두른다. foe를 주면 바로 앞에 세워 맞힌다. 소리마다 첫 소리에서 지난 시간을 함께 적는다.
        const round = async (target) => {
          await wait(600);
          // 사냥하며 떠돌다 선 자리는 옆이 나무나 바위에 막혀 칼이 닿지 않을 수 있다. 트인 입구로 옮기고, 빗나감도 없앤다
          p.pos = { ...w.map.playerStart }; p.stats.accuracy = 2; p.skills.slots.fill(null);
          w.monsters = []; log.length = 0;
          for (let i = 0; i < 3; i++) {
            if (target) { target.hp = target.maxHp = 1e12; target.pos = { x: p.pos.x + 1, y: p.pos.y }; w.monsters = [target]; }
            p.hp = p.maxHp; p.attackCooldown = 0; w.melee.combo = 0;
            w.melee.tryBasic(w.monsters, true, false);
            await wait(450);
          }
          w.monsters = [];
          return log.map(([id, t]) => [id.replace('swordsman-', ''), Math.round(t - log[0][1])]);
        };
        const { equipped } = p.inventory, kept = equipped.weapon;
        out.miss = await round(); out.hit = await round(foe);
        equipped.weapon = { ...kept, uid: 990001, itemId: 'chiljido' };
        out.chilMiss = await round(); out.chilHit = await round(foe);
        equipped.weapon = kept; a.play = real;
        return out;
      });
      const kinds = (list) => list.map(([id]) => id).join();
      check('휘두를 때마다 휘두름이 한 번씩 나고, 맞지 않으면 적중음은 없다', kinds(strikes.miss) === 'swing,swing,swing', JSON.stringify(strikes.miss));
      check('맞으면 휘두름 뒤에 적중음이 따로 난다', kinds(strikes.hit) === 'swing,slash,swing,slash,swing,slash' && strikes.hit[1][1] >= 40 && strikes.hit[1][1] < 260, JSON.stringify(strikes.hit));
      check('칠지도는 저만의 휘두름과 적중음을 낸다', kinds(strikes.chilMiss) === 'chilswing,chilswing,chilswing' && kinds(strikes.chilHit) === 'chilswing,chilhit,chilswing,chilhit,chilswing,chilhit', JSON.stringify([strikes.chilMiss, strikes.chilHit]));
      const swing = await page.evaluate(async () => { const g = window.__game.scene.getScene('Game'); if (g.world.autoHunt.enabled) g.world.toggleAutoHunt(); g.world.monsters = []; g.world.player.autoAttack = false; await new Promise((d) => setTimeout(d, 700)); g.world.monsters = []; const [a, b] = ['swordsman-swing', 'swordsman-slash'].map((k) => window.__audio.played.get(k) ?? 0); g.world.player.attackCooldown = 0; g.world.melee.tryBasic([], true, false); await new Promise((d) => setTimeout(d, 700)); return [(window.__audio.played.get('swordsman-swing') ?? 0) - a, (window.__audio.played.get('swordsman-slash') ?? 0) - b]; });
      check('빗나간 칼은 바람 소리만 난다', swing[0] === 1 && swing[1] === 0, JSON.stringify(swing));
    }
  }

  if (part === 'boss') {
    const page = await open(PC);
    await game(page, dress);
    await travel(page, 'coast');
    await loaded(page);
    await listen(page);
    await game(page, `g.world.monsters = []; const z = g.world.zone; g.world.summonBoss(z.midBoss.type); g.world.autoHunt.config.bossRetreat = false; g.world.toggleAutoHunt();`);
    await page.waitForTimeout(1500);
    check('보스가 나타나는 소리가 난다', (await played(page))['monster-boss'] === 1);
    let top = 0;
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(1000);
      await game(page, `g.world.player.hp = Math.max(g.world.player.hp, g.world.player.maxHp * 0.4);`);
      top = Math.max(top, (await peak(page)).peak[1]);
    }
    await game(page, `const b = g.world.bosses.active; if (b) { b.hp = 1; g.world.player.pos = { x: b.pos.x + 1, y: b.pos.y }; if (!g.world.autoHunt.enabled) g.world.toggleAutoHunt(); }`);
    await page.waitForFunction(() => window.__audio.played.get('monster-bossdie') > 0, null, { timeout: 12000 }).catch(() => undefined);
    let n = await played(page);
    check('보스와 싸우고 쓰러뜨리면 처치의 소리가 난다', n['monster-bossdie'] === 1 && n['common-hurt'] > 0, JSON.stringify(n));
    // 주문서로 부르면 소환의 소리가 난다.
    await page.waitForTimeout(1200);
    await game(page, `if (g.world.autoHunt.enabled) g.world.toggleAutoHunt(); g.world.monsters = []; g.world.bosses.active = null; g.world.summonBoss(g.world.zone.lord.type, true);`);
    await page.waitForTimeout(900);
    n = await played(page);
    check('불러낸 보스는 소환의 소리가 난다', n['monster-summon'] === 1, JSON.stringify(n['monster-summon'] ?? 0));
    // 드물게 일어나는 일은 실제 사건을 넣어 화면이 받아 내는 것까지 본다.
    await page.evaluate(async () => {
      const g = window.__game.scene.getScene('Game'), w = g.world, p = { ...w.player.pos };
      for (const e of [{ type: 'areaStrike', pos: p, radius: 2, roar: true }, { type: 'areaStrike', pos: p, radius: 2, roar: false }, { type: 'blink', from: p, to: { x: p.x + 1, y: p.y } }, { type: 'weaponEffect', id: 'flameBurst', pos: p, radius: 2 }, { type: 'weaponEffect', id: 'tigerFang', pos: p, radius: 1 }, { type: 'potion', stat: 'hp', amount: 5, itemId: 'hpPotion', left: 3 }]) { w.events.push(e); await new Promise((r) => setTimeout(r, 350)); }
      for (const [grade] of [['common'], ['rare'], ['hero'], ['legend']]) { const id = { common: 't5_sword_common', rare: 't5_sword_rare', hero: 't5_sword_hero', legend: 't5_sword_legend' }[grade]; w.events.push({ type: 'pickup', kind: 'item', amount: 1, itemId: id, from: null }); await new Promise((r) => setTimeout(r, 700)); }
      w.player.gainExp(0); w.events.push({ type: 'levelUp', level: w.player.level });
      await new Promise((r) => setTimeout(r, 500));
    }).catch((e) => errors.push(String(e)));
    n = await played(page);
    const rare = ['monster-roar', 'monster-slam', 'monster-blink', 'weapon-flame', 'weapon-spark', 'common-potion', 'item-common', 'item-rare', 'item-epic', 'item-legend', 'common-levelup'];
    check('포효, 내려치기, 순간이동, 무기의 효과, 물약, 등급마다의 획득, 레벨업의 소리가 난다', rare.every((id) => n[id] > 0), rare.filter((id) => !n[id]).join());
    // 레벨이 잇따라 오르고 그사이에 보스와 전설 아이템이 겹친다. 레벨업은 한 번에 하나만, 1.9초에 한 번까지만 난다.
    const burst = await page.evaluate(async () => {
      const w = window.__game.scene.getScene('Game').world, count = () => window.__audio.played.get('common-levelup') ?? 0;
      const up = () => w.events.push({ type: 'levelUp', level: w.player.level });
      await new Promise((r) => setTimeout(r, 2500));
      const from = count();
      for (let i = 0; i < 5; i++) up();
      await new Promise((r) => setTimeout(r, 300));
      w.events.push({ type: 'pickup', kind: 'item', amount: 1, itemId: 't5_sword_legend', from: null });
      for (let i = 0; i < 4; i++) { up(); await new Promise((r) => setTimeout(r, 300)); }
      const once = count() - from;
      await new Promise((r) => setTimeout(r, 1200));
      up();
      await new Promise((r) => setTimeout(r, 400));
      return [once, count() - from];
    });
    check('레벨이 한꺼번에 아홉 번 올라도 레벨업 소리는 한 번만 나고, 끝난 뒤에는 다시 난다', burst.join() === '1,2', burst.join());
    top = Math.max(top, (await peak(page)).peak[1]);
    check('보스전에서도 나가는 소리가 한도 안이다', top > 0.05 && top <= 0.981, top.toFixed(3));
  }

  if (part === 'town') {
    const page = await open(PC);
    await loaded(page);
    await page.waitForFunction(() => window.__audio.state.bgm === 'cheongun', null, { timeout: 15000 }).catch(() => undefined);
    check('청운마을에 들어가면 배경음악이 흐른다', (await state(page)).bgm === 'cheongun', JSON.stringify(await state(page)));
    const loop = await page.evaluate(() => { const { source } = window.__audio.track; return { loop: source.loop, from: source.loopStart, to: source.loopEnd, all: source.buffer.duration }; });
    check('30초를 빈틈 없이 되풀이한다', loop.loop && Math.abs(loop.to - loop.from - 30) < 0.001, JSON.stringify(loop));
    const at = (id) => page.locator(`#menu [data-id="${id}"]`);
    await game(page, `const p = g.world.player; p.gold = 1e9; p.inventory.add('starIron', 9999); p.level = 300; p.refreshStats(); ui.menu.open('forge');`);
    await page.waitForTimeout(300);
    const count = async (id) => (await played(page))[id] ?? 0;
    check('창을 열면 여는 소리가 난다', (await count('ui-open')) > 0);
    await page.locator('#menu [data-id^="forge-"].cell').first().click();
    check('단추를 누르면 누르는 소리가 난다', (await count('ui-click')) > 0);
    await at('forge-go').click();
    await page.waitForTimeout(150);
    check('강화를 시작하면 망치 소리가 난다', (await count('forge-start')) === 1);
    await page.waitForSelector('#menu .forged.won', { timeout: 6000 });
    await page.waitForTimeout(100);
    check('성공하면 성공의 소리가 난다', (await count('forge-win')) === 1 && (await count('forge-great')) === 0);
    const set = (level, luck) => page.evaluate(([lv, n]) => { const v = window.__game.scene.getScene('UI').menu.townViews.forge; v.host.town.rand = () => n; const g = window.__game.scene.getScene('Game').world.player; for (const i of Object.values(g.inventory.equipped)) if (i) i.enhancementLevel = lv; }, [level, luck]);
    await set(6, 0);
    await game(page, `ui.menu.open('forge');`);
    await at('forge-go').click();
    await at('ok').click();
    await page.waitForSelector('#menu .forged.won.great', { timeout: 6000 });
    await page.waitForTimeout(100);
    check('+7에 성공하면 대성공의 소리가 난다', (await count('forge-great')) === 1 && (await count('forge-win')) === 1);
    await set(4, 0.9999);
    await game(page, `ui.menu.open('forge');`);
    await at('forge-go').click();
    await at('ok').click();
    await page.waitForSelector('#menu .forged.broken', { timeout: 6000 });
    await page.waitForTimeout(100);
    check('실패해 부서지면 파괴의 소리만 한 번 난다', (await count('forge-break')) === 1 && (await count('forge-fail')) === 0 && (await count('forge-start')) === 3);
    await game(page, `ui.menu.openShop('goods');`);
    await page.locator('#menu .entry').first().click();
    await at('buy').click();
    await at('ok').click();
    await page.waitForTimeout(200);
    check('물건을 사면 동전 소리가 난다', (await count('ui-buy')) === 1);
    await game(page, `ui.menu.open('bag'); ui.menu.done('ok', '시험');`);
    await page.waitForTimeout(150);
    check('아이템을 옮기면 옮기는 소리가 난다', (await count('ui-item')) >= 1);
    await game(page, 'ui.menu.close();');
    await travel(page, 'forest');
    check('사냥터로 떠나면 이동의 소리가 나고 배경음악은 멎는다', (await count('common-travel')) === 1 && (await state(page)).bgm === null);
    await travel(page, 'cheongun');
    await page.waitForTimeout(500);
    check('돌아오면 배경음악이 다시 흐른다', (await state(page)).bgm === 'cheongun');
  }

  if (part === 'settings' || part === 'phone') {
    const phone = part === 'phone';
    const page = await open(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : PC, { prepare: phone ? undefined : (p) => p.addInitScript(() => { if (!localStorage.getItem('chosun-rpg-settings')) localStorage.setItem('chosun-rpg-settings', JSON.stringify({ shake: true, sound: true })); }) });
    await loaded(page);
    check('화면을 누르면 소리가 켜진다', (await state(page)).context === 'running', JSON.stringify(await state(page)));
    const press = async (name) => {
      const p = await page.evaluate((n) => { const ui = window.__game.scene.getScene('UI'), m = ui.settings.box.list.flatMap((o) => (o.list ? [o, ...o.list] : [o])).find((o) => o.name === n).getWorldTransformMatrix(), q = window.__game.canvas.getBoundingClientRect(), k = q.width / ui.cameras.main.worldView.width; return { x: q.x + m.tx * k, y: q.y + m.ty * k }; }, name);
      await (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
      await page.waitForTimeout(250);
    };
    await game(page, 'ui.settings.open();');
    await page.waitForTimeout(200);
    await press('tab-3');
    const gains = () => page.evaluate(() => { const { sfx, bgm } = window.__audio.rig; return { sfx: sfx.gain.value, bgm: bgm.gain.value }; });
    const before = await gains();
    await press('volume-bgm-down'); await press('volume-bgm-down');
    const one = await gains();
    check('배경음악만 줄이면 효과음은 그대로다', one.bgm < before.bgm * 0.8 && Math.abs(one.sfx - before.sfx) < 0.005, JSON.stringify([before, one]));
    await press('volume-sfx-up');
    const two = await gains();
    check('효과음만 키우면 배경음악은 그대로다', two.sfx > one.sfx * 1.05 && Math.abs(two.bgm - one.bgm) < 0.005, JSON.stringify(two));
    await page.screenshot({ path: `${OUT}/sound-${part}.png` });
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('chosun-rpg-settings')));
    check('바꾼 음량을 기기에 적는다', (await saved()).bgm === 40 && (await saved()).sfx === 90, JSON.stringify(await saved()));
    const p = await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); const q = window.__game.canvas.getBoundingClientRect(), k = q.width / ui.cameras.main.worldView.width; const t = ui.settings.box.list.flatMap((o) => o.list ?? []).find((o) => o.text === '전체 음소거').getWorldTransformMatrix(); return { x: q.x + (t.tx + 60) * k, y: q.y + t.ty * k }; });
    await (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
    await page.waitForTimeout(500);
    const none = await gains();
    const was = await page.evaluate(() => { const a = window.__audio; return a.play('item-legend'); });
    check('전체 음소거를 켜면 아무 소리도 나지 않는다', none.sfx < 0.001 && none.bgm < 0.001 && was === false, JSON.stringify(none));
    await (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
    await page.waitForTimeout(500);
    check('음소거를 끄면 전의 음량으로 돌아온다', Math.abs((await gains()).sfx - two.sfx) < 0.01);
    // 다른 앱으로 넘어갔다 돌아온다.
    const hide = (on) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true);
    await page.waitForTimeout(400);
    const away = (await state(page)).context;
    await hide(false);
    await page.waitForTimeout(400);
    check('화면을 가리면 멈추고 돌아오면 다시 난다', away === 'suspended' && (await state(page)).context === 'running', away);
    await page.evaluate(() => window.__audio.context.suspend());
    await page.waitForTimeout(200);
    await (phone ? page.touchscreen.tap(5, 200) : page.mouse.click(5, 400));
    await page.waitForTimeout(300);
    check('소리를 빼앗겼어도 화면을 누르면 되살아난다', (await state(page)).context === 'running');
  }

  if (part === 'missing') {
    const page = await open(PC, { prepare: (p) => p.route('**/*.mp3', (r) => r.abort()) });
    await page.waitForTimeout(1000);
    await game(page, dress);
    await travel(page, 'forest');
    await game(page, 'g.world.toggleAutoHunt();');
    await page.waitForTimeout(8000);
    const kills = await page.evaluate(() => window.__game.scene.getScene('Game').world.progress.forest.kills);
    const n = await played(page);
    check('소리 파일을 하나도 받지 못해도 게임은 그대로 진행된다', kills > 2 && Object.keys(n).every((id) => SMALL.includes(id)), `${kills}마리 ${JSON.stringify(n)}`);
    // 일부러 막은 요청이 남기는 말은 오류로 치지 않는다.
    errors.splice(0, errors.length, ...errors.filter((e) => !/ERR_FAILED|Failed to load resource/.test(e)));
  }
} catch (e) {
  errors.push(e.stack ?? String(e));
}
check('화면에 오류가 없다', errors.length === 0, errors.slice(0, 4).join(' / '));
await browser.close();
await (server.close?.() ?? new Promise((done) => server.httpServer.close(done)));
process.exit(failed ? 1 : 0);
