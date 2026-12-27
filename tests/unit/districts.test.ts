import { describe, expect, it } from 'vitest';
import { createTownMap, createZoneMap, footprint } from '../../src/data/gameMap';
import { REQUESTS } from '../../src/data/requests';
import { ROUTES } from '../../src/data/routes';
import { TOWNS, TOWN_ID, isTown, townDef, wayTo, type TownId } from '../../src/data/town';
import { AREAS } from '../../src/data/worldMap';
import { ZONES } from '../../src/data/zones';
import { FlowField } from '../../src/systems/FlowField';
import { dist, seededRandom } from '../../src/systems/math';
import { snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const newWorld = () => new World(createZoneMap('forest'), seededRandom(3));
/** 화면이 하듯 portal 이벤트마다 구역을 옮기며 걷는다. 지나온 구역을 돌려준다 */
function walk(w: World, seconds = 120, intent = IDLE): { seen: TownId[]; events: WorldEvent[] } {
  const seen: TownId[] = [];
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds && w.goal; t += 1 / 30) {
    w.update(1 / 30, intent);
    for (const e of w.drainEvents()) {
      events.push(e);
      if (e.type === 'portal' && isTown(e.to)) { w.goTown(e.to); seen.push(e.to); }
    }
  }
  return { seen, events };
}

describe('한양의 구역 사이를 걸어서 오간다', () => {
  it('가장 적게 지나는 길을 찾는다', () => {
    expect(wayTo(TOWN_ID, 'jongno')).toEqual(['sungnyemun', 'jongno']);
    expect(wayTo('hangang', 'hunryeon')).toEqual(['sungnyemun', 'jongno', 'hunryeon']);
    expect(wayTo('yukjo', 'yukjo')).toEqual([]);
  });

  it('어느 구역에서든 다른 모든 구역으로 이어지고, 문은 서로 마주 본다', () => {
    for (const a of TOWNS) for (const b of TOWNS) if (a !== b) expect(wayTo(a.id, b.id).at(-1), `${a.id} ${b.id}`).toBe(b.id);
    for (const t of TOWNS) for (const g of t.gates) if (g.to) {
      expect(townDef(g.to).gates.some((o) => o.to === t.id), `${g.to} ${t.id}`).toBe(true);
      expect(g.arrive && dist(g.arrive, g.pos)).toBeGreaterThan(2);
    }
  });

  it.each([[TOWN_ID, 'hangang'], ['hangang', 'yukjo'], ['yukjo', 'hunryeon'], ['hunryeon', TOWN_ID]] as const)('%s에서 %s까지 쉬지 않고 걸어 닿는다', (from, to) => {
    const w = newWorld();
    w.goTown(from);
    expect(w.journey(to)).toBe('going');
    expect(w.bound).toBe(to);
    const { seen, events } = walk(w);
    expect(seen).toEqual(wayTo(from, to));
    expect(events.some((e) => e.type === 'errandFailed')).toBe(false);
    expect([w.map.town!.id, w.bound, w.goal]).toEqual([to, null, null]);
  }, 20000);

  it('직접 움직이면 그만두고, 주민을 고르면 그쪽으로 바꾼다', () => {
    const w = newWorld();
    w.goTown('jongno');
    w.journey('hangang');
    w.update(0.1, { ...IDLE, move: { x: 1, y: 0 } });
    expect([w.bound, w.goal]).toEqual([null, null]);
    w.journey('hangang');
    const npc = townDef('jongno').npcs[0];
    w.approach(npc);
    expect([w.bound, w.heading]).toEqual([null, npc]);
    expect(walk(w).seen).toEqual([]);
  });

  it('걷던 길에서 벗어나 다른 곳으로 떠나면 이어 걷지 않는다', () => {
    const w = newWorld();
    w.goTown('hangang');
    w.journey('yukjo');
    w.goTown(TOWN_ID);
    expect([w.bound, w.goal]).toEqual([null, null]);
    w.journey('yukjo');
    w.travel('field');
    expect([w.bound, w.goal]).toEqual([null, null]);
    expect(w.journey('jongno')).toBe('refused');
  });

  it('길이 막히면 걷지 않고, 이미 있는 구역에는 가지 않는다', () => {
    const w = newWorld();
    w.goTown('jongno');
    expect(w.journey('jongno')).toBe('near');
    for (let x = 0; x < 56; x++) w.map.collision.set(x, 44, { shape: 'box', blocksShots: true } as never);
    expect(w.journey('yukjo')).toBe('blocked');
    expect(w.bound).toBeNull();
  });

  it('온 구역을 돌아도 저장되는 것은 바뀌지 않는다', () => {
    const w = newWorld();
    w.player.gold = 777;
    const before = { ...snapshot(w), savedAt: 0 };
    for (const t of [...TOWNS, ...TOWNS]) w.goTown(t.id);
    expect({ ...snapshot(w), savedAt: 0 }).toEqual(before);
  });
});

describe('성문과 담', () => {
  const across = (id: TownId, block: [x0: number, x1: number, y0: number, y1: number]) => {
    const map = createTownMap('forest', id);
    for (let x = block[0]; x <= block[1]; x++) for (let y = block[2]; y <= block[3]; y++) map.collision.set(x, y, { shape: 'box', blocksShots: true } as never);
    const flow = new FlowField(map.collision);
    flow.update(map.playerStart);
    return flow;
  };

  it('도성 안팎은 숭례문의 무지개문으로만 오간다', () => {
    const open = createTownMap('forest', 'sungnyemun').collision;
    for (let y = 24; y <= 30; y++) for (const x of [27, 28, 29]) expect(open.isOpen(x, y), `${x},${y}`).toBe(true);
    for (const x of [24, 25, 26, 30, 31, 32]) expect(open.isOpen(x, 27)).toBe(false);
    const flow = across('sungnyemun', [27, 29, 27, 27]);
    expect(flow.distanceAt(28, 10)).toBe(Infinity);
    for (const x of [1, 10, 45, 54]) expect(flow.distanceAt(x, 20), `${x}`).toBe(Infinity);
  });

  it('궁 안으로는 들어갈 수 없다', () => {
    const flow = across('yukjo', [0, -1, 0, -1]);
    for (let x = 1; x < 55; x++) for (let y = 1; y < 8; y++) expect(flow.distanceAt(x, y), `${x},${y}`).toBe(Infinity);
    expect(flow.distanceAt(28, 14)).toBeLessThan(Infinity);
  });

  it('강에는 들어갈 수 없고 선착장까지만 나간다', () => {
    const flow = across('hangang', [0, -1, 0, -1]);
    expect(flow.distanceAt(28, 40)).toBeLessThan(Infinity);
    for (let x = 0; x < 56; x++) for (let y = 43; y < 56; y++) expect(flow.distanceAt(x, y), `${x},${y}`).toBe(Infinity);
  });

  it('집과 담이 서로 겹치지 않는다', () => {
    // 성벽과 담은 끝을 맞대어 세우므로 가장자리에서 겹치는 것은 괜찮다
    const wall = new Set(['seong', 'gungdam', 'damx', 'damy']);
    for (const t of TOWNS) {
      const list = t.terrain.buildings;
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
        if (wall.has(a.type) && wall.has(b.type)) return;
        const [p, q] = [footprint(a.type), footprint(b.type)];
        expect(Math.abs(a.tx - b.tx) <= p[0] + q[0] && Math.abs(a.ty - b.ty) <= p[1] + q[1], `${t.id} ${a.type} ${a.tx},${a.ty} / ${b.type} ${b.tx},${b.ty}`).toBe(false);
      }));
    }
  });

  it('이미 있던 집이 차지하는 칸은 전과 같다', () => {
    expect([footprint('bellTower'), footprint('giwa'), footprint('choga'), footprint('tent')]).toEqual([[3, 3], [2, 2], [1, 1], [1, 1]]);
  });
});

describe('지역 이동과 의뢰', () => {
  it('팔도의 고장이 역참과 나루에 하나씩 나뉘어 있다', () => {
    const areas = AREAS.filter((a) => a.view !== 'hanyang' && !a.opens);
    expect(ROUTES.map((r) => r.area).sort()).toEqual(areas.map((a) => a.id).sort());
  });

  it('갈 곳이 있는 고장만 열려 있고, 한양 밖의 모든 사냥터에 닿는다', () => {
    const of = (id: string) => AREAS.find((a) => a.id === id)!;
    for (const r of ROUTES) expect(of(r.area).zones.length > 0, r.area).toBe(of(r.area).stage === 'open');
    expect(ROUTES.flatMap((r) => of(r.area).zones).sort()).toEqual(ZONES.map((z) => z.id).filter((id) => id !== 'hellgate').sort());
  });

  it('떠나는 화면은 역참 관리와 뱃사공에게서 열린다', () => {
    const by = TOWNS.flatMap((t) => t.npcs.flatMap((n) => n.actions.flatMap((a) => (a.do === 'routes' ? [`${t.id} ${n.id} ${a.by}`] : []))));
    expect(by).toEqual(['hangang postmaster horse', 'hangang ferryman boat']);
  });

  it('의뢰마다 들려줄 주민이 하나씩 있고 이야기와 할 일이 있다', () => {
    const told = TOWNS.flatMap((t) => t.npcs.flatMap((n) => n.actions.flatMap((a) => (a.do === 'request' ? [a.id] : []))));
    expect(told.sort()).toEqual(Object.keys(REQUESTS).sort());
    for (const [id, r] of Object.entries(REQUESTS)) expect(r.id === id && r.text.length > 20 && r.task.length > 5, id).toBe(true);
  });

  it('새 구역에서 이미 있는 기능을 쓸 수 있다', () => {
    const does = (id: TownId) => townDef(id).npcs.flatMap((n) => n.actions.map((a) => ('tab' in a ? `${a.do}:${a.tab}` : a.do)));
    expect(does('sungnyemun')).toEqual(expect.arrayContaining(['menu:storage', 'shop:goods', 'shop:sell']));
    expect(does('hangang')).toEqual(expect.arrayContaining(['routes', 'world', 'rest', 'shop:goods']));
    expect(does('yukjo')).toEqual(expect.arrayContaining(['request', 'menu:board']));
    expect(does('hunryeon')).toEqual(expect.arrayContaining(['menu:skill', 'menu:forge', 'menu:rank', 'shop:equipment', 'shop:book', 'shop:sell']));
  });
});
