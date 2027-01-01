/**
 * 태조의 궁을 실제 게임에서 들고, 서고 달리고 쏘는 모습과 기본 공격의 전용 이펙트를 본다.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다. 화면은 1/60초씩 직접 넘긴다.
 * 사용법: npm run test:taejo-bow               네 부분을 차례로
 *         node tests/e2e/taejo-bow.mjs fight   하나만(look, fight, tablet, phone)
 */
import { openArts, runParts } from './arts-page.mjs';

const PARTS = ['look', 'fight', 'tablet', 'phone'];
const part = await runParts(PARTS);
const { phone, check, page, context, boot, save, finish } = await openArts({ label: 'taejo-bow', part, port: 4500 + PARTS.indexOf(part), classId: 'archer', name: '시험궁수' });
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
  window.lookOf = (id) => ({ taejoBow: 'taejoBow', bow6: 'legendBow', flameBow: 'flameBow' })[id];
  window.wait = wait;
  let there = false;
  s.travel('forest').then(() => (there = true));
  await wait(() => there && s.settled);
  window.settle = () => window.step(30);
  await window.wear('taejoBow');
  const { player } = s.world;
  // 적을 튼튼하게 하고 주인공도 쓰러지지 않게 해 오래 쏜다
  window.near = (n = 3, far = 5) => {
    const list = s.world.monsters.filter((m) => m.alive && m.def.rank === 'normal').slice(0, n);
    list.forEach((m, i) => { m.hp = 1e9; m.pos.x = player.pos.x + far + i * 0.4; m.pos.y = player.pos.y + i * 1.1; });
    return list;
  };
  window.heal = () => { player.hp = player.maxHp; };
  /** 몇 장면을 넘기며 그린 것과 일어난 일을 센다. attack이면 공격 단추를 누르고 있는 것과 같다 */
  window.count = (frames, attack, each) => {
    window.drawn.length = window.costs.length = 0;
    const seen = { shots: 0, /** 쏘자마자 코앞의 적에 맞아 그릴 틈이 없던 화살 */ instant: 0, arts: 0, damage: 0, crit: 0, most: 0, royal: 0, plainArrow: 0, plainHit: 0, /** 활이 그린 겹. 몬스터의 공격과 준보스가 나타날 때의 것은 세지 않는다 */ bow: 0 };
    const known = new Set(s.world.playerShots);
    const real = s.onWorldEvent.bind(s);
    s.onWorldEvent = (e) => { if (e.type === 'damage' && e.target !== 'player') { seen.damage++; if (e.crit) seen.crit++; } real(e); };
    // 주인공이 맞을 때의 붉은 빛도 같은 그림을 쓰므로, 적의 타격 빛은 부른 횟수로 센다
    const plain = s.effects.hit.bind(s.effects);
    s.effects.hit = (...a) => { seen.plainHit++; plain(...a); };
    // 화살을 쏘고, 날리고, 맞힐 때 늘어난 것만 활의 몫이다
    const mine = [[s.effects, 'release'], [s.effects, 'hit'], [s.royal, 'launch'], [s.royal, 'fly'], [s.royal, 'hit']];
    for (const [o, name] of mine) { const run = o[name]; o[name] = (...a) => { const was = window.drawn.length; const out = run.apply(o, a); seen.bow += window.drawn.length - was; return out; }; }
    const update = s.world.update.bind(s.world);
    s.world.update = (dt, intent) => { const serial = player.animSerial; update(dt, attack ? { ...intent, attack: true } : intent); if (player.animSerial > serial) { if (player.anim !== 'shoot') seen.arts++; else { seen.shots++; if (!s.world.playerShots.some((p) => p.dir.x === player.facing.x && p.dir.y === player.facing.y && !known.has(p))) seen.instant++; } } };
    for (let i = 0; i < frames; i++) {
      window.heal(); each?.(); window.step(1); seen.most = Math.max(seen.most, s.effects.layers);
      for (const [shot, img] of s.shotViews) if (!known.has(shot)) { known.add(shot); if (img.frame.name === 'bowRoyal') seen.royal++; else if (shot.kind === 'arrow' && !shot.cast) seen.plainArrow++; }
    }
    delete s.onWorldEvent; delete s.world.update; for (const [o, name] of mine) delete o[name];
    const of = (k) => window.drawn.filter((d) => d.key === k).length;
    return { ...seen, hit: of('bowRoyalHit'), trail: of('bladeLance'), total: window.drawn.length, costs: window.costs.slice() };
  };
  player.autoAttack = false;
  window.hunt = (on) => { if (s.world.autoHunt.enabled !== on) s.world.toggleAutoHunt(); };
  window.settle();
});
await ready();
/** 고른 세기를 저장하고 게임에 다시 들어온다 */
const enter = async (effects) => { await page.evaluate((v) => localStorage.setItem('chosun-rpg-settings', JSON.stringify({ effects: v, shake: false })), effects); await boot(); await ready(); };


const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
if (part === 'look') {
  const shots = await page.evaluate(async (dirs) => {
    const s = window.__game.scene.getScene('Game');
    const { player } = s.world;
    s.world.monsters.length = 0;
    const out = [], home = { ...player.pos };
    const update = s.world.update.bind(s.world);
    let walk = null, fire = false;
    s.world.update = (dt, i) => { update(dt, { ...i, ...(walk ? { move: walk } : {}), attack: fire }); if (fire && player.anim === 'shoot') fire = false; };
    for (const [x, y] of dirs) {
      const l = Math.hypot(x, y), dir = { x: x / l, y: y / l };
      Object.assign(player.pos, home);
      player.facing = { ...dir };
      window.step(40);
      out.push(['idle', await window.shot()]);
      fire = true;
      window.step(2); out.push(['draw', await window.shot()]);
      window.step(6); out.push(['fly', await window.shot()]);
      window.step(60);
      // 화면이 따라오도록 조금 달린 뒤에 찍는다
      Object.assign(player.pos, { x: home.x - dir.x, y: home.y - dir.y });
      window.step(60);
      walk = dir; window.step(20); out.push(['run', await window.shot()]); walk = null;
      window.step(30);
    }
    delete s.world.update;
    Object.assign(player.pos, home); window.step(60);
    return { out, gear: s.weapon, id: player.inventory.equipped.weapon.itemId };
  }, DIRS);
  check('장착하면 태조의 궁의 외형을 든다', shots.gear === 'taejoBow' && shots.id === 'taejoBow');
  shots.out.forEach(([k, src], i) => save(`taejo-${k}-${Math.floor(i / 4)}`, src));
  await page.evaluate(() => { window.draw = true; window.__game.scene.getScene('UI').menu.open('character'); window.step(5); });
  await page.waitForTimeout(300);
  check('가방 화면에 태조의 궁이 보인다', await page.evaluate(() => document.body.innerText.includes('태조의 궁')));
  await page.screenshot({ path: 'test-output/taejo-bag.png' });
  await page.evaluate(() => { window.__game.scene.getScene('UI').menu.close(); window.draw = false; window.step(5); });
  const back = await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    const has = () => Object.keys(s.textures.list).filter((k) => k.includes('taejoBow')).length;
    const on = has();
    await window.wear('flameBow'); window.settle();
    const off = has();
    await window.wear('taejoBow'); window.settle();
    return { on, off, again: has(), other: Object.keys(s.textures.list).filter((k) => k.includes('chiljido')).length };
  });
  check('다른 활로 바꾸면 그림을 메모리에서 내리고, 다시 들면 한 장만 올린다', back.on === 1 && back.off === 0 && back.again === 1 && back.other === 0, JSON.stringify(back));
}

if (part === 'fight') {
  const r = await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    const { player } = s.world;
    const out = {}, base = { ...player.pos };
    const fight = async (id, far) => {
      await window.wear(id);
      window.hunt(false);
      Object.assign(player.pos, base);
      window.near(3, far);
      player.facing = { x: 1, y: 0 };
      window.step(60);
      const c = window.count(300, true, () => window.near(3, far));
      window.count(60, false, () => window.near(3, far));
      return c;
    };
    // 다른 적이 다가와 가로막기 전에 나는 길부터 본다
    out.flight = await (async () => {
      Object.assign(player.pos, base); window.near(3, 6); player.facing = { x: 1, y: 0 }; window.step(60);
      const path = [];
      const update = s.world.update.bind(s.world);
      let fire = true;
      s.world.update = (dt, i) => { update(dt, { ...i, attack: fire }); fire = false; };
      for (let i = 0; i < 60; i++) { window.near(3, 6); window.step(1); for (const [shot, img] of s.shotViews) path.push([img.x, img.y, img.rotation, shot.pos.x, shot.pos.y]); }
      delete s.world.update;
      return path;
    })();
    out.royal = await fight('taejoBow');
    out.plain = await fight('bow6');
    out.flame = await fight('flameBow');
    // 코앞의 적은 화살이 그려지기 전에 맞는다
    out.close = await fight('taejoBow', 0.75);
    // 화면이 끊겨 한 장면에 여러 번 셈해도, 쏘자마자 맞은 화살을 알아본다
    out.skip = await (async () => {
      const real = s.world.update.bind(s.world);
      s.world.update = (dt, i) => { for (let n = 0; n < 6; n++) { window.near(3, 0.75); real(dt, { ...i, attack: true }); } };
      let shown = 0;
      const views = s.shotViews.set;
      s.shotViews.set = function (k, v) { shown++; return views.call(this, k, v); };
      const c = window.count(40, false);
      delete s.shotViews.set; s.world.update = real; delete s.world.update;
      return { ...c, shown };
    })();
    // 자동사냥은 스스로 찾아가 쏜다
    for (const m of s.world.monsters) m.hp = 1e9;
    window.hunt(true);
    out.auto = window.count(900, false);
    out.autoShots = [];
    for (let i = 0; i < 500 && out.autoShots.length < 2; i++) {
      window.heal(); window.drawn.length = 0; window.step(1);
      if (window.drawn.some((d) => d.key === 'bowRoyalHit')) { window.step(2); out.autoShots.push(await window.shot()); window.step(20); }
    }
    window.hunt(false);
    window.count(90, false);
    // 무공과 직업 기술의 화살은 저마다의 모습 그대로다
    out.arts = {};
    for (const id of ['volley', 'heavyShot']) {
      player.skills.learn(id); player.skills.equip(id, 0);
      player.castLock = 0; player.mp = player.stats.maxMp;
      const hold = () => { window.near(); player.attackCooldown = 99; };
      hold();
      const used = s.world.skills.useSlot(0);
      out.arts[id] = { used, ...window.count(110, false, hold), costs: 0 };
    }
    player.attackCooldown = 0;
    // 몬스터가 다가와 때리면 맞은 빛이 남아 활의 것과 섞이므로 멀리 떼어 둔다
    window.count(120, false, () => s.world.monsters.forEach((m) => { m.pos.x = player.pos.x + 40; }));
    out.left = [s.effects.layers, s.royal.flying.size, s.shotViews.size];
    // 그림: 쏘기, 날기, 맞기
    out.shots = [];
    s.world.monsters = s.world.monsters.filter((m) => m.alive && m.def.rank === 'normal').slice(0, 3);
    Object.assign(player.pos, base);
    // 화면의 오른쪽에 세워 화살이 나는 길이 다 보이게 한다. 빗나가면 다시 쏜다
    const place = () => s.world.monsters.forEach((m, i) => { m.hp = 1e9; m.pos.x = player.pos.x + 4 + i * 0.7; m.pos.y = player.pos.y - 2.4 + i * 0.9; });
    place(); window.step(60);
    for (let k = 0; k < 2; k++) {
      let made = [];
      for (let t = 0; t < 8; t++) {
        player.attackCooldown = 0; window.drawn.length = 0; made = [];
        const update = s.world.update.bind(s.world);
        let fire = true;
        s.world.update = (dt, i) => { update(dt, { ...i, attack: fire }); fire = false; };
        const go = (n) => { for (let i = 0; i < n; i++) { place(); window.step(1); } };
        const hit = () => window.drawn.some((d) => d.key === 'bowRoyalHit');
        go(2); made.push(await window.shot());
        go(8); made.push(await window.shot());
        for (let i = 0; i < 40 && !hit(); i++) go(1);
        const landed = hit();
        go(2); made.push(await window.shot());
        go(5); made.push(await window.shot());
        delete s.world.update;
        go(60);
        if (landed) break;
      }
      out.shots.push(...made);
    }
    return out;
  });
  const { royal, plain, flame, close, auto } = r;
  const show = (c) => `쏘기 ${c.shots}, 금빛 화살 ${c.royal}, 그리기 전에 맞은 화살 ${c.instant}, 피해 ${c.damage}, 충격 ${c.hit}`;
  check('일반 공격마다 금빛 화살이 나가고 보통 화살은 나오지 않는다', royal.shots > 4 && royal.royal + royal.instant === royal.shots && royal.plainArrow === 0, show(royal));
  check('맞은 적마다 전용 충격이 나오고 보통 타격 빛은 겹치지 않는다', royal.hit === royal.damage && royal.damage > 4 && royal.plainHit === 0);
  check('코앞의 적을 맞혀도 전용 충격이 나온다', close.hit === close.damage && close.damage > 4 && close.plainHit === 0, show(close));
  check('한 번도 그려지지 않고 맞은 화살도 전용 충격을 낸다', r.skip.damage > r.skip.shown && r.skip.hit === r.skip.damage && r.skip.plainHit === 0, `그린 화살 ${r.skip.shown}, 피해 ${r.skip.damage}, 충격 ${r.skip.hit}`);
  const line = r.flight.map(([x, y, a]) => [x, y, a]), [x0, y0, a0] = line[0];
  const off = Math.max(...line.map(([x, y]) => Math.abs((x - x0) * Math.sin(a0) - (y - y0) * Math.cos(a0))));
  const steps = line.slice(1).map(([x, y], i) => Math.hypot(x - line[i][0], y - line[i][1]));
  check('화살이 겨눈 방향으로 곧게, 끊기지 않고 난다', line.length > 6 && off < 0.6 && steps.every((d) => d > 0) && line.every((l) => l[2] === a0), `${line.length}장면, 벗어난 정도 ${off.toFixed(2)}px`);
  check('자동사냥에서도 똑같이 나온다', auto.shots > 4 && auto.royal + auto.instant === auto.shots && auto.plainArrow === 0 && auto.hit === auto.damage && auto.damage > 4 && auto.plainHit === 0, `${show(auto)}, 보통 화살 ${auto.plainArrow}, 보통 타격 ${auto.plainHit}, 무공 ${auto.arts}`);
  check('다른 활에는 나오지 않고 전과 같은 화살이 나간다', [plain, flame].every((p) => p.royal === 0 && p.hit === 0 && p.plainHit === p.damage && p.plainArrow === p.shots && p.shots > 4));
  check('쏜 횟수가 기존 신화 활과 같다', royal.shots === plain.shots, `${royal.shots}번`);
  check('무공을 쓸 때는 무공의 이펙트만 나온다', Object.values(r.arts).every((a) => a.used === 'ok' && a.damage > 0 && a.royal === 0 && a.hit === 0), Object.entries(r.arts).map(([k, a]) => `${k} 피해 ${a.damage}`).join(', '));
  check('끝나면 이펙트와 화살의 기록이 남지 않는다', r.left.every((n) => n === 0), `남은 것 ${r.left.join('/')}, 가장 많을 때 ${royal.most}`);
  r.shots.forEach((src, i) => save(`taejo-attack-${i}`, src));
  r.autoShots.forEach((src, i) => save(`taejo-auto-${i}`, src));
}

if (phone || part === 'tablet') {
  const cdp = await context.newCDPSession(page);
  const measure = (id) => page.evaluate(async (id) => {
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
    const a = await measure('bow6'), b = await measure('taejoBow'), b2 = await measure('taejoBow'), a2 = await measure('bow6');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const cost = (x, y) => [pick([...x.costs, ...y.costs], 0.5), pick([...x.costs, ...y.costs], 0.95)];
    row[effects] = { plain: cost(a, a2), royal: cost(b, b2), layers: [a.total, b.total], most: [a.most, b.most], extra: [a, b].map((x) => x.bow - x.shots - x.damage - x.crit), all: [a, b].map((x) => x.total - x.bow), hit: b.hit, damage: b.damage, shots: b.shots, arrows: b.royal };
    const t = row[effects];
    console.log(`      ${effects.padEnd(6)} 기존 신화 활 ${t.plain.map((v) => v.toFixed(1)).join(' / ')}ms, 태조의 궁 ${t.royal.map((v) => v.toFixed(1)).join(' / ')}ms (가운데 / 느린 5%)  그린 겹 ${t.layers.join(' → ')}, 한때 ${t.most.join(' → ')}`);
  }
  check('한 장면을 만드는 시간이 1/30초를 넘지 않는다(4배 느린 처리 장치)', Object.values(row).every((t) => t.royal[1] < 33));
  check('이펙트 세기를 낮추면 그리는 겹이 준다', row.high.layers[1] > row.medium.layers[1] && row.medium.layers[1] > row.low.layers[1], [row.high, row.medium, row.low].map((t) => t.layers[1]).join(' → '));
  // 쏠 때마다 하나, 맞은 적마다 하나, 치명타에 하나 더
  check('간단히에서는 기존 활과 똑같은 수만 그린다', row.low.extra.every((n) => n === 0), `덧그린 것 ${row.low.extra.join(' / ')}, 활과 상관없는 것 ${row.low.all.join(' / ')}`);
  check('어느 세기에서나 금빛 화살과 충격은 나온다', Object.values(row).every((t) => t.hit === t.damage && t.hit > 0 && t.arrows > 0));
  await enter('medium');
  save(`taejo-${part}`, await page.evaluate(async () => {
    const s = window.__game.scene.getScene('Game');
    window.near(3, 5); s.world.player.facing = { x: 1, y: 0 }; s.world.player.attackCooldown = 0; window.drawn.length = 0;
    s.world.player.autoAttack = true;
    for (let i = 0; i < 90 && !window.drawn.some((d) => d.key === 'bowRoyalHit'); i++) { window.near(3, 5); window.step(1); }
    window.step(2);
    return window.shot();
  }));
}
await finish();
