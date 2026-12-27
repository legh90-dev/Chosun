import { World } from '../../src/systems/World';
import { createZoneMap } from '../../src/data/gameMap';
import type { ZoneId } from '../../src/data/zones';
import type { SkillId } from '../../src/data/skills';

/** 늘 같은 순서로 나오는 난수 */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Scene { name: string; seed: number; zone: ZoneId; level: number; gear: string[]; skills: SkillId[]; mastery: number; sec: number; auto: boolean }
export const ARCHER_SCENES: Scene[] = [
  { name: '맨손의 첫걸음', seed: 11, zone: 'forest', level: 1, gear: [], skills: ['heavyShot'], mastery: 0, sec: 90, auto: true },
  { name: '직접 조작', seed: 23, zone: 'field', level: 151, gear: ['longbow15', 'quiver2', 'armor3'], skills: ['volley', 'fullMoon', 'skyStep'], mastery: 40, sec: 60, auto: false },
  { name: '검은 숲의 자동사냥', seed: 37, zone: 'blackwood', level: 371, gear: ['whiteTigerBow', 't4_quiver_rare', 't4_armor_rare', 't4_helmet_rare', 'ring3'], skills: ['heavyShot', 'fullMoon', 'waterGuard', 'insight', 'arhat', 'swiftHand'], mastery: 70, sec: 120, auto: true },
  { name: '지옥문', seed: 53, zone: 'hellgate', level: 991, gear: ['uHellBow', 't10_quiver_hero', 't10_armor_hero', 't10_gloves_hero', 'guardianRing'], skills: ['volley', 'calmMind', 'fullMoon', 'armorBreak', 'insight'], mastery: 100, sec: 90, auto: true },
];

/** 궁수로 한동안 싸우게 하고 일어난 일을 숫자로 간추린다. 규칙이 조금이라도 달라지면 값이 어긋난다. */
export function traceArcher(s: Scene): Record<string, unknown> {
  const world = new World(createZoneMap('forest'), seeded(s.seed), () => 1.7e12);
  const { player } = world;
  player.level = s.level;
  for (const id of s.gear) {
    player.inventory.add(id);
    player.inventory.equip(player.inventory.items[0].uid);
  }
  for (const id of s.skills) {
    player.skills.learn(id);
    player.skills.states[id].mastery = s.mastery;
    player.skills.equip(id, player.skills.slotsFor(id).indexOf(null));
  }
  player.refreshStats();
  player.hp = player.maxHp;
  player.mp = player.stats.maxMp;
  world.startIn(s.zone);
  if (s.auto) world.toggleAutoHunt();
  const count: Record<string, number> = {};
  const sum = { dealt: 0, taken: 0 };
  const loot: string[] = [];
  const steps = s.sec * 30;
  for (let i = 0; i < steps; i++) {
    const a = Math.floor(i / 45) * 2.4;
    const move = s.auto ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) };
    world.update(1 / 30, { move, attack: !s.auto && i % 90 < 45, skill: i % 200 === 7, slot: !s.auto && i % 150 === 40 ? (i / 150 | 0) % 3 : null });
    for (const e of world.drainEvents()) {
      count[e.type] = (count[e.type] ?? 0) + 1;
      if (e.type === 'damage') sum[e.target === 'monster' ? 'dealt' : 'taken'] += e.amount;
      if (e.type === 'pickup' && e.kind === 'item') loot.push(e.itemId);
    }
    if (!player.alive) {
      world.revivePlayer();
      if (s.auto) world.toggleAutoHunt();
    }
    if (i % 300 === 0) player.inventory.items = [];
  }
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  return {
    name: s.name, level: player.level, exp: round(player.exp), gold: player.gold, hp: round(player.hp), mp: round(player.mp), pos: [round(player.pos.x), round(player.pos.y)],
    stats: Object.fromEntries(Object.entries(player.stats).map(([k, v]) => [k, round(v)])), count, ...sum, loot,
    mastery: Object.fromEntries(s.skills.map((id) => [id, player.skills.states[id].mastery])),
  };
}
