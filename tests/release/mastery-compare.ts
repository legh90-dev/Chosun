/** mastery-compare.mjs가 운영 중인 코드와 지금 코드에 각각 넣어 돌린다. 두 판에 다 있는 것만 쓴다. */
import { RECOMMENDED } from '../../src/data/attributes';
import { createZoneMap } from '../../src/data/gameMap';
import { SKILLS, atMastery, skillsOf, type SkillId } from '../../src/data/skills';
import { cleanGrowth, growthOf, leastSeconds, loadGrowth } from '../../src/online/growth';
import { snapshot } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import { skillLines } from '../../src/ui/menu/describe';
import { hero } from './simulate';

declare const process: { env: Record<string, string | undefined> };
type Kind = 'archer' | 'swordsman';
interface Known { c: Kind; l: number; s: Record<string, number | [number, number, number, number]>; a: (string | null)[]; p: (string | null)[] }
/** 지어낸 무공 기록. 실제 이용자의 기록은 쓰지 않는다. 다 익힌 것, 섞인 것, 갓 시작한 것을 고루 넣었다. 무형검은 [숙련도, 사용, 명중, 수련] */
const ALL = (ids: string[], v: number) => Object.fromEntries(ids.map((i) => [i, v]));
export const SAMPLES: Known[] = [
  { c: 'archer', l: 600, s: ALL(['arhat', 'volley', 'insight', 'skyStep', 'calmMind', 'fullMoon', 'heavyShot', 'swiftHand', 'armorBreak', 'waterGuard'], 100), a: ['heavyShot', 'volley', 'fullMoon'], p: ['insight', 'arhat', 'armorBreak'] },
  { c: 'archer', l: 250, s: { ...ALL(['heavyShot', 'volley', 'insight'], 70), waterGuard: 45, calmMind: 30, skyStep: 10 }, a: ['heavyShot', 'waterGuard', 'calmMind'], p: ['insight', null, null] },
  { c: 'swordsman', l: 200, s: { flash: 90, chainBlade: 80, crescent: 60, ironWall: 50, swordAura: 40, muhyeong: [0, 1000, 900, 950] }, a: ['muhyeong', 'flash', 'crescent'], p: ['ironWall', 'swordAura', null] },
  { c: 'swordsman', l: 90, s: { flash: 35, chainBlade: 25, swordAura: 12.5 }, a: ['flash', 'chainBlade', null], p: ['swordAura', null, null] },
  { c: 'archer', l: 20, s: { heavyShot: 5 }, a: ['heavyShot', null, null], p: [null, null, null] },
  { c: 'archer', l: 1, s: { heavyShot: 0 }, a: ['heavyShot', null, null], p: [null, null, null] },
];

function make({ c, l, s, a, p }: Known, seed: number, art = 0): World {
  const w = hero(c, l, RECOMMENDED[c], seed);
  const { player } = w;
  const { skills } = player;
  for (const id of skillsOf(c)) {
    const v = s[id];
    const [mastery, uses, hits, drill] = Array.isArray(v) ? v : [v ?? 0, 0, 0, 0];
    Object.assign(skills.states[id], { isLearned: v !== undefined, mastery, uses, hits, drill, ...(art ? { art } : {}) });
  }
  a.forEach((id, i) => (skills.slots[i] = id as SkillId | null));
  p.forEach((id, i) => (skills.passiveSlots[i] = id as SkillId | null));
  player.refreshStats();
  player.hp = player.maxHp;
  player.mp = player.stats.maxMp;
  return w;
}
/** 자동사냥으로 준 피해와 일어난 일. log는 처음부터 끝까지의 피해를 차례대로 이은 것이다 */
function hunt(w: World, sec: number) {
  let [dealt, kills, log, skillUses] = [0, 0, 0, 0];
  w.toggleAutoHunt();
  w.player.gainExp = () => 0;
  for (let t = 0; t < sec; t += 1 / 30) {
    w.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
    for (const e of w.drainEvents()) {
      if (e.type === 'damage') { log = (log * 31 + e.amount + (e.target === 'player' ? 7 : 0)) % 1e9; if (e.target !== 'player') dealt += e.amount; }
      if (e.type === 'monsterDeath') kills++;
      if (e.type === 'skillUsed') skillUses++;
    }
    if (!w.player.alive) { w.revivePlayer(); if (!w.autoHunt.enabled) w.toggleAutoHunt(); }
  }
  const { skills } = w.player;
  return { dealt, kills, log, skillUses, skills: skillsOf(w.player.classId).map((id) => { const { isLearned, mastery, uses, hits, drill } = skills.states[id]; return [id, isLearned, mastery, uses, hits, drill]; }) };
}
function boss(w: World) {
  w.monsters = [];
  w.summonBoss(w.zone!.midBoss.type, true);
  w.autoHunt.config.bossRetreat = false;
  w.toggleAutoHunt();
  const b = w.bosses!.active!;
  let t = 0;
  for (; t < 240 && b.alive && w.player.alive; t += 1 / 30) {
    w.monsters = w.monsters.filter((m) => m === b);
    w.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
    w.drainEvents();
  }
  return b.alive ? null : Math.round(t * 10) / 10;
}

if (process.env.COMPARE === 'balance') {
  const per = (f: (seed: number) => number) => [1, 2, 3].reduce((n, seed) => n + f(seed), 0) / 3;
  const FULL: Known[] = [
    ...[60, 150, 300, 600].map((l): Known => ({ c: 'archer', l, s: SAMPLES[0].s, a: ['fullMoon', 'volley', 'heavyShot'], p: ['armorBreak', 'arhat', 'swiftHand'] })),
    ...[60, 150, 300, 600].map((l): Known => ({ c: 'swordsman', l, s: { ...ALL(['flash', 'chainBlade', 'crescent', 'ironWall', 'swordAura'], 100), muhyeong: [0, 0, 0, 0] }, a: ['flash', 'chainBlade', 'crescent'], p: ['ironWall', 'swordAura', null] })),
    { c: 'swordsman', l: 300, s: { ...ALL(['flash', 'chainBlade', 'crescent', 'ironWall', 'swordAura'], 100), muhyeong: [0, 0, 0, 0] }, a: ['muhyeong', 'chainBlade', 'crescent'], p: ['ironWall', 'swordAura', null] },
  ];
  const out = FULL.map((k) => ({ who: `${k.c} ${k.l}${k.a[0] === 'muhyeong' ? ' 무형검' : ''}`, rows: [0, 1500, 68_700, 1_092_700].map((art) => ({ art, dealt: Math.round(per((seed) => hunt(make(k, seed, art), 60).dealt)), kills: Math.round(per((seed) => hunt(make(k, seed, art), 60).kills) * 10) / 10, boss: [1, 2, 3].map((seed) => boss(make(k, seed, art))) })) }));
  console.log(JSON.stringify(out));
} else {
  const grid = (['archer', 'swordsman'] as const).flatMap((c) => skillsOf(c).flatMap((id) => [0, 12.5, 25, 50, 75, 100].map((m) => {
    const w = new World(createZoneMap('forest'), () => 0.5, () => 1, { classId: c });
    const s = w.player.skills;
    Object.assign(s.states[id], { isLearned: true, mastery: m });
    return [id, m, s.damageRate(id), atMastery([SKILLS[id].baseDamage, SKILLS[id].masterDamage], m), skillLines(id, m), SKILLS[id].cooldown, SKILLS[id].mpCost, SKILLS[id].range, JSON.stringify(SKILLS[id].effect)];
  })));
  const muhyeong = [0, 250, 499, 500, 2000, 6000, 15_000, 75_000, 195_000, 375_000, 615_000, 949_999, 950_000].map((drill) => {
    const w = new World(createZoneMap('forest'), () => 0.5, () => 1, { classId: 'swordsman' });
    Object.assign(w.player.skills.states.muhyeong, { isLearned: true, drill, uses: drill });
    return [drill, w.player.skills.masteryLevel('muhyeong'), w.player.skills.damageRate('muhyeong')];
  });
  const people = SAMPLES.map((k) => {
    const w = make(k, 1);
    const state = cleanGrowth(JSON.parse(JSON.stringify(snapshot(w))));
    const into = hero(k.c, 1, RECOMMENDED[k.c], 1);
    loadGrowth(into, state);
    return { stats: w.player.stats, least: leastSeconds(w.player, 'imugi') > 0, saved: JSON.stringify(snapshot(w)), again: JSON.stringify(growthOf(into, w.zone!.id)), hunts: [1, 2].map((seed) => hunt(make(k, seed), 60)), boss: boss(make(k, 3)) };
  });
  console.log(JSON.stringify({ grid, muhyeong, people }));
}
