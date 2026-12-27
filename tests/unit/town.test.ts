import { describe, expect, it } from 'vitest';
import { VARIANTS } from '../../src/assets/manifest/environment';
import { createTownMap, createZoneMap, isBuilding } from '../../src/data/gameMap';
import { TOWN_OPEN } from '../../src/data/features';
import { TALK_RANGE, TOWN, TOWN_ID } from '../../src/data/town';
import { ZONES } from '../../src/data/zones';
import { FlowField } from '../../src/systems/FlowField';
import { dist, seededRandom } from '../../src/systems/math';
import { snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const DT = 1 / 60;
function run(w: World, seconds: number, intent = IDLE): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    w.update(DT, intent);
    events.push(...w.drainEvents());
  }
  return events;
}
const newWorld = () => new World(createZoneMap('forest'), seededRandom(3));
/** 서버로 보낼 기록을 모으는 흉내 */
function withLedger(w: World): unknown[] {
  const log: unknown[] = [];
  (w as unknown as { ledger: unknown }).ledger = { record: (e: unknown) => log.push(e) };
  return log;
}

describe('청운마을', () => {
  it('운영 빌드에서는 꺼져 있고, 그때 첫 사냥터에는 마을로 가는 문이 없다', () => {
    expect(TOWN_OPEN).toBe(false);
    expect(createZoneMap('forest').portals!.map((p) => p.to)).toEqual(['field']);
  });

  it('주민 여덟 명이 모두 설 수 있는 자리에 있고, 입구에서 걸어가 말을 걸 수 있다', () => {
    const map = createTownMap('forest');
    expect(TOWN.npcs.map((n) => n.id).sort()).toEqual(['board', 'grocer', 'inn', 'keeper', 'master', 'pedlar', 'smith', 'station']);
    const reach = new FlowField(map.collision);
    reach.update(map.playerStart);
    for (const n of TOWN.npcs) {
      expect(map.props.some((p) => !isBuilding(p.type) && p.tx === Math.floor(n.pos.x) && p.ty === Math.floor(n.pos.y)), n.role).toBe(false);
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach.distanceAt(Math.floor(n.pos.x) + dx, Math.floor(n.pos.y) + dy) < Infinity);
      expect(near, n.role).toBe(true);
    }
    expect(map.spawns).toEqual([]);
    for (const p of [...map.props, ...map.decor]) expect(VARIANTS[p.type]?.length, p.type).toBeGreaterThan(0);
  });

  it('주민을 누르면 걸어가 말을 걸고, 직접 움직이면 그만둔다', () => {
    const w = newWorld();
    w.goTown();
    w.drainEvents();
    for (const npc of TOWN.npcs) {
      w.approach(npc);
      const talks = run(w, 14).filter((e) => e.type === 'talk');
      expect(talks.map((e) => e.type === 'talk' && e.npc.id), npc.role).toEqual([npc.id]);
      expect(dist(w.player.pos, npc.pos)).toBeLessThanOrEqual(TALK_RANGE);
      expect(w.nearNpc).toBe(npc);
    }
    w.approach(TOWN.npcs[0]);
    run(w, 0.2);
    expect(run(w, 0.1, { ...IDLE, move: { x: 0, y: 1 } })).toEqual([]);
    expect(run(w, 10).filter((e) => e.type === 'talk')).toEqual([]);
  });

  it('마을에서는 몬스터도 싸움도 자동사냥도 없고, 저장되는 사냥터는 떠나온 곳이다', () => {
    const w = newWorld();
    w.travel('field');
    const before = snapshot(w);
    w.autoHunt.start(w.player.pos);
    expect(w.goTown()).toBe('ok');
    expect(w.goTown()).toBe('same');
    expect(w.autoHunt.enabled).toBe(false);
    w.toggleAutoHunt();
    expect(w.autoHunt.enabled).toBe(false);
    run(w, 3, { ...IDLE, attack: true, skill: true, slot: 0 });
    expect(w.monsters).toEqual([]);
    expect(w.playerShots).toEqual([]);
    expect(w.zone!.id).toBe('field');
    const after = snapshot(w);
    expect({ ...after, savedAt: 0 }).toEqual({ ...before, savedAt: 0 });
  });

  it('마을에 다녀와도 서버에는 사냥터를 옮길 때만 알린다', () => {
    const w = newWorld();
    const log = withLedger(w);
    w.goTown();
    expect(w.travel('forest')).toBe('ok');
    expect(w.inTown).toBe(false);
    expect(log).toEqual([]);
    w.goTown();
    expect(w.travel('valley')).toBe('ok');
    expect(log).toEqual([['zone', 'valley']]);
    expect(w.previousZone).toBe('forest');
  });

  it('준보스를 두고 마을로 가면 준보스가 떠나고, 돌아와도 대기 시간이 이어진다', () => {
    const w = newWorld();
    const log = withLedger(w);
    const bosses = w.bosses!;
    expect(w.summonBoss(ZONES[0].midBoss.type)).toBe(true);
    w.goTown();
    expect(log).toEqual([['gone']]);
    expect(bosses.active).toBeNull();
    w.travel('forest');
    expect(w.bosses).toBe(bosses);
    expect((bosses as unknown as { cooldown: number }).cooldown).toBeGreaterThan(0);
    w.goTown();
    w.travel('field');
    expect(w.bosses).not.toBe(bosses);
  });

  it('쓰러진 동안에는 마을로 갈 수 없고, 여관에서 쉬면 HP와 MP가 찬다', () => {
    const w = newWorld();
    w.player.hp = 1;
    w.rest();
    expect(w.player.hp).toBe(1);
    w.goTown();
    w.player.mp = 0;
    w.rest();
    expect([w.player.hp, w.player.mp]).toEqual([w.player.maxHp, w.player.stats.maxMp]);
    w.travel('forest');
    w.player.hp = 0;
    expect(w.canTravel(TOWN_ID)).toBe('dead');
    expect(w.goTown()).toBe('dead');
  });
});
