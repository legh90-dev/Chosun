/**
 * 궁수의 무공 여섯을 1~10단계까지 실제 화면에 그려, 단계마다 모습이 다른지와 화살의 길, 닿는 거리, 물러나는 거리가 그대로인지 본다.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다.
 * 사용법: npm run test:bow-arts               모든 부분을 셋씩
 *         node tests/e2e/bow-arts.mjs volley   하나만(heavyShot, volley, fullMoon, waterGuard, calmMind, skyStep, phone)
 */
import { STAGES, openArts, runParts } from './arts-page.mjs';

/** 무공마다 찍을 순간(ms). 앞의 것으로 단계를 견준다 */
const ARTS = { heavyShot: [120, 230], volley: [320, 600], fullMoon: [220, 420], waterGuard: [420, 1200], calmMind: [420, 700], skyStep: [120, 300] };
const PARTS = [...Object.keys(ARTS), 'phone'];
const part = await runParts(PARTS);
const { phone, check, page, context, boot, play, differ, save, finish } = await openArts({
  label: 'bow-arts', part, port: 4480 + PARTS.indexOf(part), classId: 'archer', name: '시험궁수', box: part === 'skyStep' ? [366, 160, 640, 360] : [366, 160, 480, 360],
});

// 비천보는 나무 뒤로 숨지 않게 트인 쪽으로 물러난다
if (part === 'skyStep') await page.evaluate(() => Object.assign(window.__game.scene.getScene('Game').world.player.facing, { x: -0.7, y: 0.7 }));
if (!phone) {
  const runs = [];
  for (const stage of STAGES) {
    const r = await play(part, stage, ARTS[part].map((ms) => Math.round(ms * 0.06)));
    r.shots.forEach((src, i) => save(`bow-${part}-${stage}-${ARTS[part][i]}`, src));
    runs.push(r);
  }
  check('열 단계를 모두 고른 단계로 그린다', runs.every((r, i) => r.reach === i + 1));
  const kinds = runs.map((r) => r.drawn.length);
  check('그리는 겹이 단계마다 는다', kinds.every((n, i) => !i || n > kinds[i - 1]), kinds.join(' → '));
  const gaps = [];
  for (let i = 1; i < 10; i++) gaps.push(await differ(runs[i - 1].shots[0], runs[i].shots[0]));
  const again = await play(part, 1, [Math.round(ARTS[part][0] * 0.06)]);
  const noise = await differ(runs[0].shots[0], again.shots[0]);
  check('이웃한 단계끼리 화면이 다르다', gaps.every((g) => g > noise), `가만히 둘 때 ${noise.toFixed(1)} / ${gaps.map((g) => g.toFixed(1)).join(' ')}`);
  const far = await differ(runs[0].shots[0], runs[9].shots[0]);
  check('1단계와 10단계는 크게 다르다', far > noise * 3, far.toFixed(1));

  // 판정: 매 장면 화살과 몸이 있는 자리가 열 단계에서 똑같다
  const most = Math.max(...runs[0].path.map((p) => p.split(' ').length - 1));
  check('화살의 수와 길, 몸이 움직이는 길이 열 단계에서 같다', runs.every((r) => JSON.stringify(r.path) === JSON.stringify(runs[0].path)), `한때 화살 ${most}개, 다른 자리 ${new Set(runs[0].path).size}곳`);
  if (part === 'heavyShot' || part === 'volley') check('견준 길에 화살이 실제로 있다', most > 0);
  if (part === 'skyStep') check('견준 길에서 몸이 실제로 물러난다', new Set(runs[0].path).size > 5);
  if (part === 'fullMoon') {
    const { radius } = runs[0];
    check('닿는 거리가 열 단계에서 같다', radius > 0 && runs.every((r) => r.radius === radius), `${radius.toFixed(2)}칸`);
    // 그림마다 반지름이 달라 칸으로 바꾸어 견준다
    const R = { orbWave: 60 / 92, orbRunes: 90 / 92, bowMoon: 72 / 92 };
    const wide = runs.flatMap((r) => r.drawn).filter((d) => d.reach).map((d) => ({ ...d, reach: d.reach * (R[d.key] ?? 1) })).filter((d) => d.reach > radius * 1.05);
    check('닿는 곳보다 넓은 달빛은 옅은 잔상뿐이다', wide.length > 0 && wide.every((d) => d.alpha <= 0.3 && d.reach <= radius * 1.2001), `${wide.length}개`);
    check('2단계부터 닿는 테두리에 달빛이 돈다', runs.slice(1).every((r) => r.drawn.some((d) => d.key === 'bladeEdge' && Math.abs(d.reach - radius) < 1e-6)));
  }
  check('끝나면 이펙트가 남김없이 사라진다', runs.every((r) => r.left === 0), `남은 것 ${runs.map((r) => r.left).join(' ')}, 가장 많을 때 ${runs.map((r) => r.most).join(' ')}`);

  // 진짜 게임에서도 그 단계의 모습이 나온다
  const live = await page.evaluate(async (skill) => {
    const s = window.__game.scene.getScene('Game');
    const { bows } = s;
    const picked = {};
    for (const stage of [1, 10]) { s.previewArt({ skill, stage }); picked[stage] = s.trial.art.world.player.skills.states[skill].art; }
    window.step(10);
    const out = { shellSeen: bows.shell.length };
    s.previewArt(null);
    window.step(60);
    out.shellLeft = bows.shell.length + bows.drops.length + bows.flying.size;
    let there = false;
    s.travel('forest').then(() => (there = true));
    while (!there || !s.settled) { window.step(1); await new Promise((r) => setTimeout(r, 5)); }
    window.step(60);
    const { player } = s.world;
    player.skills.learn(skill);
    player.skills.equip(skill, 0);
    for (const stage of [1, 10]) {
      Object.assign(player.skills.states[skill], { art: picked[stage], cooldownLeft: 0 });
      player.castLock = 0; player.mp = player.stats.maxMp;
      if (skill === 'calmMind') player.hp = player.maxHp * 0.3;
      // 나무에 막힌 자리나 나무 속에서는 화살이 나가자마자 사라지므로, 사람이 설 수 있고 길이 트인 곳을 고른다
      const beside = (x) => ({ x: x.pos.x - 1.5, y: x.pos.y });
      const open = (p) => { const q = { ...p }; s.world.map.collision.resolve(q, player.radius); return q.x === p.x && q.y === p.y; };
      // 곁에 다른 몬스터가 있으면 화살이 나가자마자 꿰뚫을 수를 채우고 사라져 이펙트가 펼쳐지지 않는다
      const alone = (x) => s.world.monsters.every((o) => o === x || !o.alive || Math.hypot(o.pos.x - beside(x).x, o.pos.y - beside(x).y) > 3);
      const m = s.world.monsters.find((x) => x.alive && alone(x) && open(beside(x)) && s.world.map.collision.lineClear(beside(x), x.pos, 'shot'));
      player.moveTo(beside(m), { x: 1, y: 0 });
      window.step(1);
      window.drawn.length = 0;
      out[`used${stage}`] = s.world.skills.useSlot(0);
      window.step(80);
      out[stage] = window.drawn.length;
      out[`runes${stage}`] = window.drawn.filter((d) => d.key === 'orbRunes').length;
    }
    if (skill === 'waterGuard') {
      out.guarding = !!player.shield && bows.shell.length;
      player.shield.left = 0.01;
      window.step(5);
      out.after = !player.shield && bows.shell.length + bows.drops.length;
    }
    window.step(120);
    out.left = s.effects.layers + bows.flying.size;
    return out;
  }, part);
  check('사냥터의 실제 캐릭터도 자기 단계의 모습으로 쓴다', live.used1 === 'ok' && live.used10 === 'ok' && live.runes1 === 0 && live.runes10 === 1 && live[10] > live[1] + 10, JSON.stringify(live));
  check('미리 보기를 닫으면 남는 그림이 없다', live.shellLeft === 0 && (part !== 'waterGuard' || live.shellSeen > 0));
  if (part === 'waterGuard') check('물의 막은 막아 주는 동안만 보인다', live.guarding > 0 && live.after === 0);
} else {
  // --- 휴대전화 크기. 처리 장치를 4배 느리게 하고 한 장면을 만드는 시간을 잰다 ---
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const pick = (list, q) => [...list].sort((a, b) => a - b)[Math.floor(list.length * q)];
  const table = [];
  const measure = async (low) => {
    // 게임을 켜고 처음 그릴 때는 그림과 코드를 준비하느라 느리다. 따로 재어 적고, 그다음부터를 견준다
    const [first, second] = [await play('volley', 1, []), await play('volley', 1, [])].map((r) => r.costs);
    const slowest = (l) => [...l].sort((a, b) => b - a).slice(0, 5).map((v) => v.toFixed(0)).join(' ');
    console.log(`      ${low ? '저사양' : '보통  '} 연환격 1단계의 가장 느린 다섯 장면  처음 ${slowest(first)}ms, 두 번째 ${slowest(second)}ms`);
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
  await play('fullMoon', 10, [13]).then((r) => save('bow-phone-lowspec', r.shots[0]));
}
await finish();
