import { describe, expect, it } from 'vitest';
import { createZoneMap, type GameMap } from '../../src/data/gameMap';
import { BAG_SIZE, EQUIP_SLOTS, ITEMS, itemDef, sellPrice, usableBy, type EquipmentItem } from '../../src/data/items';
import { DROPS } from '../../src/data/loot';
import type { MonsterType } from '../../src/data/monsters';
import { statsForLevel } from '../../src/data/player';
import { FIXED_GOODS, RANDOM_GOODS, fixedGoods, randomPool, type ShopTab } from '../../src/data/shop';
import { MASTERY_LEVELS, SKILLS, SKILL_IDS, masteryLevel, skillsOf, type SkillId } from '../../src/data/skills';
import { combatPower } from '../../src/data/stats';
import { equipmentStats } from '../../src/characters/Inventory';
import { takeOff, toggleSkill, useItem } from '../../src/systems/actions';
import { CollisionMap } from '../../src/systems/CollisionMap';
import { dist, seededRandom, type Vec2 } from '../../src/systems/math';
import { BROKEN_KEY, MemoryStorage, Roster, SaveGame, charKey } from '../../src/systems/roster';
import { convertLevel, SAVE_VERSION, restore, snapshot } from '../../src/systems/save';
import type { Offer } from '../../src/systems/Shop';
import { expToNext } from '../../src/data/levels';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const START = { x: 30.5, y: 30.5 };
let clock = 1_000_000;

function make(spawns: [MonsterType, number, number][] = [], rand: () => number = () => 0.5, prepare?: (c: CollisionMap) => void): World {
  const collision = new CollisionMap(60, 60);
  prepare?.(collision);
  const map: GameMap = {
    size: 60, ground: [], props: [], decor: [], playerStart: START, collision,
    spawns: spawns.map(([type, dx, dy]) => ({ type, pos: { x: START.x + dx, y: START.y + dy } })),
  };
  const w = new World(map, rand, () => clock);
  w.player.autoAttack = false;
  return w;
}
function run(w: World, seconds: number, intent: PlayerIntent = IDLE): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    w.update(1 / 60, intent);
    events.push(...w.drainEvents());
  }
  return events;
}
/** 무공을 익히고 0번 칸에 장착한다 */
function give(w: World, id: SkillId, slot = 0, mastery = 0): void {
  w.player.skills.learn(id);
  w.player.skills.states[id].mastery = mastery;
  expect(w.player.skills.equip(id, slot)).toBe(true);
}
const press = (w: World, slot = 0): WorldEvent[] => {
  w.update(1 / 60, { ...IDLE, slot });
  return w.drainEvents();
};
const failure = (events: WorldEvent[]) => events.flatMap((e) => (e.type === 'skillFailed' ? [e.reason] : []));
const uidOf = (w: World, itemId: string) => w.player.inventory.items.find((i) => i.itemId === itemId)!.uid;
const freeze = (w: World) => w.monsters.forEach((m) => { m.hp = 1e6; m.update = () => undefined; });

describe('데이터', () => {
  it('궁수의 액티브 6종과 패시브 4종, 장비 칸 8개가 있고 모든 표가 실제 아이템을 가리킨다', () => {
    expect(skillsOf('archer').map((id) => SKILLS[id].skillName)).toEqual(['이격필살', '연환격', '수벽', '만월경', '비천보', '도심경', '심안', '나한기공', '속사결', '파갑공']);
    expect(EQUIP_SLOTS).toHaveLength(8);
    const used = [
      ...Object.values(FIXED_GOODS).flat(), ...Object.values(RANDOM_GOODS.pool).flat().map((p) => p.item), ...Object.values(DROPS).flatMap((d) => d.items.map((l) => l.item)),
    ];
    for (const id of used) expect(ITEMS.has(id), id).toBe(true);
    for (const slot of EQUIP_SLOTS) expect([...ITEMS.values()].some((i) => i.type === 'equipment' && i.slot === slot)).toBe(true);
  });

  it('모든 비법서를 상점이나 몬스터에게서 얻을 수 있고, 되팔아 이득을 볼 수 없다', () => {
    const sources = [...FIXED_GOODS.book, ...RANDOM_GOODS.pool.book.map((p) => p.item), ...Object.values(DROPS).flatMap((d) => d.items.map((l) => l.item))];
    for (const id of skillsOf('archer')) expect(sources).toContain(`book_${id}`);
    const forSword = [...fixedGoods('book', 'swordsman'), ...randomPool('book', 'swordsman').map((p) => p.item)];
    for (const id of skillsOf('swordsman')) expect(forSword).toContain(`book_${id}`);
    expect(forSword.every((id) => usableBy(itemDef(id), 'swordsman'))).toBe(true);
    for (const def of ITEMS.values()) expect(sellPrice(def)).toBeLessThan(def.price * RANDOM_GOODS.priceRate[0]);
  });
});

describe('무공 습득과 장착', () => {
  it('비법서를 쓰면 익히고 책은 사라지며, 같은 책을 또 쓰면 책이 남는다', () => {
    const w = make();
    const { inventory, skills } = w.player;
    inventory.add('book_heavyShot', 2);
    expect(useItem(w.player, uidOf(w, 'book_heavyShot'))).toBe('ok');
    expect(skills.states.heavyShot.isLearned).toBe(true);
    expect(inventory.countOf('book_heavyShot')).toBe(1);
    skills.states.heavyShot.mastery = 30;
    expect(useItem(w.player, uidOf(w, 'book_heavyShot'))).toBe('learned');
    expect(inventory.countOf('book_heavyShot')).toBe(1);
    expect(skills.states.heavyShot.mastery).toBe(30);
  });

  it('레벨이 모자라면 비법서를 쓸 수 없다', () => {
    const w = make();
    w.player.inventory.add('book_arhat');
    expect(useItem(w.player, uidOf(w, 'book_arhat'))).toBe('level');
    w.player.level = 41;
    expect(useItem(w.player, uidOf(w, 'book_arhat'))).toBe('ok');
  });

  it('익히지 않은 무공과 이미 장착한 무공은 거절하고, 칸은 세 개뿐이며, 교체와 해제가 된다', () => {
    const { skills } = make().player;
    expect(skills.equip('volley', 0)).toBe(false);
    for (const id of SKILL_IDS) skills.learn(id);
    expect(skills.equip('volley', 0)).toBe(true);
    expect(skills.equip('volley', 1)).toBe(false);
    expect(skills.equip('fullMoon', 1)).toBe(true);
    expect(skills.equip('skyStep', 2)).toBe(true);
    expect(skills.equip('calmMind', 3)).toBe(false);
    expect(skills.equip('calmMind', 1)).toBe(true);
    // 패시브는 액티브 칸을 차지하지 않는다.
    for (const [i, id] of (['insight', 'arhat', 'swiftHand'] as const).entries()) expect(skills.equip(id, i)).toBe(true);
    expect(skills.equip('insight', 2)).toBe(false);
    expect(skills.slots).toEqual(['volley', 'calmMind', 'skyStep']);
    expect(skills.passiveSlots).toEqual(['insight', 'arhat', 'swiftHand']);
    expect(skills.unequip('volley')).toBe(true);
    expect(skills.unequip('volley')).toBe(false);
    expect(skills.slots).toEqual([null, 'calmMind', 'skyStep']);
  });
});

describe('무공 사용', () => {
  it('빈 칸, MP 부족, 쿨타임이면 실패하고 MP와 숙련도가 그대로다', () => {
    const w = make();
    expect(failure(press(w))).toEqual(['empty']);
    give(w, 'heavyShot');
    w.player.mp = 5;
    expect(failure(press(w))).toEqual(['mp']);
    expect(w.player.skills.states.heavyShot).toMatchObject({ mastery: 0, cooldownLeft: 0 });
    w.player.mp = 40;
    expect(failure(press(w))).toEqual([]);
    const { mastery } = w.player.skills.states.heavyShot;
    expect(mastery).toBeGreaterThan(0);
    const { mp } = w.player;
    run(w, 1);
    expect(failure(press(w))).toEqual(['cooldown']);
    expect(w.player.mp).toBeGreaterThanOrEqual(mp);
    expect(w.player.skills.states.heavyShot.mastery).toBe(mastery);
    run(w, SKILLS.heavyShot.cooldown);
    expect(failure(press(w))).toEqual([]);
  });

  it('칸을 뺐다 다시 끼워도 쿨타임은 이어진다', () => {
    const w = make();
    give(w, 'heavyShot');
    press(w);
    w.player.skills.unequip('heavyShot');
    w.player.skills.equip('heavyShot', 1);
    run(w, 1);
    expect(failure(press(w, 1))).toEqual(['cooldown']);
  });

  const hits = (w: World) => w.monsters.filter((m) => m.hitSerial > 0).length;

  it('이격필살은 숙련도가 오르면 더 세지고 더 많은 적을 꿰뚫는다', () => {
    const shoot = (mastery: number) => {
      const w = make([['goat', 2, 0], ['goat', 3, 0], ['goat', 4, 0], ['goat', 5, 0], ['goat', 6, 0]]);
      freeze(w);
      give(w, 'heavyShot', 0, mastery);
      const events = [...press(w), ...run(w, 1)];
      const damage = events.find((e) => e.type === 'damage');
      return { count: hits(w), amount: damage?.type === 'damage' ? damage.amount : 0 };
    };
    expect(shoot(0).count).toBe(1);
    expect(shoot(100).count).toBe(4);
    expect(shoot(100).amount).toBeGreaterThan(shoot(0).amount * 1.3);
  });

  it('연환격은 화살을 이어 쏘고 숙련도에 따라 발수가 는다', () => {
    const count = (mastery: number) => {
      const w = make([['dokkaebi', 3, 0]]);
      freeze(w);
      give(w, 'volley', 0, mastery);
      press(w);
      run(w, 2);
      return w.monsters[0].hitSerial;
    };
    expect(count(0)).toBe(4);
    expect(count(100)).toBe(7);
  });

  it('만월경은 주위의 적을 정해진 수까지 치고, 숙련도에 따라 넓어진다', () => {
    const ring: [MonsterType, number, number][] = Array.from({ length: 12 }, (_, i) => ['dokkaebi', Math.cos(i / 2) * 2.5, Math.sin(i / 2) * 2.5]);
    const use = (spawns: [MonsterType, number, number][], mastery: number) => {
      const w = make(spawns);
      freeze(w);
      give(w, 'fullMoon', 0, mastery);
      press(w);
      return hits(w);
    };
    expect(use(ring, 0)).toBe(5);
    expect(use(ring, 100)).toBe(10);
    expect(use([['dokkaebi', 4, 0]], 0)).toBe(0);
    expect(use([['dokkaebi', 4, 0]], 100)).toBe(1);
  });

  it('패시브는 장착한 동안만 능력치를 올리고, 빼면 정확히 되돌리며, 숙련도에 따라 커진다', () => {
    const rules = [['insight', ['accuracy', 'critChance']], ['arhat', ['attack', 'defense']], ['swiftHand', ['attackSpeed']], ['armorBreak', ['penetration']]] as const;
    for (const [id, keys] of rules) {
      const w = make();
      w.player.level = 91;
      w.player.refreshStats();
      const before = { ...w.player.stats };
      w.player.skills.learn(id);
      expect(toggleSkill(w.player, id)).toBe('ok');
      for (const k of keys) expect(w.player.stats[k]).toBeGreaterThan(before[k]);
      expect(press(w)).toEqual([expect.objectContaining({ type: 'skillFailed' })]);
      const weak = w.player.stats[keys[0]];
      run(w, 30);
      expect(w.player.stats[keys[0]]).toBe(weak);
      w.player.skills.states[id].mastery = 100;
      w.player.refreshStats();
      expect(w.player.stats[keys[0]]).toBeGreaterThan(weak);
      expect(toggleSkill(w.player, id)).toBe('ok');
      expect(w.player.stats).toEqual(before);
      for (let i = 0; i < 20; i++) toggleSkill(w.player, id);
      expect(w.player.stats).toEqual(before);
    }
  });

  it('패시브의 숙련은 장착한 채 조건이 일어날 때만, 정해진 간격으로 오른다', () => {
    const w = make([['dokkaebi', 3, 0]], () => 0.01);
    freeze(w);
    for (const id of ['insight', 'swiftHand', 'armorBreak', 'arhat'] as const) w.player.skills.learn(id);
    w.player.level = 191;
    w.player.refreshStats();
    run(w, 5, { ...IDLE, attack: true });
    for (const id of SKILL_IDS) expect(w.player.skills.states[id].mastery).toBe(0);
    for (const id of ['insight', 'swiftHand', 'arhat'] as const) toggleSkill(w.player, id);
    run(w, 10, { ...IDLE, attack: true });
    const { states } = w.player.skills;
    expect(states.insight.mastery).toBeGreaterThan(0.08 * 3);
    expect(states.insight.mastery).toBeLessThanOrEqual(0.08 * 7);
    expect(states.swiftHand.mastery).toBeGreaterThan(0);
    expect(states.arhat.mastery).toBe(0);
    expect(states.armorBreak.mastery).toBe(0);
  });

  it('심안은 회피하는 적에게 빗나가지 않게 한다', () => {
    const w = make([['wraith', 3, 0]], () => 0.95);
    freeze(w);
    w.player.stats = { ...w.player.stats, critChance: 0 };
    expect(run(w, 1, { ...IDLE, attack: true }).some((e) => e.type === 'miss')).toBe(true);
    expect(w.monsters[0].hitSerial).toBe(0);
    w.player.skills.learn('insight');
    w.player.skills.states.insight.mastery = 100;
    toggleSkill(w.player, 'insight');
    run(w, 1, { ...IDLE, attack: true });
    expect(w.monsters[0].hitSerial).toBeGreaterThan(0);
  });

  it('수벽은 정해진 양의 피해를 대신 받고 사라지며, 숙련도에 따라 커진다', () => {
    const w = make([['dokkaebi', 1, 0]]);
    give(w, 'waterGuard');
    press(w);
    expect(w.player.shield?.amount).toBe(20);
    const events = run(w, 6);
    expect(events.some((e) => e.type === 'absorb')).toBe(true);
    const lost = events.reduce((n, e) => n + (e.type === 'damage' && e.target === 'player' ? e.amount : 0), 0);
    const absorbed = events.reduce((n, e) => n + (e.type === 'absorb' ? e.amount : 0), 0);
    expect(absorbed).toBe(20);
    expect(lost).toBeGreaterThan(0);
    const strong = make();
    give(strong, 'waterGuard', 0, 100);
    press(strong);
    expect(strong.player.shield?.amount).toBe(45);
    run(strong, 11);
    expect(strong.player.shield).toBeNull();
  });

  it('비천보는 적에게서 멀어지고, 그동안 맞지 않으며, 숙련도에 따라 멀리 간다', () => {
    const jump = (mastery: number) => {
      const w = make([['dokkaebi', 1, 0]]);
      freeze(w);
      give(w, 'skyStep', 0, mastery);
      press(w);
      expect(w.player.vulnerable).toBe(false);
      run(w, 0.3);
      expect(w.player.pos.x).toBeLessThan(START.x);
      return dist(w.player.pos, START);
    };
    expect(jump(0)).toBeCloseTo(3, 1);
    expect(jump(100)).toBeCloseTo(4.5, 1);
  });

  it('비천보는 벽을 뚫지 않는다', () => {
    const wall = (c: CollisionMap) => {
      for (let y = 0; y < 60; y++) c.set(28, y, { shape: 'box', blocksShots: true } as never);
    };
    const w = make([['dokkaebi', 1, 0]], undefined, wall);
    freeze(w);
    give(w, 'skyStep', 0, 100);
    press(w);
    run(w, 0.4);
    expect(w.player.pos.x).toBeGreaterThan(29);
  });

  it('도심경은 더 모자란 쪽을 채우고, 둘 다 가득하면 쓰지 않는다', () => {
    const w = make();
    give(w, 'calmMind');
    expect(failure(press(w))).toEqual(['useless']);
    w.player.hp = 20;
    press(w);
    expect(w.player.hp).toBeGreaterThan(41);
    w.player.skills.states.calmMind.cooldownLeft = 0;
    run(w, 0.5);
    w.player.hp = w.player.maxHp;
    w.player.mp = 6;
    press(w);
    expect(w.player.mp).toBeCloseTo(14, 0);
  });
});

describe('숙련도', () => {
  it('쓰기만 하면 기본, 맞히면 추가, 여러 명이면 상한까지 더 오른다', () => {
    const gain = (n: number) => {
      const w = make(Array.from({ length: n }, (_, i): [MonsterType, number, number] => ['dokkaebi', Math.cos(i) * 2, Math.sin(i) * 2]));
      freeze(w);
      give(w, 'fullMoon', 0, 50);
      press(w);
      return Math.round((w.player.skills.states.fullMoon.mastery - 50) * 100) / 100;
    };
    const { use, hit, extra, extraMax } = SKILLS.fullMoon.training;
    expect(gain(0)).toBe(use);
    expect(gain(1)).toBeCloseTo(use + hit);
    expect(gain(2)).toBeCloseTo(use + hit + extra);
    expect(gain(8)).toBeCloseTo(use + hit + extraMax);
  });

  it('무공마다 따로 오르고, 같은 적을 여러 번 맞혀도 한 번만 센다', () => {
    const w = make([['dokkaebi', 3, 0]]);
    freeze(w);
    give(w, 'volley');
    give(w, 'heavyShot', 1);
    press(w);
    run(w, 1);
    expect(w.player.skills.states.volley.mastery).toBeCloseTo(0.35);
    expect(w.player.skills.states.heavyShot.mastery).toBe(0);
  });

  it('100%를 넘지 않고, 단계 이름과 단계 상승 사건이 맞다', () => {
    const w = make();
    give(w, 'calmMind', 0, 99.5);
    w.player.hp = 10;
    const up = press(w).find((e) => e.type === 'mastery');
    expect(up).toMatchObject({ gain: 0.5, level: 5 });
    expect(w.player.skills.states.calmMind.mastery).toBe(100);
    w.player.skills.states.calmMind.cooldownLeft = 0;
    w.player.mp = 40;
    run(w, 0.5);
    expect(press(w).some((e) => e.type === 'mastery')).toBe(false);
    const names = [0, 19.99, 20, 40, 60, 80, 99.99, 100].map((m) => MASTERY_LEVELS[masteryLevel(m)].name);
    expect(names).toEqual(['초급', '초급', '중급', '숙련', '고급', '달인', '달인', '대성']);
  });
});

describe('자동 무공', () => {
  const used = (events: WorldEvent[]) => events.flatMap((e) => (e.type === 'skillUsed' ? [e.id] : []));
  function hunting(ids: SkillId[], spawns: [MonsterType, number, number][] = [['dokkaebi', 4, 0]]): World {
    const w = make(spawns);
    freeze(w);
    ids.forEach((id, i) => give(w, id, i));
    w.toggleAutoHunt();
    return w;
  }

  it('장착한 무공을 스스로 쓰고, 쿨타임 동안에는 기본 공격으로 돌아간다', () => {
    const w = hunting(['heavyShot']);
    const events = run(w, 4);
    expect(used(events)).toEqual(['heavyShot']);
    expect(w.monsters[0].hitSerial).toBeGreaterThan(4);
    expect(w.autoHunt.state).toBe('attack');
  });

  it('무공별로 끄면 쓰지 않고, 장착하지 않은 무공도 쓰지 않는다', () => {
    const w = hunting(['heavyShot', 'volley']);
    w.player.skills.learn('insight');
    w.player.skills.states.heavyShot.autoUseEnabled = false;
    expect(new Set(used(run(w, 5)))).toEqual(new Set(['volley']));
  });

  it('MP가 모자라면 기본 공격만 한다', () => {
    const w = hunting(['heavyShot']);
    w.player.mp = 0;
    expect(used(run(w, 3))).toEqual([]);
    expect(w.monsters[0].hitSerial).toBeGreaterThan(3);
  });

  it('회복은 모자랄 때, 광역은 적이 둘 이상이거나 바로 앞에 있을 때, 이동은 적이 붙었을 때, 방어는 다쳤거나 적이 다가왔을 때 쓴다', () => {
    const calm = hunting(['calmMind', 'fullMoon', 'skyStep']);
    expect(used(run(calm, 2))).toEqual([]);
    calm.player.hp = 30;
    expect(used(run(calm, 0.5))).toEqual(['calmMind']);
    expect(used(run(hunting(['fullMoon'], [['dokkaebi', 2, 0], ['dokkaebi', 0, 2]]), 0.5))).toEqual(['fullMoon']);
    expect(used(run(hunting(['fullMoon'], [['dokkaebi', 2.8, 0]]), 0.5))).toEqual([]);
    expect(used(run(hunting(['fullMoon'], [['dokkaebi', 1.5, 0]]), 0.5))).toEqual(['fullMoon']);
    expect(used(run(hunting(['skyStep'], [['dokkaebi', 1, 0]]), 0.5))).toEqual(['skyStep']);
    expect(used(run(hunting(['waterGuard'], [['dokkaebi', 2, 0]]), 0.5))).toEqual(['waterGuard']);
    const guard = hunting(['waterGuard']);
    expect(used(run(guard, 0.5))).toEqual([]);
    guard.player.hp = 60;
    expect(used(run(guard, 0.5))).toEqual(['waterGuard']);
  });

  it('직접 공격하는 동안에는 끼어들지 않고, 직접 움직이는 동안에는 물러나지 않는다', () => {
    expect(used(run(hunting(['heavyShot']), 1, { ...IDLE, attack: true }))).toEqual([]);
    const w = hunting(['skyStep'], [['dokkaebi', 1, 0]]);
    expect(used(run(w, 0.3, { ...IDLE, move: { x: 0, y: 1 } }))).toEqual([]);
    expect(w.player.pos.y).toBeGreaterThan(START.y);
  });

  it('자동사냥이 꺼져 있으면 쓰지 않는다', () => {
    const w = hunting(['heavyShot']);
    w.toggleAutoHunt();
    expect(used(run(w, 2))).toEqual([]);
  });
});

describe('장비와 가방', () => {
  it('장착, 교체, 해제할 때마다 능력치와 가방이 정확히 바뀐다', () => {
    const w = make();
    const { player } = w;
    const { inventory } = player;
    player.level = 21;
    player.refreshStats();
    const base = { ...player.stats };
    inventory.add('bow1');
    inventory.add('bow2');
    const power = combatPower(player.stats);
    expect(useItem(player, uidOf(w, 'bow1'))).toBe('ok');
    expect(player.stats.attack).toBeCloseTo(base.attack + 3);
    expect(combatPower(player.stats)).toBeGreaterThan(power);
    expect(player.baseStats).toEqual(statsForLevel(21));
    expect(useItem(player, uidOf(w, 'bow2'))).toBe('ok');
    expect(player.stats.attack).toBeCloseTo(base.attack + 7);
    expect(inventory.items.map((i) => i.itemId)).toEqual(['bow1']);
    expect(takeOff(player, 'weapon')).toBe('ok');
    expect(player.stats).toEqual(base);
    expect(inventory.items.map((i) => i.itemId).sort()).toEqual(['bow1', 'bow2']);
    expect(takeOff(player, 'weapon')).toBe('invalid');
  });

  it('레벨이 모자란 장비는 낄 수 없고, 레벨이 올라도 장비 능력치가 유지된다', () => {
    const w = make();
    w.player.inventory.add('armor2');
    w.player.inventory.add('armor1');
    expect(useItem(w.player, uidOf(w, 'armor2'))).toBe('level');
    useItem(w.player, uidOf(w, 'armor1'));
    w.player.gainExp(expToNext(1));
    expect(w.player.level).toBe(2);
    expect(w.player.stats.maxHp).toBe(Math.round(statsForLevel(2).maxHp + 10));
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('최대 HP가 줄면 현재 HP도 넘치지 않는다', () => {
    const w = make();
    w.player.inventory.add('armor1');
    useItem(w.player, uidOf(w, 'armor1'));
    w.player.hp = w.player.maxHp;
    takeOff(w.player, 'armor');
    expect(w.player.hp).toBe(100);
  });

  it('가방이 가득 차면 해제할 수 없지만 교체는 된다', () => {
    const w = make();
    const { inventory } = w.player;
    inventory.add('bow1');
    useItem(w.player, uidOf(w, 'bow1'));
    expect(inventory.add('bow1', BAG_SIZE)).toBe(true);
    expect(takeOff(w.player, 'weapon')).toBe('full');
    expect(inventory.equipped.weapon).not.toBeNull();
    expect(useItem(w.player, inventory.items[0].uid)).toBe('ok');
    expect(inventory.items).toHaveLength(BAG_SIZE);
  });

  it('공격속도와 이동속도, 회피율이 실제로 적용된다', () => {
    const shots = (attackSpeed: number) => {
      const w = make();
      w.player.stats = { ...w.player.stats, attackSpeed };
      run(w, 6, { ...IDLE, attack: true });
      return w.player.animSerial;
    };
    expect(shots(0.5)).toBeGreaterThan(shots(0) * 1.35);
    const w = make([['dokkaebi', 1, 0]], () => 0.99);
    w.player.stats = { ...w.player.stats, evasion: 0.4 };
    expect(run(w, 3).some((e) => e.type === 'miss' && e.target === 'player')).toBe(true);
    expect(w.player.hp).toBe(100);
    const fast = make();
    fast.player.stats = { ...fast.player.stats, moveSpeed: 0.5 };
    run(fast, 1, { ...IDLE, move: { x: 1, y: 0 } });
    expect(fast.player.pos.x - START.x).toBeCloseTo(4.2 * 1.5, 0);
  });

  it('소모품은 정해진 수까지 겹치고, 약은 가득할 때 낭비되지 않는다', () => {
    const w = make();
    const { inventory } = w.player;
    const { maxStack } = itemDef('hpPotion');
    inventory.add('hpPotion', maxStack - 1);
    inventory.add('hpPotion', 3);
    expect(inventory.items.map((i) => i.count)).toEqual([maxStack, 2]);
    expect(useItem(w.player, inventory.items[0].uid)).toBe('useless');
    w.player.hp = 10;
    expect(useItem(w.player, inventory.items[0].uid)).toBe('ok');
    expect(w.player.hp).toBe(50);
    expect(inventory.countOf('hpPotion')).toBe(maxStack + 1);
    expect(inventory.remove(inventory.items[1].uid, 3)).toBe(false);
  });

  it('강화 항목이 준비되어 있고 0단계는 원래 능력치 그대로다', () => {
    const def = itemDef('bow1') as EquipmentItem;
    expect(def).toMatchObject({ enhancementMaxLevel: 10, enhancementBonus: 0.05, appearanceId: null });
    const stack = { uid: 1, itemId: 'bow1', count: 1, enhancementLevel: 0 };
    expect(equipmentStats(stack)).toEqual(def.stats);
    expect(equipmentStats({ ...stack, enhancementLevel: 10 }).attack).toBeCloseTo(4.5);
  });
});

describe('전리품', () => {
  it('잡은 몬스터가 아이템을 떨어뜨리고 한 번만 줍는다', () => {
    const w = make([['rabbit', 2, 0]], () => 0.3);
    w.player.autoAttack = true;
    const events = run(w, 6);
    expect(events.filter((e) => e.type === 'pickup' && e.itemId === 'softFur')).toHaveLength(1);
    expect(w.player.inventory.countOf('softFur')).toBe(1);
    expect(w.player.gold).toBe(events.reduce((n, e) => n + (e.type === 'pickup' && e.kind === 'gold' ? e.amount : 0), 0));
  });

  it('가방이 가득 차면 바닥에 남고, 자리가 나면 줍는다', () => {
    const w = make([['rabbit', 2, 0]], () => 0.3);
    w.player.autoAttack = true;
    w.player.inventory.add('bow1', BAG_SIZE);
    const events = run(w, 6);
    expect(events.filter((e) => e.type === 'bagFull')).toHaveLength(1);
    expect(w.drops.map((d) => d.itemId)).toEqual(['softFur']);
    w.player.inventory.remove(w.player.inventory.items[0].uid);
    run(w, 2);
    expect(w.player.inventory.countOf('softFur')).toBe(1);
    expect(w.drops).toHaveLength(0);
  });
});

describe('상점', () => {
  const offer = (w: World, tab: ShopTab, id: string): Offer => w.shop.offers(tab).fixed.find((o) => o.itemId === id)!;

  it('사면 값만큼 골드가 줄고 아이템이 들어온다', () => {
    const w = make();
    w.player.gold = 100;
    expect(w.shop.buy(offer(w, 'goods', 'hpPotion'), 5)).toBe('ok');
    expect(w.player.gold).toBe(40);
    expect(w.player.inventory.countOf('hpPotion')).toBe(5);
  });

  it('골드나 가방이 모자라거나 이미 익힌 비법서면 아무것도 바뀌지 않는다', () => {
    const w = make();
    const { player, shop } = w;
    player.gold = 69;
    expect(shop.buy(offer(w, 'equipment', 'bow1'))).toBe('gold');
    expect(shop.buy(offer(w, 'goods', 'hpPotion'), 6)).toBe('gold');
    expect(shop.buy(offer(w, 'goods', 'hpPotion'), -1)).toBe('invalid');
    expect(shop.buy(offer(w, 'goods', 'hpPotion'), 0.5)).toBe('invalid');
    player.gold = 1000;
    player.skills.learn('heavyShot');
    expect(shop.buy(offer(w, 'book', 'book_heavyShot'))).toBe('learned');
    player.inventory.add('bow1', BAG_SIZE);
    expect(shop.buy(offer(w, 'equipment', 'bow1'))).toBe('full');
    expect(shop.buy(offer(w, 'goods', 'hpPotion'))).toBe('full');
    expect(player.gold).toBe(1000);
    expect(player.inventory.items).toHaveLength(BAG_SIZE);
  });

  it('랜덤 상품은 시간이 지나야만 바뀌고, 한 번 사면 품절된다', () => {
    const w = make([], seededRandom(3));
    const { shop, player } = w;
    expect(shop.refresh()).toBe(true);
    const first = JSON.stringify(shop.random);
    expect(shop.random).toHaveLength(6);
    expect(new Set(shop.random.map((r) => r.itemId)).size).toBe(6);
    for (let i = 0; i < 20; i++) expect(shop.refresh()).toBe(false);
    expect(JSON.stringify(shop.random)).toBe(first);

    player.level = 591;
    player.gold = 1e6;
    const [o] = shop.offers('equipment').random;
    expect(shop.buy({ ...o, price: 1 })).toBe('invalid');
    expect(shop.buy(o)).toBe('ok');
    expect(shop.buy(o)).toBe('sold');
    expect(player.gold).toBe(1e6 - o.price);

    clock += RANDOM_GOODS.refreshMs;
    expect(shop.refresh()).toBe(true);
    expect(JSON.stringify(shop.random)).not.toBe(first);
    expect(shop.random.every((r) => !r.sold)).toBe(true);
    const real = clock;
    clock = 500_000;
    shop.refresh();
    expect(shop.nextRefresh - clock).toBeLessThanOrEqual(RANDOM_GOODS.refreshMs);
    clock = real;
  });

  it('팔면 수량이 줄고 골드가 늘며, 가진 것보다 많이 팔 수 없고, 장착 중인 장비는 팔 수 없다', () => {
    const w = make();
    const { player, shop } = w;
    player.inventory.add('hide', 5);
    const uid = uidOf(w, 'hide');
    const price = sellPrice(itemDef('hide'));
    expect(shop.sell(uid, 3)).toBe(price * 3);
    expect(player.gold).toBe(price * 3);
    for (const n of [3, 0, -1, 1.5]) expect(shop.sell(uid, n)).toBe(0);
    expect(shop.sell(uid, 2)).toBe(price * 2);
    expect(shop.sell(uid, 1)).toBe(0);
    expect(player.gold).toBe(price * 5);
    player.inventory.add('bow1');
    const bow = uidOf(w, 'bow1');
    useItem(player, bow);
    expect(shop.sell(bow)).toBe(0);
    expect(player.inventory.equipped.weapon?.uid).toBe(bow);
  });
});

/** 0.4.0이 남긴 기록과 같은 모양 */
const V04_SAVE = {
  version: 1, level: 15, exp: 1200, gold: 4321,
  inventory: [{ itemId: 'hide', count: 99, enhancementLevel: 0 }, { itemId: 'bow6', count: 1, enhancementLevel: 0 }],
  equipped: { weapon: { itemId: 'bow4', count: 1, enhancementLevel: 2 } },
  skills: {
    heavyShot: { isLearned: true, autoUseEnabled: true, mastery: 61 }, insight: { isLearned: true, autoUseEnabled: false, mastery: 33.3 },
    arhat: { isLearned: true, autoUseEnabled: true, mastery: 5 },
  },
  slots: ['heavyShot', 'insight', 'arhat'],
  shop: { nextRefresh: 1_100_000, random: [{ tab: 'equipment', itemId: 'bow3', price: 900, sold: false }, { tab: 'equipment', itemId: 'bow5', price: 9000, sold: false }] },
};

describe('저장', () => {
  const memory = (init: Record<string, string> = {}) => new MemoryStorage(init);
  const saveOf = (w: World, storage: MemoryStorage) => new SaveGame(w, new Roster(storage), 'c1');

  function grown(): World {
    const w = new World(createZoneMap('forest'), seededRandom(5), () => clock);
    const { player, shop, autoHunt, progress } = w;
    player.level = 81;
    w.unlockZones();
    player.exp = 12;
    player.gold = 345;
    for (const [id, n] of [['bow3', 1], ['ring1', 1], ['hide', 120], ['hpPotion', 4]] as const) player.inventory.add(id, n);
    useItem(player, uidOf(w, 'bow3'));
    for (const id of ['volley', 'insight'] as const) player.skills.learn(id);
    player.skills.equip('volley', 1);
    toggleSkill(player, 'insight');
    expect(w.travel('field')).toBe('ok');
    progress.forest = { kills: 812, bossKills: 4, towardLord: 4 };
    Object.assign(autoHunt.config, { huntingRadius: 100, bossPriority: false, bossRetreat: false });
    player.autoAttack = false;
    player.skills.states.insight.autoUseEnabled = false;
    player.skills.states.volley.mastery = 42.35;
    shop.refresh();
    shop.random[0].sold = true;
    return w;
  }

  it('저장하고 다시 불러오면 모든 데이터가 같다', () => {
    const storage = memory();
    const a = grown();
    expect(saveOf(a, storage).save()).toBe(true);
    const b = new World(createZoneMap('forest'), seededRandom(9), () => clock);
    expect(saveOf(b, storage).load()).toBe('loaded');
    expect(b.zone?.id).toBe('field');
    expect(snapshot(b)).toEqual(snapshot(a));
    expect(b.player.stats).toEqual(a.player.stats);
    expect(b.shop.refresh()).toBe(false);
    expect(new Set(b.player.inventory.items.map((i) => i.uid)).size).toBe(b.player.inventory.items.length);
  });

  it('0.4.0의 기록을 잃는 것 없이 옮기고, 심안과 나한기공은 패시브 칸으로 옮긴다', () => {
    const w = new World(createZoneMap('forest'), seededRandom(1), () => clock);
    expect(restore(w, structuredClone(V04_SAVE))).toBe(true);
    const { player, shop } = w;
    expect(player).toMatchObject({ ...convertLevel(15, 1200), gold: 4321 });
    expect(player.inventory.items.map((i) => [i.itemId, i.count])).toEqual([['hide', 99], ['bow6', 1]]);
    expect(player.inventory.equipped.weapon).toMatchObject({ itemId: 'bow4', enhancementLevel: 2 });
    expect(player.skills.slots).toEqual(['heavyShot', null, null]);
    expect(player.skills.passiveSlots).toEqual(['insight', 'arhat', null]);
    expect(player.skills.states.insight).toMatchObject({ mastery: 33.3, autoUseEnabled: false });
    expect(player.skills.states.heavyShot.mastery).toBe(61);
    expect(w.zone?.id).toBe('forest');
    // 상점에서 빠진 등급은 목록에서 사라지고 나머지는 남는다.
    expect(shop.random.map((r) => r.itemId)).toEqual(['bow3']);
    const again = snapshot(w);
    const second = new World(createZoneMap('forest'), seededRandom(2), () => clock);
    restore(second, JSON.parse(JSON.stringify(again)));
    expect(snapshot(second)).toEqual(again);
  });

  it('없는 사냥터가 적힌 기록은 처음 사냥터에서 시작한다', () => {
    for (const zone of ['temple', '없음', 3]) {
      const w = new World(createZoneMap('forest'), seededRandom(1), () => clock);
      restore(w, { version: SAVE_VERSION, level: 5, zone });
      expect(w.zone?.id).toBe('forest');
    }
  });

  it('궁수를 새로 만들면 시작 아이템을 한 번만 준다', () => {
    const roster = new Roster(memory());
    const made = roster.create('새궁수', 'archer');
    if (!made.ok) throw new Error(made.reason);
    for (let i = 0; i < 2; i++) {
      const w = make();
      const save = new SaveGame(w, roster, made.id);
      expect(save.load()).toBe('loaded');
      expect(w.player.inventory.countOf('book_heavyShot')).toBe(1);
      expect(w.player.inventory.countOf('hpPotion')).toBe(3);
      save.save();
    }
  });

  it('버전이 없는 옛 기록에 새 항목을 채워 불러온다', () => {
    const w = make();
    expect(restore(w, { level: 4, exp: 10, gold: 77 })).toBe(true);
    expect(w.player).toMatchObject({ ...convertLevel(4, 10), gold: 77 });
    expect(w.player.stats).toEqual({ ...statsForLevel(convertLevel(4, 10).level), maxHp: 156, maxMp: 56 });
    expect(w.shop.refresh()).toBe(true);
    expect(snapshot(w).version).toBe(SAVE_VERSION);
  });

  it('잘못된 값은 기본값으로 바꾸고 나머지는 살린다', () => {
    const w = make();
    const bad = {
      version: 1, level: 'x', exp: -5, gold: NaN,
      inventory: [null, { itemId: '없음' }, { itemId: 'hide', count: 1e9 }, { itemId: 'bow1', count: 50, enhancementLevel: 999 }, { itemId: 'ring1' }],
      equipped: { weapon: { itemId: 'armor1' }, armor: { itemId: 'armor1' }, ring: 3 },
      skills: { volley: { isLearned: true, mastery: 900 }, insight: { isLearned: false, mastery: 50 }, 없음: 1 },
      slots: ['volley', 'volley', 'insight', 'arhat'],
      shop: { nextRefresh: 'soon', random: [{ tab: 'x' }, { tab: 'book', itemId: 'book_arhat', price: -3 }] },
    };
    expect(restore(w, bad)).toBe(true);
    const { player, shop } = w;
    expect(player).toMatchObject({ level: 1, exp: 0, gold: 0 });
    expect(player.inventory.items.map((i) => [i.itemId, i.count, i.enhancementLevel])).toEqual([['hide', 9999, 0], ['bow1', 1, 10], ['ring1', 1, 0]]);
    expect(player.inventory.equipped.weapon).toBeNull();
    expect(player.inventory.equipped.armor?.itemId).toBe('armor1');
    expect(player.skills.slots).toEqual(['volley', null, null]);
    expect(player.skills.passiveSlots).toEqual([null, null, null]);
    expect(player.skills.states.volley.mastery).toBe(100);
    expect(player.skills.states.insight.mastery).toBe(0);
    expect(shop.random).toEqual([{ tab: 'book', itemId: 'book_arhat', price: 1, sold: false }]);
  });

  it('읽지 못하는 기록은 따로 남겨 두고 새로 시작한다', () => {
    const storage = memory({ [charKey('c1')]: '{"level":' });
    const w = make();
    expect(saveOf(w, storage).load()).toBe('broken');
    expect(storage.getItem(charKey('c1'))).toBe('{"level":');
    expect(w.player.level).toBe(1);
    // 그 자리에 새로 저장하게 되더라도 상한 기록은 따로 남는다.
    expect(saveOf(w, storage).save()).toBe(true);
    expect(storage.getItem(BROKEN_KEY)).toBe('{"level":');
  });

  it('저장소를 쓸 수 없어도 오류 없이 실패를 알린다', () => {
    const no = () => { throw new Error('막힘'); };
    // 읽지도 못하면 게임을 끌 때까지만 기억하고, 그 사실을 알 수 있게 한다.
    for (const storage of [null, { length: 0, key: no, getItem: no, setItem: no, removeItem: no }]) {
      const roster = new Roster(storage);
      expect(roster.persistent).toBe(false);
      expect(roster.create('임시궁수', 'archer').ok).toBe(true);
    }
    // 읽을 수는 있지만 쓸 수 없으면(용량 초과) 저장이 실패했다고 알린다.
    const full = memory();
    full.setItem = no;
    const save = new SaveGame(make(), new Roster(full), 'c1');
    expect(save.save()).toBe(false);
    expect(save.ok).toBe(false);
  });
});

describe('성장 순환', () => {
  it('무공을 쓰는 자동사냥을 10분 돌려도 값이 어긋나지 않고 성장한다', () => {
    const spawns = Array.from({ length: 9 }, (_, i): [MonsterType, number, number] => [(['rabbit', 'pig', 'goat'] as const)[i % 3], Math.cos(i) * (6 + i), Math.sin(i) * (6 + i)]);
    const w = make(spawns, seededRandom(11));
    const { player } = w;
    (['heavyShot', 'fullMoon', 'calmMind'] as const).forEach((id, i) => give(w, id, i));
    w.toggleAutoHunt();
    for (let t = 0; t < 600; t += 1 / 30) {
      w.update(1 / 30, IDLE);
      if (!player.alive) w.revivePlayer();
      if (!w.autoHunt.enabled) w.toggleAutoHunt();
      const at: Vec2 = player.pos;
      if (!(Number.isFinite(at.x) && player.mp >= 0 && player.mp <= player.stats.maxMp && player.hp <= player.maxHp && Number.isInteger(player.gold))) throw new Error(`${t}초에 값이 어긋남`);
    }
    expect(player.level).toBeGreaterThan(3);
    expect(player.inventory.items.length).toBeGreaterThan(0);
    expect(player.skills.states.heavyShot.mastery).toBeGreaterThan(5);
    console.log(`10분 자동사냥: Lv${player.level}, ${player.gold}냥, 가방 ${player.inventory.items.length}칸, 이격필살 ${player.skills.states.heavyShot.mastery}%, 만월경 ${player.skills.states.fullMoon.mastery}%`);
  });
});
