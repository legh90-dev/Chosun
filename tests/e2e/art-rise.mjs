/**
 * 무공의 단계가 오르는 연출과 이펙트 세기 설정을 실제 화면에서 본다. 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다.
 * 사용법: npm run test:art-rise            세 부분을 함께
 *         node tests/e2e/art-rise.mjs sword   하나만(sword, bow, phone)
 */
import { writeFileSync } from 'node:fs';
import { openArts, runParts } from './arts-page.mjs';

const PARTS = ['sword', 'bow', 'phone'];
const part = await runParts(PARTS);
const bow = part === 'bow';
const { phone, check, page, context, boot, play, differ, save, finish } = await openArts({ label: 'art-rise', part, port: 4490 + PARTS.indexOf(part), classId: bow ? 'archer' : 'swordsman', name: bow ? '시험궁수' : '시험검객', box: [396, 120, 360, 420] });
const ARTS = bow ? ['heavyShot', 'fullMoon', 'volley', 'skyStep', 'waterGuard', 'calmMind'] : ['flash', 'chainBlade', 'crescent', 'muhyeong'];
/** 단계마다 가장 볼만한 장면. 5단계는 0.42초, 9단계와 10단계는 0.74초에 터진다 */
const PEAK = { 2: 16, 4: 16, 5: 34, 8: 16, 9: 54, 10: 54 };

const level = (value) => page.evaluate((v) => {
  const s = JSON.parse(localStorage.getItem('chosun-rpg-settings') ?? '{}');
  localStorage.setItem('chosun-rpg-settings', JSON.stringify({ ...s, effects: v }));
}, value);
/** 단계가 오르는 연출을 틀고, 고른 장면과 가장 많이 겹친 빛, 다 끝난 뒤 남은 것을 적는다 */
const rise = (skill, stage, frames = [], cost = false) => page.evaluate(async ([skill, stage, frames, cost]) => {
  const s = window.__game.scene.getScene('Game');
  const ui = window.__game.scene.getScene('UI');
  window.step(30);
  window.drawn.length = window.costs.length = 0;
  window.draw = cost;
  const before = JSON.stringify(s.world.player.skills.states);
  s.previewArt({ skill, stage, rise: true });
  const words = [ui.banner[0].text, ui.banner[1].text];
  const shots = [];
  let most = 0;
  for (let f = 1; f <= 200; f++) {
    if (frames.includes(f)) shots.push(await window.shot()); else window.step(1);
    most = Math.max(most, s.effects.layers);
  }
  window.draw = false;
  // 무기가 늘 내는 반짝임은 연출이 아니다
  const drawn = window.drawn.filter((d) => d.key !== 'glint').length;
  // 대성한 캐릭터를 늘 도는 금빛 가루(HonorAura)는 연출이 아니므로 미리 보기를 닫고 센다
  s.previewArt(null);
  window.step(60);
  return { most, left: s.effects.layers, drawn, shots, words, same: before === JSON.stringify(s.world.player.skills.states), shake: s.cameras.main.shakeEffect.isRunning, costs: window.costs.slice(0, 150) };
}, [skill, stage, frames, cost]);

if (!phone) {
  const all = {};
  for (const skill of ARTS) {
    all[skill] = {};
    for (const stage of bow ? [2, 5, 9, 10] : [2, 4, 5, 8, 9, 10]) {
      const r = await rise(skill, stage, [PEAK[stage]]);
      save(`rise-${skill}-${stage}`, r.shots[0]);
      all[skill][stage] = r;
    }
  }
  const each = Object.values(all);
  const flat = each.flatMap(Object.values);
  check('5단계는 보통의 오름보다, 전설의 경지는 5단계보다 크게 그린다', each.every((r) => r[5].drawn > r[2].drawn * 2 && r[9].drawn > r[5].drawn * 1.3 && r[10].drawn >= r[9].drawn), each.map((r) => Object.values(r).map((x) => x.drawn).join('→')).join(' / '));
  check('끝나면 이펙트가 남김없이 사라지고 캐릭터의 기록은 그대로다', flat.every((r) => r.left === 0 && r.same), `한꺼번에 가장 많을 때 ${Math.max(...flat.map((r) => r.most))}, 남은 것 ${flat.map((r) => r.left).join(' ')}, 기록 ${flat.every((r) => r.same)}`);
  check('첫 진화와 전설의 경지는 화면 위쪽에 무공 이름과 함께 알린다', each.every((r) => /5단계, 첫 진화/.test(r[5].words[0]) && /9단계, 금빛 경지/.test(r[9].words[0]) && /대성!/.test(r[10].words[0])), Object.values(all)[0][10].words.join(' | '));
  const gaps = [];
  for (let i = 0; i < ARTS.length; i++) gaps.push(await differ(all[ARTS[i]][5].shots[0], all[ARTS[(i + 1) % ARTS.length]][5].shots[0]));
  const again = await rise(ARTS[0], 5, [PEAK[5]]);
  const noise = await differ(all[ARTS[0]][5].shots[0], again.shots[0]);
  check('무공마다 다른 모습으로 피어난다', gaps.every((g) => g > noise), `가만히 둘 때 ${noise.toFixed(1)} / ${gaps.map((g) => g.toFixed(1)).join(' ')}`);

  const closed = await page.evaluate((skill) => {
    const s = window.__game.scene.getScene('Game');
    window.step(30);
    s.previewArt({ skill, stage: 10, rise: true });
    window.step(20);
    s.previewArt(null);
    window.drawn.length = 0;
    window.step(120);
    return window.drawn.filter((d) => d.key !== 'glint').length;
  }, ARTS[0]);
  check('연출 도중에 미리 보기를 닫으면 남은 연출이 실제 캐릭터에게 이어지지 않는다', closed === 0, `${closed}`);

  if (!bow) {
    // 사냥터에서 실제로 단계가 오른다. 알림이 떠 있는 동안에도 움직이고 싸울 수 있다
    const live = await page.evaluate(async () => {
      const s = window.__game.scene.getScene('Game');
      const ui = window.__game.scene.getScene('UI');
      s.previewArt(null);
      let there = false;
      s.travel('forest').then(() => (there = true));
      while (!there || !s.settled) { window.step(1); await new Promise((r) => setTimeout(r, 5)); }
      window.step(60);
      const { player } = s.world;
      player.skills.learn('flash');
      player.skills.equip('flash', 0);
      const out = {};
      for (const [uses, key] of [[99, 'two'], [1499, 'five'], [1_092_699, 'ten']]) {
        player.skills.states.flash.art = uses;
        player.skills.states.flash.cooldownLeft = 0;
        player.castLock = 0; player.mp = player.stats.maxMp; player.hp = player.stats.maxHp;
        const m = s.world.monsters.find((x) => x.alive);
        // 몬스터 옆으로 옮겨 서면 나무나 바위에 막힌 자리일 수 있다. 트인 입구에 서서 몬스터를 앞에 데려오고, 빗나감도 없앤다
        player.moveTo({ ...s.world.map.playerStart }, { x: 1, y: 0 });
        m.pos = { x: player.pos.x + 0.8, y: player.pos.y };
        player.stats.accuracy = 2;
        window.step(1);
        window.drawn.length = 0;
        const used = s.world.skills.useSlot(0);
        window.step(20);
        const at = { ...player.pos };
        s.world.update(0.3, { move: { x: 0, y: 1 }, attack: false, skill: false, slot: null });
        window.step(100);
        out[key] = { used, stage: player.skills.artLevel('flash') + 1, drawn: window.drawn.length, title: ui.banner[0].text, moved: Math.hypot(player.pos.x - at.x, player.pos.y - at.y) > 0.3 };
        window.step(200);
      }
      return { ...out, left: s.effects.layers };
    });
    check('사냥터에서 단계가 오르는 순간 같은 연출이 나오고, 그동안에도 움직일 수 있다', live.two.stage === 2 && live.five.stage === 5 && live.ten.stage === 10 && live.ten.drawn > live.five.drawn && live.five.drawn > live.two.drawn && /첫 진화/.test(live.five.title) && /대성/.test(live.ten.title) && [live.two, live.five, live.ten].every((x) => x.used === 'ok' && x.moved), JSON.stringify(live));
  }

  // --- 이펙트 세기: 같은 무공을 세 가지로 ---
  const skills = bow ? ['volley', 'fullMoon'] : ['flash', 'crescent', 'muhyeong'];
  const table = {};
  for (const value of ['high', 'medium', 'low']) {
    await level(value);
    await boot();
    table[value] = {};
    for (const skill of skills) {
      const at = skill === 'muhyeong' ? 45 : skill === 'flash' ? 11 : 16;
      const top = await play(skill, 10, [at]);
      save(`level-${skill}-${value}`, top.shots[0]);
      table[value][skill] = { ten: top, one: await play(skill, 1, []), rise: await rise(skill, 10, [PEAK[10]]) };
      save(`level-rise-${skill}-${value}`, table[value][skill].rise.shots[0]);
    }
  }
  const of = (skill, kind, f = (r) => r.drawn.length ?? r.drawn) => ['high', 'medium', 'low'].map((v) => f(table[v][skill][kind]));
  for (const skill of skills) {
    const [h, m, l] = of(skill, 'ten');
    // 무형검은 전부터 이 모습이었으므로 '보통'에서도 줄이지 않는다
    check(`${skill}: 10단계의 겹이 세기에 따라 준다`, (skill === 'muhyeong' ? m === h : m < h * 0.9) && l < m * 0.75, `${h} → ${m} → ${l}`);
    const hit = of(skill, 'ten', (r) => JSON.stringify([r.path, r.drawn.filter((d) => d.key === 'SLASH')]));
    check(`${skill}: 닿는 자리의 검기와 움직이는 길은 세 세기에서 똑같다`, hit[0] === hit[1] && hit[0] === hit[2]);
    check(`${skill}: 가장 간단히 그려도 10단계는 1단계보다 화려하다`, l > of(skill, 'one')[2], `${of(skill, 'one')[2]} < ${l}`);
    const [rh, rm, rl] = of(skill, 'rise');
    check(`${skill}: 단계가 오르는 연출도 세기를 따른다`, rm < rh && rl < rm && of(skill, 'rise', (r) => r.left).every((n) => n === 0), `${rh} → ${rm} → ${rl}`);
  }
} else {
  // --- 휴대전화: 설정 단추와 한 장면을 만드는 시간 ---
  await page.evaluate(() => localStorage.setItem('chosun-rpg-settings', '{}'));
  await boot();
  // 설정 창의 성능 탭에서 실제로 눌러 바꾼다
  const press = async (name) => {
    const p = await page.evaluate((n) => { const ui = window.__game.scene.getScene('UI'), m = ui.settings.box.list.flatMap((o) => (o.list ? [o, ...o.list] : [o])).find((o) => o.name === n).getWorldTransformMatrix(), q = window.__game.canvas.getBoundingClientRect(), k = q.width / ui.cameras.main.worldView.width; return { x: q.x + m.tx * k, y: q.y + m.ty * k }; }, name);
    await page.touchscreen.tap(p.x, p.y);
    await page.evaluate(() => window.step(3));
  };
  await page.evaluate(() => { window.draw = true; window.__game.scene.getScene('UI').settings.open(); window.step(3); });
  await press('tab-4');
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('chosun-rpg-settings')).effects ?? '없음');
  const seen = [await kept()];
  for (let i = 0; i < 3; i++) { await press('effects'); seen.push(await kept()); }
  check('설정의 성능 탭에서 무공 이펙트를 간단히, 화려하게, 보통으로 바꾸고 저장한다', seen.join() === '없음,low,high,medium', seen.join());
  writeFileSync('test-output/settings-phone.png', await page.screenshot());
  await page.evaluate(() => localStorage.setItem('chosun-rpg-settings', '{}'));
  await boot();
  const cdp = await context.newCDPSession(page);
  const pick = (list, q) => [...list].sort((a, b) => a - b)[Math.floor(list.length * q)];
  const table = [];
  for (const value of ['medium', 'high', 'low']) {
    if (value !== 'medium') { await level(value); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await boot(); }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    for (let i = 0; i < 2; i++) await rise('crescent', 10, [], true);
    for (const stage of [2, 5, 10]) {
      const costs = [];
      let r;
      for (let i = 0; i < 2; i++) costs.push(...(r = await rise('crescent', stage, [], true)).costs);
      table.push({ value, stage, slow: pick(costs, 0.95), mid: pick(costs, 0.5), most: r.most, drawn: r.drawn });
    }
    const shot = await rise('crescent', 10, [PEAK[10]]);
    save(`rise-phone-${value}`, shot.shots[0]);
  }
  for (const t of table) console.log(`      ${t.value.padEnd(6)} ${String(t.stage).padStart(2)}단계에 오름  한 장면 ${t.mid.toFixed(1)}ms, 느린 5% ${t.slow.toFixed(1)}ms  그린 것 ${t.drawn}, 한때 ${t.most}`);
  check('단계가 오르는 동안에도 한 장면을 만드는 시간이 1/30초를 넘지 않는다(4배 느린 처리 장치)', table.every((t) => t.slow < 33), `가장 느린 5% ${Math.max(...table.map((t) => t.slow)).toFixed(1)}ms`);
  check('손으로 만지는 기기는 처음에 보통으로 시작한다', table[2].drawn < table[5].drawn && table[2].drawn > table[8].drawn, `보통 ${table[2].drawn}, 화려하게 ${table[5].drawn}, 간단히 ${table[8].drawn}`);
}
await finish();
