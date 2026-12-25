import { describe, expect, it } from 'vitest';
import { Player } from '../../src/characters/Player';
import { rollDamage } from '../../src/combat/damage';
import { Projectile } from '../../src/combat/Projectile';
import { findTarget } from '../../src/combat/targeting';
import type { GameMap } from '../../src/data/gameMap';
import { MONSTERS, MONSTER_RESPAWN_SEC, type MonsterType } from '../../src/data/monsters';
import { expToNext } from '../../src/data/levels';
import { PLAYER, statsForLevel } from '../../src/data/player';
import { classDef } from '../../src/data/classes';
import { CollisionMap } from '../../src/systems/CollisionMap';
import { dist, type Vec2 } from '../../src/systems/math';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };

function arena(spawns: { type: MonsterType; pos: Vec2 }[], start: Vec2 = { x: 15.5, y: 15.5 }, rand = () => 0.5): World {
  const map: GameMap = {
    size: 60, ground: [], props: [], decor: [], spawns, playerStart: start, collision: new CollisionMap(60, 60),
  };
  return new World(map, rand);
}

function run(world: World, seconds: number, intent: PlayerIntent = IDLE): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    world.update(1 / 60, intent);
    events.push(...world.drainEvents());
  }
  return events;
}

const shot = (over: Partial<ConstructorParameters<typeof Projectile>[0]> = {}) =>
  new Projectile({
    kind: 'arrow', pos: { x: 1, y: 5 }, dir: { x: 1, y: 0 }, speed: 15, range: 8, radius: 0.1, attack: 10, pierce: false,
    ...over,
  });
const dummy = (x: number, y = 5) => ({ pos: { x, y }, radius: 0.3, alive: true });

describe('화살', () => {
  const map = new CollisionMap(20, 10);

  it('한 프레임에 크게 움직여도 적을 건너뛰지 않고 가장 가까운 적만 맞힌다', () => {
    const near = dummy(4);
    const far = dummy(6);
    const p = shot();
    expect(p.update(0.5, map, [far, near])).toEqual([near]);
    expect(p.alive).toBe(false);
  });

  it('관통 화살은 여러 적을 한 번씩만 맞힌다', () => {
    const targets = [dummy(3), dummy(5)];
    const p = shot({ pierce: true });
    const hits = Array.from({ length: 60 }, () => p.update(1 / 60, map, targets)).flat();
    expect(hits).toEqual(targets);
  });

  it('나무에 막히면 뒤의 적을 맞히지 못한다', () => {
    const blocked = new CollisionMap(20, 10);
    blocked.set(3, 4, { shape: 'circle', r: 0.5, blocksShots: true });
    const p = shot({ pos: { x: 1, y: 4.5 } });
    expect(p.update(0.5, blocked, [dummy(6, 4.5)])).toEqual([]);
    expect(p.alive).toBe(false);
  });

  it('사거리를 넘으면 사라진다', () => {
    const p = shot({ range: 3 });
    for (let i = 0; i < 30; i++) p.update(1 / 60, map, []);
    expect(p.alive).toBe(false);
    expect(p.pos.x).toBeCloseTo(4);
  });
});

describe('대상 선택과 피해', () => {
  it('막힌 적보다 쏠 수 있는 적을 고른다', () => {
    const map = new CollisionMap(20, 10);
    map.set(3, 4, { shape: 'circle', r: 0.4, blocksShots: true });
    const hidden = dummy(4.5, 4.5);
    const open = dummy(1.5, 9);
    expect(findTarget({ x: 1.5, y: 4.5 }, [hidden, open], 6, map)).toBe(open);
  });

  it('방어력이 높아도 최소 1의 피해를 준다', () => {
    expect(rollDamage(5, 100, () => 0.5)).toBe(1);
    expect(rollDamage(20, 5, () => 0.5)).toBe(15);
  });
});

describe('공격', () => {
  it('자동 공격이 꺼져 있으면 쏘지 않고, 켜면 사거리 안의 적을 쏜다', () => {
    const world = arena([{ type: 'dokkaebi', pos: { x: 21, y: 15.5 } }]);
    world.player.autoAttack = false;
    world.update(1 / 60, IDLE);
    expect(world.playerShots).toHaveLength(0);
    world.player.autoAttack = true;
    world.update(1 / 60, IDLE);
    expect(world.playerShots).toHaveLength(1);
    expect(world.playerShots[0].dir.x).toBeCloseTo(1, 1);
  });

  it('수동 공격은 적이 없어도 바라보는 방향으로 나가며 쿨타임을 지킨다', () => {
    const world = arena([]);
    let fired = 0;
    let last = 0;
    for (let t = 0; t < 2.2; t += 1 / 60) {
      world.update(1 / 60, { ...IDLE, attack: true });
      if (world.player.animSerial > last) fired++;
      last = world.player.animSerial;
    }
    expect(fired).toBeGreaterThanOrEqual(3);
    expect(fired).toBeLessThanOrEqual(Math.floor(2.2 / PLAYER.attackCooldown) + 1);
  });

  it('스킬은 MP와 쿨타임을 소모하고 부족하면 실패를 알린다', () => {
    const world = arena([]);
    const mp = world.player.mp;
    world.update(1 / 60, { ...IDLE, skill: true });
    expect(world.player.mp).toBeCloseTo(mp - classDef('archer').basicSkill.mpCost, 0);
    expect(world.playerShots[0].kind).toBe('piercingArrow');
    world.update(1 / 60, { ...IDLE, skill: true });
    expect(world.drainEvents()).toContainEqual({ type: 'skillFailed', reason: 'cooldown' });
    world.player.skillCooldown = 0;
    world.player.mp = 3;
    world.update(1 / 60, { ...IDLE, skill: true });
    expect(world.drainEvents()).toContainEqual({ type: 'skillFailed', reason: 'mp' });
  });
});

describe('치명타와 스킬 동작', () => {
  it('치명타는 더 큰 피해를 주고 사건에 표시된다', () => {
    const first = (roll: number) => {
      const world = arena([{ type: 'goat', pos: { x: 19, y: 15.5 } }], undefined, () => roll);
      return run(world, 0.6).find((e) => e.type === 'damage' && e.target === 'monster');
    };
    const normal = first(0.5);
    const crit = first(0.1);
    if (normal?.type !== 'damage' || crit?.type !== 'damage') throw new Error('피해가 발생하지 않았다');
    expect(normal.crit).toBe(false);
    expect(crit.crit).toBe(true);
    expect(crit.amount).toBeGreaterThan(normal.amount);
  });

  it('스킬과 기본 공격은 서로 다른 동작을 쓴다', () => {
    const world = arena([]);
    world.update(1 / 60, { ...IDLE, attack: true });
    expect(world.player.anim).toBe('shoot');
    world.update(1 / 60, { ...IDLE, skill: true });
    expect(world.player.anim).toBe('skill');
  });
});

describe('몬스터', () => {
  it('탐지 범위 밖에서는 쫓지 않고, 안에서는 다가와 공격한다', () => {
    for (const type of Object.keys(MONSTERS) as MonsterType[]) {
      const world = arena([{ type, pos: { x: 15.5 + MONSTERS[type].detectRange + 3, y: 15.5 } }]);
      world.player.autoAttack = false;
      run(world, 1);
      expect(world.monsters[0].state).toBe('idle');

      world.player.pos = { x: world.monsters[0].pos.x - MONSTERS[type].detectRange + 0.3, y: 15.5 };
      world.player.stats.maxHp = 5000;
      world.player.hp = 5000;
      const events = run(world, 6);
      expect(events.some((e) => e.type === 'damage' && e.target === 'player')).toBe(true);
    }
  });

  it('사이에 물이 있으면 돌아서 쫓아온다', () => {
    const world = arena([{ type: 'rabbit', pos: { x: 19.5, y: 15.5 } }]);
    for (let y = 12; y <= 18; y++) world.map.collision.set(17, y, { shape: 'box', r: 0.5, blocksShots: false });
    world.player.autoAttack = false;
    run(world, 6);
    expect(dist(world.monsters[0].pos, world.player.pos)).toBeLessThan(1.2);
  });

  it('예비 동작 중에 멀어지면 근접 공격을 피한다', () => {
    const world = arena([{ type: 'dokkaebi', pos: { x: 16.6, y: 15.5 } }]);
    world.player.autoAttack = false;
    while (world.monsters[0].state !== 'windup') world.update(1 / 60, IDLE);
    run(world, 0.8, { ...IDLE, move: { x: -1, y: 0 } });
    expect(world.player.hp).toBe(world.player.maxHp);
  });

  it('죽으면 경험치와 골드를 떨어뜨리고, 주인공이 얻고, 나중에 다시 나타난다', () => {
    const world = arena([{ type: 'rabbit', pos: { x: 25.5, y: 15.5 } }]);
    world.player.pos = { x: 20, y: 15.5 };
    const events = run(world, 5);
    expect(events.filter((e) => e.type === 'monsterDeath')).toHaveLength(1);
    expect(world.player.exp).toBe(MONSTERS.rabbit.exp);
    expect(world.player.gold).toBeGreaterThanOrEqual(MONSTERS.rabbit.gold[0]);
    expect(world.monsters).toHaveLength(0);
    world.player.pos = { x: 5, y: 5 };
    run(world, MONSTER_RESPAWN_SEC + 1);
    expect(world.monsters).toHaveLength(1);
  });
});

describe('성장과 사망', () => {
  it('레벨업하면 능력치가 오르고 체력과 기력이 가득 찬다', () => {
    const p = new Player({ x: 0, y: 0 });
    p.hp = 10;
    expect(p.gainExp(expToNext(1) + expToNext(2) + 5)).toBe(2);
    expect(p.level).toBe(3);
    expect(p.exp).toBe(5);
    expect(p.stats).toEqual({ ...statsForLevel(3), maxHp: 104 });
    expect(p.stats.attack).toBeGreaterThan(statsForLevel(1).attack);
    expect(p.hp).toBe(p.maxHp);
  });

  it('HP가 0이 되면 사망해 조작이 막히고, 부활하면 시작 지점에서 회복된다', () => {
    const world = arena([{ type: 'dokkaebi', pos: { x: 17, y: 15.5 } }]);
    world.player.autoAttack = false;
    world.player.gold = 77;
    const events = run(world, 30);
    expect(events.filter((e) => e.type === 'playerDeath')).toHaveLength(1);
    expect(world.player.alive).toBe(false);
    const at = { ...world.player.pos };
    run(world, 0.5, { move: { x: 1, y: 0 }, attack: true, skill: true });
    expect(world.player.pos).toEqual(at);
    expect(world.playerShots).toHaveLength(0);
    world.revivePlayer();
    expect(world.player.hp).toBe(world.player.maxHp);
    expect(world.player.pos).toEqual(world.map.playerStart);
    expect(world.player.gold).toBe(77);
  });
});
