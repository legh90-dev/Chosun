/**
 * 게임 규칙(World)을 화면 없이 그대로 돌려 성장 시간과 전투 균형을 잰다.
 *   npm run balance -- exp [archer|swordsman]     레벨마다의 사냥 속도와 1~1,000레벨의 성장 시간
 *   npm run balance -- builds <직업> <레벨,레벨>   투자 방식 비교
 *   npm run balance -- boss <직업> <레벨,레벨>     준보스, 보스와 일대일
 *   npm run balance -- farm <직업> <레벨,레벨>     사냥터를 바꾸어 가며 잰 시간당 경험치
 *   npm run balance -- climb <직업> <시작,끝>     실제로 경험치를 쌓아 레벨을 올리는 데 걸리는 시간
 * 장비는 그 레벨에 낄 수 있는 희귀 등급, 무공 숙련도는 레벨에 맞춘 값, 자동 물약은 HP와 MP 모두 켠 상태로 본다.
 */
import { RECOMMENDED, earnedPoints, noAttributes, recommend, type AttributeKey, type Attributes } from '../../src/data/attributes';
import type { ClassId } from '../../src/data/classes';
import { createZoneMap } from '../../src/data/gameMap';
import { EQUIP_SLOTS, ITEMS, itemDef, itemFor, usableBy, type Grade } from '../../src/data/items';
import { MAX_LEVEL, expToNext, toOldLevel } from '../../src/data/levels';
import { SKILLS, type SkillId } from '../../src/data/skills';
import { ZONES, recommendedZone, tooEasy, type ZoneId } from '../../src/data/zones';
import { useItem } from '../../src/systems/actions';
import { World } from '../../src/systems/World';

declare const process: { argv: string[] };
const STEP = 1 / 30;
const LOADOUT: Partial<Record<ClassId, { active: SkillId[]; passive: SkillId[] }>> = {
  archer: { active: ['heavyShot', 'volley', 'fullMoon'], passive: ['insight', 'swiftHand', 'arhat'] },
  swordsman: { active: ['flash', 'chainBlade', 'crescent'], passive: ['ironWall', 'swordAura'] },
};
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** 투자 방식. weight는 스텟마다의 비율 */
const only = (k: AttributeKey) => ({ ...noAttributes(), [k]: 1 });
export function buildsFor(classId: ClassId): Record<string, Attributes> {
  const [main, sub] = classId === 'archer' ? (['agi', 'str'] as const) : (['str', 'agi'] as const);
  return {
    무투자: noAttributes(), 추천: { ...RECOMMENDED[classId] },
    공격형: { ...noAttributes(), [main]: 35, [sub]: 20, kill: 25, qi: 20 }, 방어형: { ...noAttributes(), [main]: 30, vit: 40, wis: 30 },
    균등: { str: 1, agi: 1, qi: 1, wis: 1, kill: 1, vit: 1 },
    '힘만': only('str'), '민첩성만': only('agi'), '기만': only('qi'), '지만': only('wis'), '살기만': only('kill'), '체력만': only('vit'),
  };
}
function invest(classId: ClassId, level: number, weight: Attributes): Attributes {
  const total = Object.values(weight).reduce((a, b) => a + b, 0);
  if (total === 0) return noAttributes();
  if (weight === RECOMMENDED[classId]) return recommend(classId, earnedPoints(level));
  return Object.fromEntries(Object.entries(weight).map(([k, w]) => [k, Math.floor((earnedPoints(level) * w) / total)])) as Attributes;
}

export function hero(classId: ClassId, level: number, weight: Attributes, seed: number, grade: Grade = 'rare', zone?: ZoneId): World {
  const world = new World(createZoneMap('forest'), seeded(seed), () => 1.7e12, { classId });
  const { player } = world;
  player.level = level;
  const grades: Grade[] = ['common', 'uncommon', grade];
  for (const slot of EQUIP_SLOTS) {
    const best = [...ITEMS.values()]
      .filter((i) => i.type === 'equipment' && i.slot === slot && !i.unique && usableBy(i, 'archer') && i.level <= level && grades.includes(i.grade))
      .sort((a, b) => b.price - a.price)[0];
    if (!best) continue;
    player.inventory.add(itemFor(best.id, classId));
    useItem(player, player.inventory.items.at(-1)!.uid);
  }
  for (const list of Object.values(LOADOUT[classId]!)) {
    list.forEach((id, i) => {
      if (SKILLS[id].unlockCondition.level > level) return;
      player.skills.learn(id);
      player.skills.states[id].mastery = Math.min(100, toOldLevel(level) * 1.2);
      player.skills.equip(id, i);
    });
  }
  player.attributes = invest(classId, level, weight);
  player.inventory.add('hpPotion', 999);
  player.inventory.add('mpPotion', 999);
  world.potions.toggle('hp');
  world.potions.toggle('mp');
  player.refreshStats();
  player.hp = player.maxHp;
  player.mp = player.stats.maxMp;
  world.startIn(zone ?? recommendedZone(level).id);
  return world;
}

export interface HuntResult { kills: number; exp: number; hurt: number; deaths: number; hp: number; mp: number; gold: number; cost: number }
/** 자동사냥 결과. 모두 1분에 대한 값이고, deaths만 한 시간에 대한 값이다. hurt는 최대 HP에 대한 %다 */
export function hunt(classId: ClassId, level: number, weight: Attributes, { sec = 120, seeds = [1, 2, 3], grade = 'rare' as Grade, zone = undefined as ZoneId | undefined } = {}): HuntResult {
  const sum: HuntResult = { kills: 0, exp: 0, hurt: 0, deaths: 0, hp: 0, mp: 0, gold: 0, cost: 0 };
  for (const seed of seeds) {
    const world = hero(classId, level, weight, seed, grade, zone);
    const { player } = world;
    // 재는 동안 레벨이 오르지 않게 하고 들어온 경험치만 센다.
    player.gainExp = (amount) => {
      sum.exp += amount;
      return 0;
    };
    world.toggleAutoHunt();
    for (let t = 0; t < sec; t += STEP) {
      world.update(STEP, { move: { x: 0, y: 0 }, attack: false, skill: false });
      for (const e of world.drainEvents()) {
        if (e.type === 'monsterDeath') sum.kills++;
        else if (e.type === 'damage' && e.target === 'player') sum.hurt += (e.amount / player.maxHp) * 100;
        else if (e.type === 'poisonTick') sum.hurt += (e.amount / player.maxHp) * 100;
        else if (e.type === 'playerDeath') sum.deaths += 60;
        else if (e.type === 'pickup' && e.kind === 'gold') sum.gold += e.amount;
        else if (e.type === 'potion') {
          sum[e.stat]++;
          sum.cost += itemDef(e.itemId).price;
        }
      }
      if (player.alive) continue;
      world.revivePlayer();
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
    }
  }
  const minutes = (sec * seeds.length) / 60;
  return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / minutes])) as unknown as HuntResult;
}

/** 보스를 불러 자동으로 싸우게 한다. 쓰러뜨리기까지의 시간과 이긴 비율 */
export function duel(classId: ClassId, level: number, weight: Attributes, rank: 'midBoss' | 'lord', { seeds = [1, 2, 3, 4], grade = 'rare' as Grade, limit = 240 } = {}): { win: number; sec: number; potions: number } {
  let [win, time, potions] = [0, 0, 0];
  for (const seed of seeds) {
    const world = hero(classId, level, weight, seed, grade);
    world.monsters = [];
    world.summonBoss(world.zone![rank].type, true);
    world.autoHunt.config.bossRetreat = false;
    world.toggleAutoHunt();
    const boss = world.bosses!.active!;
    let t = 0;
    for (; t < limit && boss.alive && world.player.alive; t += STEP) {
      world.monsters = world.monsters.filter((m) => m === boss);
      world.update(STEP, { move: { x: 0, y: 0 }, attack: false, skill: false });
      potions += world.drainEvents().filter((e) => e.type === 'potion').length;
    }
    if (boss.alive) continue;
    win++;
    time += t;
  }
  return { win: win / seeds.length, sec: win ? time / win : NaN, potions: potions / seeds.length };
}

const f = (n: number, d = 1) => n.toFixed(d);
const show = (...cells: (string | number)[]) => console.log(cells.join('\t'));
const MARKS = [1, 10, 25, 50, 75, 99, 130, 180, 230, 280, 330, 380, 430, 480, 530, 580, 630, 680, 730, 780, 830, 880, 930, 985];

function main([mode, who = 'archer', levels = '300,955']: string[]): void {
  const classId = who as ClassId;
  const list = levels.split(',').map(Number);
  if (mode === 'exp') {
    show('레벨', '처치/분', '경험치/분', '피해%/분', '사망/시간', 'HP물약/분', 'MP물약/분', '골드/분', '물약값/분');
    const rate = MARKS.map((level): [number, number] => {
      const r = hunt(classId, level, RECOMMENDED[classId]);
      show(level, f(r.kills), f(r.exp, 0), f(r.hurt, 0), f(r.deaths), f(r.hp), f(r.mp), f(r.gold, 0), f(r.cost, 0));
      return [level, r.exp];
    });
    let total = 0;
    for (let zone = 0; zone < 10; zone++) {
      let minutes = 0;
      for (let level = zone * 100 + 1; level <= Math.min(MAX_LEVEL - 1, zone * 100 + 100); level++) {
        const i = Math.max(1, rate.findIndex(([l]) => l >= level) === -1 ? rate.length - 1 : rate.findIndex(([l]) => l >= level));
        const [[l0, r0], [l1, r1]] = [rate[i - 1], rate[i]];
        // 경험치는 레벨의 제곱에 가깝게 늘므로 로그로 잇는다.
        minutes += expToNext(level) / Math.exp(Math.log(r0) + ((Math.log(r1) - Math.log(r0)) * (Math.min(level, l1) - l0)) / (l1 - l0));
      }
      total += minutes / 60;
      show(`${zone * 100 + 1}~${zone * 100 + 100}`, `${f(minutes / 60)}시간`, `누적 ${f(total)}`);
    }
  } else if (mode === 'builds') {
    show('레벨', '투자', '처치/분', '피해%/분', '사망/시간', 'HP물약/분');
    for (const level of list) {
      for (const [name, weight] of Object.entries(buildsFor(classId))) {
        const r = hunt(classId, level, weight, { seeds: [1, 2, 3, 4] });
        show(level, name, f(r.kills), f(r.hurt, 0), f(r.deaths), f(r.hp));
      }
    }
  } else if (mode === 'boss') {
    show('레벨', '투자', '준보스 승률', '초', '물약', '보스 승률', '초', '물약');
    for (const level of list) {
      for (const [name, weight] of Object.entries(buildsFor(classId)).slice(0, 6)) {
        const [a, b] = [duel(classId, level, weight, 'midBoss'), duel(classId, level, weight, 'lord')];
        show(level, name, f(a.win * 100, 0), f(a.sec), f(a.potions), f(b.win * 100, 0), f(b.sec), f(b.potions));
      }
    }
  } else if (mode === 'farm') {
    show('레벨', '사냥터', '처치/분', '경험치/시간', '사망/시간', '너무 쉬움', '다음 레벨까지(분)');
    for (const level of list) for (const zone of ZONES) {
      const r = hunt(classId, level, RECOMMENDED[classId], { zone: zone.id });
      show(level, zone.id, f(r.kills), f(r.exp * 60, 0), f(r.deaths), tooEasy(zone, level) ? '예' : '', r.exp ? f(expToNext(level) / r.exp) : '-');
    }
  } else if (mode === 'climb') {
    // 경험치를 실제로 쌓아 레벨을 올린다. 열 레벨마다 그 레벨의 장비와 투자로 갈아입힌다.
    const [from, to] = list;
    let [level, exp, sec, deaths] = [from, 0, 0, 0];
    while (level < to) {
      const world = hero(classId, level, RECOMMENDED[classId], level);
      const { player } = world;
      player.exp = exp;
      world.toggleAutoHunt();
      const until = Math.min(to, level + 10);
      for (; player.level < until; sec += STEP) {
        world.update(STEP, { move: { x: 0, y: 0 }, attack: false, skill: false });
        world.drainEvents();
        if (player.alive) continue;
        deaths++;
        world.revivePlayer();
        if (!world.autoHunt.enabled) world.toggleAutoHunt();
      }
      [level, exp] = [player.level, player.exp];
    }
    show(classId, `${from}~${to}`, `${f(sec / 3600, 2)}시간`, `사망 ${deaths}`);
  } else throw new Error('exp, builds, boss, farm, climb 가운데 하나를 고르세요');
}
if (process.argv[2]) main(process.argv.slice(2));
