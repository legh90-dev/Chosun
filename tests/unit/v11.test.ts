import { describe, expect, it } from 'vitest';
import { Player } from '../../src/characters/Player';
import { createZoneMap } from '../../src/data/gameMap';
import { itemDef, itemFor, usableBy } from '../../src/data/items';
import { rollLoot } from '../../src/data/loot';
import { MONSTER_TYPES_FOR_TEST } from '../helpers/monsters';
import { fixedGoods, randomPool } from '../../src/data/shop';
import { MASTERY_LEVELS, SKILLS, skillsOf } from '../../src/data/skills';
import { RULES, leastSeconds, outdated } from '../../src/online/growth';
import { ORB_LOOKS } from '../../src/scenes/orbLooks';
import { useItem } from '../../src/systems/actions';
import { MemoryStorage, Roster, charKey } from '../../src/systems/roster';
import { restorePlayer, snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';
import SAVE_080 from '../fixtures/save-0.8.0.json';
import { seeded } from '../helpers/archerTrace';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const CAST: PlayerIntent = { ...IDLE, slot: 0 };
const { mpCost, cooldown } = SKILLS.muhyeong;

/** 앞(북쪽)으로 x칸, 옆으로 y칸에 꼼짝하지 않는 적을 세운다. 동쪽은 장승에 막혀 있다 */
function sword(at: [number, number][], mastery = 0): World {
  const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'swordsman' });
  const { player } = w;
  player.level = 200;
  player.refreshStats();
  player.autoAttack = false;
  player.skills.learn('muhyeong');
  player.skills.states.muhyeong.mastery = mastery;
  player.skills.equip('muhyeong', 0);
  player.mp = player.stats.maxMp;
  w.monsters.splice(at.length);
  at.forEach(([x, y], i) => {
    const m = w.monsters[i];
    m.pos = { x: player.pos.x + y, y: player.pos.y - x };
    m.hp = 1e7;
    m.update = () => undefined;
  });
  player.facing = { x: 0, y: -1 };
  player.stats.accuracy = 5;
  player.stats.critChance = player.stats.comboChance = player.stats.mpRegen = 0;
  return w;
}
function run(w: World, sec: number, intent: PlayerIntent = IDLE, step = 1 / 60): WorldEvent[] {
  const out: WorldEvent[] = [];
  let next = intent;
  for (let t = 0; t < sec - 1e-9; t += step) {
    w.update(step, next);
    out.push(...w.drainEvents());
    next = { ...intent, slot: null };
  }
  return out;
}
const hits = (events: WorldEvent[]) => events.filter((e) => e.type === 'damage' && e.target === 'monster');

describe('무형검', () => {
  it('검객만 익힌다. 비법서는 검객의 희귀 상품과 전리품에만 나온다', () => {
    expect(skillsOf('swordsman')).toContain('muhyeong');
    expect(skillsOf('archer')).not.toContain('muhyeong');
    const book = itemDef('book_muhyeong');
    expect([usableBy(book, 'swordsman'), usableBy(book, 'archer')]).toEqual([true, false]);
    for (const [classId, level, result] of [['archer', 1000, 'class'], ['swordsman', 70, 'level'], ['swordsman', 71, 'ok']] as const) {
      const p = new Player({ x: 0, y: 0 }, classId);
      p.level = level;
      p.inventory.add('book_muhyeong');
      expect(useItem(p, p.inventory.items.at(-1)!.uid)).toBe(result);
      expect(p.skills.states.muhyeong.isLearned).toBe(result === 'ok');
    }
    expect(randomPool('book', 'swordsman').find((o) => o.item === 'book_muhyeong')?.weight).toBe(randomPool('book', 'archer').find((o) => o.item === 'book_swiftHand')?.weight);
    expect(randomPool('book', 'archer').some((o) => o.item === 'book_muhyeong') || fixedGoods('book', 'archer').includes('book_muhyeong')).toBe(false);
    expect(itemFor('book_swiftHand', 'archer')).toBe('book_swiftHand');
    const drops = (classId: 'archer' | 'swordsman') => MONSTER_TYPES_FOR_TEST.flatMap((type) => Array.from({ length: 200 }, (_, i) => rollLoot(type, seeded(i), classId)).flat());
    expect(drops('swordsman')).toContain('book_muhyeong');
    expect(drops('archer')).not.toContain('book_muhyeong');
  });

  it('기운을 모은 뒤 쏘아, 먼 곳의 한 명만 한 번 맞힌다', () => {
    const w = sword([[4, 0], [4.3, 0.2], [5, 0]]);
    const early = run(w, 0.4, CAST);
    expect(hits(early)).toHaveLength(0);
    expect(w.playerShots).toHaveLength(0);
    expect(w.skills.charging!.ratio).toBeGreaterThan(0.8);
    const late = run(w, 1);
    expect(hits(late)).toHaveLength(1);
    expect(late.filter((e) => e.type === 'orbHit')).toHaveLength(1);
    expect(w.playerShots).toHaveLength(0);
    expect(w.monsters.filter((m) => m.hp < 1e7)).toHaveLength(1);
  });

  it('공격력의 250%이고, 대성하면 370%다', () => {
    for (const [mastery, rate] of [[0, 2.5], [100, 3.7]] as const) {
      const w = sword([[3, 0]], mastery);
      const { attack, skillDamage } = w.player.stats;
      const [hit] = hits(run(w, 1.2, CAST)) as Extract<WorldEvent, { type: 'damage' }>[];
      // 난수의 폭과 방어를 뺀 나머지가 기본 공격력에 배율을 곱한 값과 맞는다.
      const full = attack * rate * (1 + skillDamage);
      expect(hit.amount / full).toBeGreaterThan(0.8);
      expect(hit.amount / full).toBeLessThan(1.15);
      expect(SKILLS.muhyeong[mastery ? 'masterDamage' : 'baseDamage']).toBe(rate);
    }
  });

  it('MP 30을 쓰고 5초 뒤에 다시 쓴다. 모자라면 쓰지 않는다', () => {
    const w = sword([[3, 0]]);
    const { mp } = w.player;
    w.update(1 / 60, CAST);
    expect([mpCost, cooldown]).toEqual([30, 5]);
    expect(mp - w.player.mp).toBeCloseTo(30, 0);
    expect(run(w, 4.8, CAST).filter((e) => e.type === 'skillUsed')).toHaveLength(1);
    expect(run(w, 0.4)).toBeDefined();
    expect(run(w, 0.1, CAST).filter((e) => e.type === 'skillUsed')).toHaveLength(1);
    run(w, 6);
    w.player.mp = 29;
    const failed = run(w, 0.02, CAST);
    expect(failed).toContainEqual({ type: 'skillFailed', reason: 'mp' });
    expect(w.skills.charging).toBeNull();
  });

  it('모으는 사이에 대상이 쓰러지거나 멀어지면 다른 적을 겨눈다', () => {
    for (const leave of ['dead', 'far'] as const) {
      const w = sword([[3, 0], [-4, 0]]);
      run(w, 0.2, CAST);
      const [first, second] = w.monsters;
      if (leave === 'dead') first.state = 'dead';
      else first.pos.x += 20;
      run(w, 1.2);
      expect(second.hp).toBeLessThan(1e7);
    }
  });

  it('날아가는 동안 대상이 사라져도 멈추거나 되풀이해 때리지 않는다', () => {
    const w = sword([[5, 0]]);
    run(w, 0.5, CAST);
    expect(w.playerShots).toHaveLength(1);
    w.monsters = [];
    expect(hits(run(w, 2))).toHaveLength(0);
    expect(w.playerShots).toHaveLength(0);
  });

  it('모으는 중에 쓰러지거나 사냥터를 옮기면 쏘지 않는다', () => {
    const dead = sword([[3, 0]]);
    run(dead, 0.2, CAST);
    dead.player.hp = 0;
    run(dead, 1);
    expect(dead.skills.charging).toBeNull();
    expect(dead.monsters[0].hp).toBe(1e7);
    const moved = sword([[3, 0]]);
    run(moved, 0.2, CAST);
    moved.travel('field');
    expect(moved.skills.charging).toBeNull();
    expect(moved.playerShots).toHaveLength(0);
  });

  it('장애물은 뚫지 못한다', () => {
    const w = sword([[4, 0]]);
    w.monsters[0].pos = { x: w.player.pos.x + 4, y: w.player.pos.y };
    w.player.facing = { x: 1, y: 0 };
    expect(hits(run(w, 1.5, CAST))).toHaveLength(0);
    expect(w.playerShots).toHaveLength(0);
  });

  it('프레임이 낮아도 똑같이 한 번 맞는다', () => {
    for (const step of [1 / 144, 1 / 30, 1 / 8]) expect(hits(run(sword([[4, 0]]), 1.5, CAST, step))).toHaveLength(1);
  });

  it('한 번 쓰면 사용과 명중으로 숙련도가 0.35% 오른다', () => {
    const w = sword([[3, 0], [3.2, 0.3]]);
    run(w, 1.5, CAST);
    expect(w.player.skills.states.muhyeong.mastery).toBe(0.35);
  });

  it('자동사냥에서 다가가면서 쏘고, 끄면 쓰지 않는다', () => {
    const w = sword([[5, 0]]);
    w.toggleAutoHunt();
    const events: WorldEvent[] = [];
    let castAt = 0;
    for (let i = 0; i < 90; i++) {
      w.update(1 / 60, IDLE);
      const now = w.drainEvents();
      if (!castAt && now.some((e) => e.type === 'skillUsed')) castAt = w.player.pos.y - w.monsters[0].pos.y;
      events.push(...now);
    }
    expect(castAt).toBeGreaterThan(3);
    expect(events.filter((e) => e.type === 'orbHit')).toHaveLength(1);
    const off = sword([[5, 0]]);
    off.player.skills.states.muhyeong.autoUseEnabled = false;
    off.toggleAutoHunt();
    expect(run(off, 3).some((e) => e.type === 'skillUsed')).toBe(false);
    const dry = sword([[5, 0]]);
    dry.player.mp = 10;
    dry.toggleAutoHunt();
    expect(run(dry, 1).some((e) => e.type === 'skillUsed')).toBe(false);
  });

  it('실제 자동사냥에서도 쓰고 숙련되며, 서버가 어림한 가장 빠른 처치보다 빠르지 않다', () => {
    const w = new World(createZoneMap('forest'), seeded(5), () => 1.7e12, { classId: 'swordsman' });
    const { player } = w;
    player.level = 91;
    player.refreshStats();
    player.skills.learn('muhyeong');
    player.skills.equip('muhyeong', 0);
    const before = leastSeconds(player, 'rabbit');
    w.toggleAutoHunt();
    let kills = 0;
    for (let i = 0; i < 40; i++) {
      player.mp = player.stats.maxMp;
      kills += run(w, 1).filter((e) => e.type === 'monsterDeath').length;
    }
    expect(player.skills.states.muhyeong.mastery).toBeGreaterThan(1);
    expect(kills).toBeGreaterThan(5);
    expect(kills * before).toBeLessThan(40);
  });

  it('숙련도 여섯 단계의 모습이 모두 다르고 갈수록 커지고 빨라진다', () => {
    expect(ORB_LOOKS).toHaveLength(MASTERY_LEVELS.length);
    for (let i = 1; i < ORB_LOOKS.length; i++) {
      const [a, b] = [ORB_LOOKS[i - 1], ORB_LOOKS[i]];
      for (const key of ['size', 'spin', 'halo', 'ghosts', 'shards'] as const) expect(b[key], `${key} ${i}`).toBeGreaterThan(a[key]);
      for (const key of ['edge', 'rings'] as const) expect(b[key]).toBeGreaterThanOrEqual(a[key]);
      const kinds = (l: typeof a) => JSON.stringify([l.pattern, l.edge > 0, l.twin, l.wave > 0, l.gold]);
      expect(kinds(b)).not.toBe(kinds(a));
    }
  });
});

describe('0.11.0 전의 기록', () => {
  it('무형검이 없던 검객의 기록을 그대로 읽고, 무형검은 익히지 않은 채로 더한다', () => {
    const store = new MemoryStorage(SAVE_080 as Record<string, string>);
    const roster = new Roster(store);
    const found = roster.read('cloyw55cw');
    if (!('data' in found)) throw new Error(found.status);
    expect(store.getItem(charKey('cloyw55cw'))).toContain('swordAura');
    const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'swordsman' });
    restorePlayer(w.player, found.data);
    const saved = snapshot(w) as unknown as { level: number; gold: number; skills: Record<string, { isLearned: boolean; mastery: number }> };
    const old = found.data as unknown as typeof saved;
    expect([saved.level, saved.gold]).toEqual([old.level, old.gold]);
    for (const [id, s] of Object.entries(old.skills)) expect(saved.skills[id].mastery).toBe(s.mastery);
    expect(saved.skills.muhyeong).toMatchObject({ isLearned: false, mastery: 0 });
  });
  it('옛 화면의 검객만 새로 열게 하고 궁수는 그대로 둔다', () => {
    expect([outdated('swordsman', undefined), outdated('swordsman', 10), outdated('swordsman', RULES), outdated('archer', undefined)]).toEqual([true, true, false, false]);
  });
});
