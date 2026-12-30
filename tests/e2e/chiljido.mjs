/**
 * 칠지도를 실제 게임에서 들고, 서고 달리고 베는 모습과 기본 공격의 전용 이펙트를 본다.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다. 화면은 1/60초씩 직접 넘긴다.
 * 사용법: npm run test:chiljido               세 부분을 차례로
 *         node tests/e2e/chiljido.mjs fight   하나만(look, fight, tablet, phone)
 */
import { openArts, runParts } from './arts-page.mjs';

const PARTS = ['look', 'fight', 'tablet', 'phone'];
const part = await runParts(PARTS);
const { phone, check, page, context, boot, save, finish } = await openArts({ label: 'chiljido', part, port: 4490 + PARTS.indexOf(part), classId: 'swordsman', name: '시험검객' });
if (part === 'tablet') await page.setViewportSize({ width: 1280, height: 800 });

const ready = () => page.evaluate(async () => {
  const s = window.__game.scene.getScene('Game');
  const wait = async (ok) => { for (let i = 0; i < 3000 && !ok(); i++) { window.step(1); await new Promise((r) => setTimeout(r, 4)); } if (!ok()) throw new Error('기다리던 일이 일어나지 않았다'); };
  // 개발자 코드를 확인한 것으로 두고 개발자 상점에서 꺼내, 가방에서 장착하는 길을 그대로 지난다
  s.world.devShop.authority = { can: () => true };
  s.world.player.level = 400;
  window.wear = async (id) => {
    const { player, devShop } = s.world;
    if (![...player.inventory.items, player.inventory.equipped.weapon].some((i) => i?.itemId === id) && devShop.grant(id) !== 'ok') throw new Error('받지 못했다');
    const stack = player.inventory.items.find((i) => i.itemId === id);
    if (stack) { player.inventory.equip(stack.uid); player.refreshStats(); }
    await wait(() => s.weapon === s.weaponWanted && s.weapon === window.lookOf(id));
  };
  window.lookOf = (id) => ({ chiljido: 'chiljido', sword6: 'legendSword', flameSword: 'flameSword' })[id];
  window.wait = wait;
  let there = false;
  s.travel('forest').then(() => (there = true));
  await wait(() => there && s.settled);
  window.settle = () => window.step(30);
  await window.wear('chiljido');
  const { player } = s.world;
  // 적을 튼튼하게 하고 주인공도 쓰러지지 않게 해 오래 벤다
  window.near = (n = 3) => {
    const list = s.world.monsters.filter((m) => m.alive && m.def.rank === 'normal').slice(0, n);
    list.forEach((m, i) => { m.hp = 1e9; m.pos.x = player.pos.x + 1.2 + (i % 2) * 0.3; m.pos.y = player.pos.y + (i - 1) * 0.7; });
    return list;
  };
  window.heal = () => { player.hp = player.maxHp; };
  /** 몇 장면을 넘기며 그린 것과 일어난 일을 센다 */
  window.count = (frames, attack, each) => {
    window.drawn.length = window.costs.length = 0;
    const seen = { slash: 0, damage: 0, crit: 0, reach: new Set(), most: 0 };
    const real = s.onWorldEvent.bind(s);
    s.onWorldEvent = (e) => { if (e.type === 'slash' && !e.skill) { seen.slash++; seen.reach.add(e.reach); } if (e.type === 'damage' && e.target !== 'player') { seen.damage++; if (e.crit) seen.crit++; } real(e); };
    for (let i = 0; i < frames; i++) { window.heal(); each?.(); if (attack && !player.attackCooldown) s.world.melee.tryBasic(s.world.monsters, true, false); window.step(1); seen.most = Math.max(seen.most, s.effects.layers); }
    delete s.onWorldEvent;
    const of = (k) => window.drawn.filter((d) => d.key === k).length;
    return { ...seen, reach: [...seen.reach], seven: of('bladeSeven'), hit: of('bladeSevenHit'), plain: of('slashArc'), plainHit: of('hitBurst'), total: window.drawn.length, swing: window.drawn.find((d) => d.key === 'bladeSeven' && d.alpha === 1)?.reach, costs: window.costs.slice() };
  };
  player.autoAttack = false;
  window.hunt = (on) => { if (s.world.autoHunt.enabled !== on) s.world.toggleAutoHunt(); };
  window.settle();
});
await ready();
/** 고른 세기를 저장하고 게임에 다시 들어온다 */
const enter = async (effects) => { await page.evaluate((v) => localStorage.setItem('chosun-rpg-settings', JSON.stringify({ effects: v, shake: false })), effects); await boot(); await ready(); };

if (part === 'look') {
  const shots = await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    const { player } = s.world;
    s.world.monsters.length = 0;
    const out = [];
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const home = { ...player.pos };
    for (const [x, y] of dirs) {
      const l = Math.hypot(x, y);
      Object.assign(player.pos, home);
      player.facing = { x: x / l, y: y / l };
      window.step(40);
      out.push(['idle', await window.shot()]);
      // 휘두르기 시작해 칼이 지나가는 순간까지
      player.attackCooldown = 0;
      s.world.melee.tryBasic([], true, false);
      window.step(7); out.push(['swing', await window.shot()]);
      window.step(5); out.push(['cut', await window.shot()]);
      window.step(60);
    }
    return { out, gear: s.weapon, id: player.inventory.equipped.weapon.itemId };
  });
  check('장착하면 칠지도의 외형을 든다', shots.gear === 'chiljido' && shots.id === 'chiljido');
  shots.out.forEach(([k, src], i) => save(`chiljido-${k}-${Math.floor(i / 3)}`, src));
  // 가방의 아이콘과 설명
  await page.evaluate(() => { window.draw = true; window.__game.scene.getScene('UI').menu.open('character'); window.step(5); });
  await page.waitForTimeout(300);
  const shown = await page.evaluate(() => document.body.innerText.includes('칠지도'));
  check('가방 화면에 칠지도가 보인다', shown);
  await page.screenshot({ path: 'test-output/chiljido-bag.png' });
  await page.evaluate(() => { window.__game.scene.getScene('UI').menu.close(); window.draw = false; window.step(5); });
  const back = await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    const has = () => Object.keys(s.textures.list).filter((k) => k.includes('chiljido')).length;
    const on = has();
    await window.wear('flameSword'); window.settle();
    const off = has();
    await window.wear('chiljido'); window.settle();
    return { on, off, again: has() };
  });
  check('다른 검으로 바꾸면 칠지도의 그림을 메모리에서 내리고, 다시 들면 한 장만 올린다', back.on === 1 && back.off === 0 && back.again === 1, JSON.stringify(back));
}

if (part === 'fight') {
  const r = await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    const { player } = s.world;
    const out = {};
    const base = { ...player.pos };
    const fight = async (id) => {
      await window.wear(id);
      window.hunt(false);
      Object.assign(player.pos, base);
      window.near();
      player.facing = { x: 1, y: 0 };
      window.step(20);
      const c = window.count(240, true, () => window.near());
      window.step(90);
      return c;
    };
    out.seven = await fight('chiljido');
    out.plain = await fight('sword6');
    out.flame = await fight('flameSword');
    // 자동사냥은 스스로 찾아가 벤다
    await window.wear('chiljido');
    for (const m of s.world.monsters) m.hp = 1e9;
    window.hunt(true);
    out.auto = window.count(900, false);
    out.autoShots = [];
    for (let i = 0; i < 400 && out.autoShots.length < 2; i++) {
      window.heal(); window.drawn.length = 0; window.step(1);
      if (window.drawn.some((d) => d.key === 'bladeSevenHit')) { window.step(3); out.autoShots.push(await window.shot()); window.step(20); }
    }
    window.hunt(false);
    // 무공은 칠지도의 기본 공격 이펙트를 쓰지 않는다
    window.step(60);
    player.skills.learn('chainBlade'); player.skills.equip('chainBlade', 0);
    player.castLock = 0; player.mp = player.stats.maxMp;
    window.near();
    player.attackCooldown = 99;
    out.used = s.world.skills.useSlot(0);
    out.skill = window.count(90, false, () => { window.near(); player.attackCooldown = 99; });
    player.attackCooldown = 0;
    window.step(120);
    out.left = s.effects.layers;
    // 그림
    out.shots = [];
    for (let k = 0; k < 3; k++) {
      window.near(); player.attackCooldown = 0; player.facing = { x: 1, y: 0 };
      window.drawn.length = 0;
      s.world.melee.tryBasic(s.world.monsters, true, false);
      for (let i = 0; i < 60 && !window.drawn.some((d) => d.key === 'bladeSeven'); i++) { window.near(); window.step(1); }
      window.step(2); out.shots.push(await window.shot());
      window.step(4); out.shots.push(await window.shot());
      window.step(20);
    }
    return out;
  });
  check('일반 공격마다 일곱 갈래 검기가 나오고 보통 검기는 겹치지 않는다', r.seven.slash > 4 && r.seven.seven >= r.seven.slash && r.seven.plain === 0, `휘두르기 ${r.seven.slash}, 검기 ${r.seven.seven}`);
  check('맞은 적마다 전용 충격이 나오고 보통 타격 빛은 겹치지 않는다', r.seven.hit === r.seven.damage && r.seven.damage > 4 && r.seven.plainHit === 0, `피해 ${r.seven.damage}, 충격 ${r.seven.hit}`);
  check('자동사냥에서도 똑같이 나온다', r.auto.slash > 4 && r.auto.seven >= r.auto.slash && r.auto.plain === 0 && r.auto.hit === r.auto.damage && r.auto.damage > 4, `휘두르기 ${r.auto.slash}, 피해 ${r.auto.damage}, 충격 ${r.auto.hit}`);
  check('다른 검에는 나오지 않고 전과 같은 검기가 나온다', [r.plain, r.flame].every((p) => p.seven === 0 && p.hit === 0 && p.plain === p.slash && p.slash > 4));
  check('휘두른 횟수와 닿는 거리가 기존 신화 검과 같다', r.seven.slash === r.plain.slash && String(r.seven.reach) === String(r.plain.reach), `${r.seven.slash}번, ${r.seven.reach}칸`);
  check('보이는 검기의 크기가 실제 닿는 거리와 맞는다', Math.abs(r.seven.swing - r.seven.reach[0] * 1.04) < 1e-6);
  check('무공을 쓸 때는 무공의 이펙트만 나온다', r.used === 'ok' && r.skill.plain > 0 && r.skill.seven === 0 && r.skill.hit === 0, JSON.stringify([r.used, r.skill.plain, r.skill.seven]));
  check('끝나면 이펙트가 남지 않는다', r.left === 0, `남은 것 ${r.left}, 가장 많을 때 ${r.seven.most}`);
  r.shots.forEach((src, i) => save(`chiljido-attack-${i}`, src));
  r.autoShots.forEach((src, i) => save(`chiljido-auto-${i}`, src));
}

if (phone || part === 'tablet') {
  const cdp = await context.newCDPSession(page);
  const measure = (id) => page.evaluate(async (id) => {
    const s = window.__game.scene.getScene('Game');
    await window.wear(id);
    window.near(5);
    window.draw = true;
    window.step(60);
    const c = window.count(300, true, () => window.near(5));
    window.draw = false;
    return c;
  }, id);
  const pick = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(l.length * q)];
  const row = {};
  for (const effects of ['high', 'medium', 'low']) {
    await enter(effects);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // 순서의 영향을 덜려고 앞뒤로 한 번씩 잰다
    const a = await measure('sword6'), b = await measure('chiljido'), b2 = await measure('chiljido'), a2 = await measure('sword6');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const cost = (x, y) => [pick([...x.costs, ...y.costs], 0.5), pick([...x.costs, ...y.costs], 0.95)];
    row[effects] = { plain: cost(a, a2), seven: cost(b, b2), layers: [a.total, b.total], most: [a.most, b.most], base: [a, b].map((x) => x.total - x.slash * 2 - x.damage - x.crit), hit: b.hit, damage: b.damage, slash: b.slash };
    const t = row[effects];
    console.log(`      ${effects.padEnd(6)} 기존 신화 검 ${t.plain.map((v) => v.toFixed(1)).join(' / ')}ms, 칠지도 ${t.seven.map((v) => v.toFixed(1)).join(' / ')}ms (가운데 / 느린 5%)  그린 겹 ${t.layers.join(' → ')}, 한때 ${t.most.join(' → ')}`);
  }
  check('한 장면을 만드는 시간이 1/30초를 넘지 않는다(4배 느린 처리 장치)', Object.values(row).every((t) => t.seven[1] < 33));
  check('이펙트 세기를 낮추면 그리는 겹이 준다', row.high.layers[1] > row.medium.layers[1] && row.medium.layers[1] > row.low.layers[1], [row.high, row.medium, row.low].map((t) => t.layers[1]).join(' → '));
  // 휘두르기마다 하나, 맞은 적마다 하나, 치명타에 하나 더. 기록에는 휘두르기가 두 줄로 남는다
  check('간단히에서는 기존 검과 똑같은 수만 그린다', row.low.base[0] === 0 && row.low.base[1] === 0, `덧그린 것 ${row.low.base.join(' / ')}`);
  check('어느 세기에서나 검기와 충격은 나온다', Object.values(row).every((t) => t.hit === t.damage && t.hit > 0));
  await enter('medium');
  save(`chiljido-${part}`, await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    window.near(); s.world.player.attackCooldown = 0; window.drawn.length = 0;
    s.world.melee.tryBasic(s.world.monsters, true, false);
    for (let i = 0; i < 60 && !window.drawn.some((d) => d.key === 'bladeSevenHit'); i++) { window.near(); window.step(1); }
    window.step(2);
    return window.shot();
  }));
}
await finish();
