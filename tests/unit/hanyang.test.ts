import { describe, expect, it } from 'vitest';
import { NPC_IMAGES, WALK_IMAGES, npcKey } from '../../src/assets/manifest/town';
import { VARIANTS } from '../../src/assets/manifest/environment';
import atlas from '../../src/assets/atlas.json';
import { createTownMap, createZoneMap, isBuilding } from '../../src/data/gameMap';
import { TALK_RANGE, TOWNS, TOWN_ID, npcTouch, townDef } from '../../src/data/town';
import { AREAS, areaOf } from '../../src/data/worldMap';
import { walkerAt } from '../../src/systems/walkers';
import { FlowField } from '../../src/systems/FlowField';
import { toScreen } from '../../src/systems/iso';
import { dist, seededRandom } from '../../src/systems/math';
import { snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';
import { fromTownMap, onTownMap } from '../../src/ui/mapMarks';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
function run(w: World, seconds: number, done: (e: WorldEvent) => boolean = () => false): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds && !events.some(done); t += 1 / 60) {
    w.update(1 / 60, IDLE);
    events.push(...w.drainEvents());
  }
  return events;
}
const newWorld = () => new World(createZoneMap('forest'), seededRandom(3));
const jongno = townDef('jongno');

describe.each(TOWNS.map((t) => [t.name, t] as const))('%s', (_, town) => {
  const map = createTownMap('forest', town.id);
  const reach = new FlowField(map.collision);
  reach.update(map.playerStart);

  it('주민은 빈자리에 서 있고 문과 주민 모두 걸어서 닿는다', () => {
    for (const n of town.npcs) {
      const [x, y] = [Math.floor(n.pos.x), Math.floor(n.pos.y)];
      expect(map.props.some((p) => !isBuilding(p.type) && p.tx === x && p.ty === y), n.role).toBe(false);
      expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach.distanceAt(x + dx, y + dy) < Infinity), n.role).toBe(true);
    }
    for (const g of town.gates) for (const p of [g.pos, g.arrive ?? g.pos]) expect(reach.distanceAt(Math.floor(p.x), Math.floor(p.y)), JSON.stringify(g)).toBeLessThan(Infinity);
    for (const p of [...map.props, ...map.decor]) expect(VARIANTS[p.type]?.length, p.type).toBeGreaterThan(0);
  });

  it('주민을 누르는 자리가 서로 겹치지 않는다', () => {
    const boxes = town.npcs.map((n) => { const { x, y } = toScreen(n.pos), t = npcTouch(n); return { id: n.id, l: x - t.width / 2, r: x + t.width / 2, t: y - t.above, b: y + t.below }; });
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `${a.id} ${b.id}`).toBe(false)));
  });

  it('집과 주민과 이름 붙인 시설이 모두 넓은 지도 안에 있고, 누른 자리는 칸으로 되돌아온다', () => {
    for (const pos of [...town.npcs.map((n) => n.pos), ...town.places.map((p) => p.pos), ...town.gates.map((g) => g.pos)]) {
      const { left, top } = onTownMap(town, pos);
      for (const v of [left, top]) expect(v > 1 && v < 99, JSON.stringify(pos)).toBe(true);
      const back = fromTownMap(town, left / 100, top / 100);
      expect(dist(back, pos)).toBeLessThan(1e-6);
    }
  });

  it('데려다주는 주민과 가는 마을이 모두 있다', () => {
    for (const a of town.npcs.flatMap((n) => n.actions)) {
      if (a.do === 'guide') expect(town.npcs.some((n) => n.id === a.npc), a.npc).toBe(true);
      if (a.do === 'go') expect(TOWNS.some((t) => t.id === a.to && t !== town), a.to).toBe(true);
    }
  });

  it('쓰는 그림이 모두 묶음에 들어 있다', () => {
    const packed = new Set(town.pages.flatMap((p) => Object.keys((atlas.pages as Record<string, object>)[p])));
    for (const n of town.npcs) for (let i = 0; i < 4; i++) expect(packed.has(npcKey(n.id, i)) && npcKey(n.id, i) in NPC_IMAGES, n.id).toBe(true);
    if (town.walkers.length) for (const k of Object.keys(WALK_IMAGES)) expect(packed.has(k), k).toBe(true);
    const world = new Set(Object.keys((atlas.pages as Record<string, object>).world));
    for (const b of town.terrain.buildings) for (const k of VARIANTS[b.type]) expect(packed.has(k) || world.has(k), k).toBe(true);
    for (const [type] of town.terrain.landmarks) for (const k of VARIANTS[type]) expect(packed.has(k) || world.has(k) || (atlas.pages.townsfolk as object as Record<string, unknown>)[k] || (atlas.pages.town as object as Record<string, unknown>)[k], k).toBeTruthy();
  });
});

describe('한양 종로', () => {
  it('종로 시장과 종루 광장에 필요한 기능이 모두 있다', () => {
    const has = (kind: string) => jongno.npcs.flatMap((n) => n.actions).filter((a) => a.do === kind);
    expect(has('shop').map((a) => a.do === 'shop' && a.tab).sort()).toEqual(['book', 'equipment', 'goods', 'sell', 'sell']);
    expect(has('menu').map((a) => a.do === 'menu' && a.tab)).toEqual(expect.arrayContaining(['board', 'rank', 'pedlar', 'zone', 'skill']));
    expect(has('world')).toHaveLength(1);
    expect(has('talk').length).toBeGreaterThanOrEqual(5);
  });

  it('종루 아래로 네 방향 모두 지나갈 수 있고 네 귀퉁이는 막혀 있다', () => {
    const { collision } = createTownMap('forest', 'jongno');
    for (let i = -4; i <= 4; i++) expect(collision.isOpen(17 + i, 24) && collision.isOpen(17, 24 + i), `${i}`).toBe(true);
    for (const [dx, dy] of [[-3, -3], [2, -3], [-2, 2], [3, 3]]) expect(collision.isOpen(17 + dx, 24 + dy)).toBe(false);
  });

  it('개천은 광통교로만 건넌다', () => {
    const { ground, size, props } = createTownMap('forest', 'jongno');
    const bridge = ground.flatMap((g, i) => (g === 'bridge' ? [i % size] : []));
    expect([Math.min(...bridge), Math.max(...bridge)]).toEqual([15, 19]);
    expect(props.some((p) => p.type === 'rail')).toBe(false);
  });

  it.each(TOWNS)('$name: 주민마다 걸어가 말을 걸고, 지도의 길이 실제로 걷는 길과 같다', (town) => {
    const w = newWorld();
    w.goTown(town.id);
    for (const npc of town.npcs) {
      const route = w.routeTo(npc);
      expect(route.length, npc.role).toBeGreaterThan(0);
      for (const p of route) expect(w.map.collision.isOpen(Math.floor(p.x), Math.floor(p.y)), npc.role).toBe(true);
      w.approach(npc);
      const events = run(w, 40, (e) => e.type === 'talk' || e.type === 'errandFailed');
      expect(events.filter((e) => e.type === 'talk').map((e) => e.type === 'talk' && e.npc.id)).toEqual([npc.id]);
      expect(dist(w.player.pos, npc.pos)).toBeLessThanOrEqual(TALK_RANGE);
    }
  });

  it('길이 막힌 주민에게는 길을 그리지 않는다', () => {
    const w = newWorld();
    w.goTown('jongno');
    for (let x = 0; x < jongno.size; x++) w.map.collision.set(x, 44, { shape: 'box', blocksShots: true } as never);
    expect(w.routeTo(jongno.npcs[0])).toEqual([]);
  });

  it.each(TOWNS)('$name: 오가는 사람은 늘 지나갈 수 있는 자리에 있고 끊기지 않고 걷는다', (town) => {
    const { collision } = createTownMap('forest', town.id);
    for (const def of town.walkers) {
      let last = walkerAt(def, 0).pos;
      for (let t = 0; t < 120; t += 0.1) {
        const { pos, dir } = walkerAt(def, t);
        expect(collision.isOpen(Math.floor(pos.x), Math.floor(pos.y)), `${def.look} ${pos.x.toFixed(1)},${pos.y.toFixed(1)}`).toBe(true);
        expect(dist(pos, last)).toBeLessThan(0.3);
        expect(Math.hypot(dir.x, dir.y)).toBeCloseTo(1);
        last = pos;
      }
    }
  });
});

describe('청운마을과 한양을 오가기', () => {
  it('사람과 짐은 그대로이고, 저장되는 사냥터와 서버 기록도 바뀌지 않는다', () => {
    const w = newWorld();
    w.travel('field');
    w.player.gold = 321;
    const log: unknown[] = [];
    (w as unknown as { ledger: unknown }).ledger = { record: (e: unknown) => log.push(e) };
    const before = { ...snapshot(w), savedAt: 0 };
    expect(w.goTown()).toBe('ok');
    expect(w.goTown('jongno')).toBe('ok');
    expect(w.map.town!.id).toBe('jongno');
    expect(w.goTown('jongno')).toBe('same');
    expect(w.canTravel(TOWN_ID)).toBe('ok');
    expect(w.goTown()).toBe('ok');
    expect(w.map.town!.id).toBe(TOWN_ID);
    // 한양에서 오면 동쪽 길로 들어선다
    expect(w.player.pos.x).toBeGreaterThan(38);
    expect({ ...snapshot(w), savedAt: 0 }).toEqual(before);
    expect(log).toEqual([]);
    expect(w.travel('field')).toBe('ok');
    expect(w.inTown).toBe(false);
  });

  it('문 앞에 서 있으면 그 마을로 넘어간다', () => {
    const pairs = TOWNS.flatMap((t) => t.gates.flatMap((g) => (g.to ? [[t.id, g.to] as const] : [])));
    expect(pairs).toHaveLength(10);
    for (const [from, to] of pairs) {
      const w = newWorld();
      w.goTown(from);
      w.drainEvents();
      w.player.pos = { ...townDef(from).gates.find((g) => g.to === to)!.pos };
      expect(run(w, 5, (e) => e.type === 'portal').filter((e) => e.type === 'portal')).toEqual([{ type: 'portal', to }]);
    }
  });

  it('도착한 자리에서 바로 다시 넘어가지 않는다', () => {
    const w = newWorld();
    for (const id of ['jongno', TOWN_ID, 'sungnyemun', 'hangang', 'sungnyemun', 'jongno', 'yukjo', 'jongno', 'hunryeon', 'jongno', 'sungnyemun', TOWN_ID, 'jongno'] as const) {
      w.goTown(id);
      expect(run(w, 5).filter((e) => e.type === 'portal'), id).toEqual([]);
    }
  });

  it('팔도 지도에서 한양에 딸리고, 걸을 수 있는 구역만 열려 있다', () => {
    expect(areaOf('jongno').id).toBe('hanyang');
    for (const id of ['sungnyemun', 'hangang', 'yukjo', 'hunryeon'] as const) expect(areaOf(id).id).toBe('hanyang');
    expect(areaOf(TOWN_ID).id).toBe('gyeonggi');
    expect(AREAS.filter((a) => a.kind === 'district' && a.stage === 'open').map((a) => a.id)).toEqual(['palace', 'office', 'market', 'training', 'community', 'storage', 'travel']);
    for (const a of AREAS.filter((d) => d.kind === 'district')) expect(a.stage === 'open').toBe(a.town !== undefined);
  });
});
