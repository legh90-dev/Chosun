import { describe, expect, it } from 'vitest';
import type { AutoHuntState } from '../../src/combat/AutoHunt';
import { AUTO_HUNT_DEFAULTS, HUNTING_RADII } from '../../src/data/autoHunt';
import { createZoneMap, type GameMap } from '../../src/data/gameMap';
import type { MonsterType } from '../../src/data/monsters';
import { PLAYER } from '../../src/data/player';
import { CollisionMap } from '../../src/systems/CollisionMap';
import { dist, seededRandom, type Vec2 } from '../../src/systems/math';
import { World, type PlayerIntent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const DT = 1 / 30;
const START = { x: 75.5, y: 75.5 };

/** 기본 범위 50칸을 실제로 벗어날 수 있는 150x150 시험용 평지 */
function field(spawns: [MonsterType, number, number][], prepare?: (c: CollisionMap) => void): World {
  const collision = new CollisionMap(150, 150);
  prepare?.(collision);
  const map: GameMap = {
    size: 150, ground: [], props: [], decor: [], playerStart: START, collision,
    spawns: spawns.map(([type, dx, dy]) => ({ type, pos: { x: START.x + dx, y: START.y + dy } })),
  };
  return new World(map, seededRandom(7));
}

/** 조건이 참이 될 때까지 진행하고 걸린 시간을 돌려준다. */
function until(world: World, cond: () => boolean, limit: number, each?: () => void): number {
  for (let t = 0; t < limit; t += DT) {
    if (cond()) return t;
    world.update(DT, IDLE);
    each?.();
  }
  return cond() ? limit : Infinity;
}
const fromAnchor = (w: World) => dist(w.player.pos, w.autoHunt.anchor!);

describe('자동사냥 설정과 기준점', () => {
  it('기본값은 50칸, 가장 가까운 적, 복귀 켜짐이고 20/50/100칸을 고를 수 있다', () => {
    expect(field([]).autoHunt.config).toEqual({ huntingRadius: 50, targetPriority: 'nearest', returnToAnchor: true, bossPriority: true, bossRetreat: true });
    expect(AUTO_HUNT_DEFAULTS.huntingRadius).toBe(50);
    expect([...HUNTING_RADII]).toEqual([20, 50, 100]);
  });

  it('한 월드의 설정을 바꿔도 기본값은 바뀌지 않는다', () => {
    field([]).autoHunt.config.huntingRadius = 20;
    expect(field([]).autoHunt.config.huntingRadius).toBe(50);
  });

  it('켠 순간의 위치가 기준점이 되고, 움직여도 고정되며, 다시 켜면 새로 잡힌다', () => {
    const w = field([]);
    w.player.pos = { x: 60, y: 61 };
    w.toggleAutoHunt();
    until(w, () => false, 3);
    expect(w.autoHunt.anchor).toEqual({ x: 60, y: 61 });
    expect(dist(w.player.pos, { x: 60, y: 61 })).toBeGreaterThan(1);
    w.toggleAutoHunt();
    expect(w.autoHunt.anchor).toBeNull();
    w.player.pos = { x: 90, y: 90 };
    w.toggleAutoHunt();
    expect(w.autoHunt.anchor).toEqual({ x: 90, y: 90 });
  });

  it('쓰러지면 꺼진다', () => {
    const w = field([['dokkaebi', 1, 0]]);
    w.toggleAutoHunt();
    w.player.hp = 1;
    expect(until(w, () => !w.player.alive, 20)).toBeLessThan(20);
    expect(w.autoHunt.enabled).toBe(false);
    w.toggleAutoHunt();
    expect(w.autoHunt.enabled).toBe(false);
  });
});

describe('대상 선택', () => {
  const targetAfterStart = (w: World) => {
    w.toggleAutoHunt();
    w.update(DT, IDLE);
    return w.autoHunt.target;
  };

  it('종류와 상관없이 가장 가까운 몬스터를 고른다', () => {
    const w = field([['dhole', 30, 0], ['dokkaebi', 0, 12], ['wraith', -20, 0]]);
    expect(targetAfterStart(w)?.type).toBe('dokkaebi');
  });

  it('죽은 몬스터는 제외한다', () => {
    const w = field([['dhole', 10, 0], ['wraith', 20, 0]]);
    w.monsters[0].takeDamage(9999, { x: 1, y: 0 }, w.map.collision);
    expect(targetAfterStart(w)?.type).toBe('wraith');
  });

  it('사냥 범위는 주인공이 아니라 기준점에서 잰다', () => {
    const w = field([['dhole', 53, 0]]);
    w.toggleAutoHunt();
    w.player.pos.x += 45; // 몬스터와 8칸이지만 기준점에서는 53칸
    w.update(DT, IDLE);
    expect(w.autoHunt.target).toBeNull();
    w.autoHunt.config.huntingRadius = 100;
    w.update(DT, IDLE);
    expect(w.autoHunt.target).not.toBeNull();
  });

  it('쫓던 몬스터가 범위 밖으로 나가면 포기한다', () => {
    const w = field([['dhole', 40, 0]]);
    expect(targetAfterStart(w)).toBe(w.monsters[0]);
    w.monsters[0].pos.x = START.x + 52;
    w.update(DT, IDLE);
    expect(w.autoHunt.target).toBeNull();
  });

  it('물로 완전히 둘러싸여 갈 수도 쏠 수도 없는 몬스터는 제외한다', () => {
    const ring = (c: CollisionMap) => {
      for (let i = -9; i <= 9; i++) {
        for (const [x, y] of [[i, -9], [i, 9], [-9, i], [9, i]]) c.set(75 + 20 + x, 75 + y, { shape: 'box', r: 0.5, blocksShots: false });
      }
    };
    const w = field([['wraith', 20, 0], ['dhole', -40, 0]], ring);
    expect(targetAfterStart(w)?.type).toBe('dhole');
  });
});

describe('자동 이동과 순찰', () => {
  it('사거리까지 걸어가 멈춰서 쏘고, 처치하면 다음 몬스터로 넘어간다', () => {
    const w = field([['dhole', 15, 0], ['wraith', 30, 0]]);
    const [first, second] = w.monsters;
    w.toggleAutoHunt();
    expect(until(w, () => w.autoHunt.state === 'attack', 10)).toBeLessThan(10);
    expect(dist(w.player.pos, first.pos)).toBeLessThanOrEqual(PLAYER.attackRange + 0.2);
    const stopped = { ...w.player.pos };
    until(w, () => w.playerShots.length > 0, 2);
    expect(w.player.pos).toEqual(stopped);
    expect(until(w, () => !first.alive, 20)).toBeLessThan(20);
    until(w, () => w.autoHunt.target !== first, 1);
    expect(w.autoHunt.target).toBe(second);
    expect(until(w, () => !second.alive, 30)).toBeLessThan(30);
  });

  it('벽에 가로막혀도 돌아가서 잡는다', () => {
    const w = field([['wraith', 14, 0]], (c) => {
      for (let y = 67; y <= 84; y++) c.set(80, y, { shape: 'box', r: 0.5, blocksShots: true });
    });
    const m = w.monsters[0];
    w.toggleAutoHunt();
    expect(until(w, () => !m.alive, 40)).toBeLessThan(40);
  });

  it('몬스터가 없으면 범위 안을 순찰하고, 나타나면 사냥을 우선한다', () => {
    const w = field([['dhole', 30, 0]]);
    const m = w.monsters.pop()!;
    w.autoHunt.config.huntingRadius = 20;
    w.toggleAutoHunt();
    let far = 0;
    let walked = 0;
    let last = { ...w.player.pos };
    until(w, () => false, 60, () => {
      expect(w.autoHunt.state).toBe('patrol');
      far = Math.max(far, fromAnchor(w));
      walked += dist(last, w.player.pos);
      last = { ...w.player.pos };
    });
    expect(walked).toBeGreaterThan(150);
    expect(far).toBeGreaterThan(5);
    expect(far).toBeLessThanOrEqual(20);
    m.pos = { x: START.x + 3, y: START.y + 15 };
    w.monsters.push(m);
    w.update(DT, IDLE);
    expect(['chase', 'attack']).toContain(w.autoHunt.state);
    expect(w.autoHunt.target).toBe(m);
  });

  it('직접 움직이면 조작이 우선하고, 손을 떼면 자동사냥이 이어진다', () => {
    const w = field([['wraith', 20, 0]]);
    w.toggleAutoHunt();
    for (let i = 0; i < 30; i++) w.update(DT, { ...IDLE, move: { x: -1, y: 0 } });
    expect(w.player.pos.x).toBeLessThan(START.x - 3);
    const x = w.player.pos.x;
    until(w, () => false, 1);
    expect(w.player.pos.x).toBeGreaterThan(x + 3);
  });
});

describe('막힌 사격선', () => {
  it('화살이 모서리에 걸리는 자리에서는 쏘지 않고 더 움직여서 잡는다', () => {
    // 0.3의 장시간 테스트에서 실제로 멈췄던 모양: 두 나무 사이로 조준선은 보이지만 화살 폭은 지나지 못한다.
    const w = field([['wraith', 4, 0]]);
    for (const [x, y] of [[2, 0], [2, 1], [2, -1]]) w.map.collision.set(Math.floor(START.x) + x, Math.floor(START.y) + y, { shape: 'circle', r: 0.44, blocksShots: true });
    const [m] = w.monsters;
    m.update = () => undefined;
    w.toggleAutoHunt();
    expect(until(w, () => !m.alive, 15)).toBeLessThan(15);
  });
});

describe('기준점 복귀', () => {
  it('정확히 범위 안이면 유지하고, 넘으면 대상을 포기하고 복귀한 뒤 다시 찾는다', () => {
    for (const radius of HUNTING_RADII.filter((r) => r < 70)) {
      const w = field([['dokkaebi', radius - 2, 3]]);
      w.autoHunt.config.huntingRadius = radius;
      w.toggleAutoHunt();
      w.player.pos = { x: START.x + radius - 0.1, y: START.y };
      w.update(DT, IDLE);
      expect(w.autoHunt.state).toBe('attack');
      expect(w.autoHunt.target).not.toBeNull();

      w.player.pos = { x: START.x + radius + 1, y: START.y };
      w.playerShots = [];
      w.update(DT, IDLE);
      expect(w.autoHunt.state).toBe('return');
      expect(w.autoHunt.target).toBeNull();

      // 범위 안으로 들어온 것만으로는 끝나지 않고, 기준점에 닿을 때까지 쏘지 않는다.
      w.player.stats = { ...w.player.stats, maxHp: 1e6 };
      w.player.hp = 1e6;
      const took = until(w, () => w.autoHunt.state !== 'return', 30, () => {
        if (w.autoHunt.state === 'return') expect(w.playerShots).toHaveLength(0);
      });
      expect(took).toBeLessThan(30);
      expect(fromAnchor(w)).toBeLessThan(0.7);
      expect(until(w, () => w.autoHunt.target !== null, 1)).toBeLessThan(1);
    }
  });

  it('복귀를 끄면 범위를 벗어나도 복귀 상태가 되지 않는다', () => {
    const w = field([]);
    w.autoHunt.config.returnToAnchor = false;
    w.toggleAutoHunt();
    w.player.pos.x += 60;
    w.update(DT, IDLE);
    expect(w.autoHunt.state).toBe('patrol');
  });
});

describe('장시간 반복', () => {
  // 실제 숲 맵에서 게임 시간 30분씩. 범위 이탈과 끼임, 사냥 중단이 없는지 본다.
  const cases: [number, number, Vec2 | null][] = [[1, 50, null], [2, 20, null], [3, 20, { x: 12.5, y: 50.5 }], [4, 100, { x: 60.5, y: 12.5 }], [5, 50, { x: 6.5, y: 40.5 }], [6, 20, { x: 38.5, y: 36.5 }]];
  it.each(cases)('시드 %i, %i칸 범위에서 30분 동안 멈추지 않고 사냥한다', (seed, radius, at) => {
    const w = new World(createZoneMap('forest'), seededRandom(seed));
    const { collision } = w.map;
    if (at) {
      w.player.pos = { ...at };
      collision.resolve(w.player.pos, w.player.radius);
    }
    w.autoHunt.config.huntingRadius = radius;
    w.toggleAutoHunt();
    const kills = [0, 0, 0];
    let deaths = 0;
    let far = 0;
    let still = 0;
    let longestStill = 0;
    let from = { ...w.player.pos };
    const seen = new Set<AutoHuntState>();
    for (let i = 0; i < 30 * 60 * 30; i++) {
      w.update(DT, IDLE);
      for (const e of w.drainEvents()) {
        if (e.type === 'monsterDeath') kills[Math.floor(i / 18000)]++;
        if (e.type !== 'playerDeath') continue;
        deaths++;
        w.revivePlayer();
        w.toggleAutoHunt();
      }
      seen.add(w.autoHunt.state);
      far = Math.max(far, fromAnchor(w));
      if (collision.pointBlocked(w.player.pos, 'walk')) throw new Error(`장애물 안에 있다: ${JSON.stringify(w.player.pos)}`);
      // 쏘지도 움직이지도 않는 시간
      if (dist(from, w.player.pos) > 0.4 || w.autoHunt.state === 'attack') {
        from = { ...w.player.pos };
        still = 0;
      } else longestStill = Math.max(longestStill, (still += DT));
    }
    console.log(`시드 ${seed}, ${radius}칸: 처치 ${kills.join('/')}, 사망 ${deaths}, 레벨 ${w.player.level}, 최대 거리 ${far.toFixed(1)}, 최장 정지 ${longestStill.toFixed(1)}초, 상태 ${[...seen]}`);
    for (const k of kills) expect(k).toBeGreaterThan(80);
    expect(far).toBeLessThanOrEqual(radius + 0.2);
    expect(longestStill).toBeLessThan(3);
  }, 60000);
});
