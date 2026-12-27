import { describe, expect, it } from 'vitest';
import { TOWN, TOWN_ID } from '../../src/data/town';
import { AREAS, areaLevel, areaOf, areasIn, homeless, onMap, viewShape, VIEWS } from '../../src/data/worldMap';
import { ZONES } from '../../src/data/zones';

/** 테두리 안에 점이 드는지. 길은 M, L, Z로만 되어 있다 */
function inside(d: string, x: number, y: number): boolean {
  let hit = false;
  for (const ring of d.split('Z').filter(Boolean)) {
    const pts = ring.slice(1).split('L').map((p) => p.split(' ').map(Number));
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [[ax, ay], [bx, by]] = [pts[i], pts[j]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
    }
  }
  return hit;
}
const peninsula = VIEWS.find((v) => v.id === 'peninsula')!;
const shape = viewShape('peninsula');
const where = (lon: number, lat: number) => {
  const { left, top } = onMap(peninsula, [lon, lat]);
  return Object.keys(shape.paths).filter((id) => inside(shape.paths[id], (left / 100) * shape.width, (top / 100) * shape.height));
};

describe('팔도 지도', () => {
  it('사냥터 열 곳과 마을이 꼭 한 고장에 딸려 있다', () => {
    expect(homeless()).toEqual([]);
    for (const z of ZONES) expect(areasIn('peninsula').filter((a) => a.zones.includes(z.id))).toHaveLength(1);
    expect(areaOf(TOWN_ID).id).toBe('gyeonggi');
    expect(areaOf('coast').id).toBe('gyeongsang');
  });

  it('한양과 여덟 도, 제주가 있고 바깥은 북방과 일본이다', () => {
    const list = areasIn('peninsula');
    expect(list.filter((a) => a.kind === 'province').map((a) => a.name).sort()).toEqual(['강원도', '경기도', '경상도', '전라도', '충청도', '평안도', '함경도', '황해도'].sort());
    expect(list.filter((a) => a.kind === 'capital').map((a) => a.id)).toEqual(['hanyang']);
    expect(list.find((a) => a.id === 'jeju')).toMatchObject({ kind: 'special', route: 'boat', stage: 'locked' });
    expect(areasIn('northeast').filter((a) => a.stage === 'locked').map((a) => a.id)).toEqual(['north', 'japan']);
    expect(areasIn('hanyang')).toHaveLength(8);
  });

  it('이름이 겹치지 않고, 잠긴 고장에는 사냥터가 없다', () => {
    expect(new Set(AREAS.map((a) => a.id)).size).toBe(AREAS.length);
    for (const a of AREAS) if (a.stage === 'locked') expect(a.zones).toEqual([]);
    for (const a of areasIn('peninsula')) if (a.stage === 'open') expect(a.zones.length).toBeGreaterThan(0);
  });

  it('권장 레벨은 사냥터에서 나온다', () => {
    const by = (id: string) => areaLevel(AREAS.find((a) => a.id === id)!);
    expect(by('gangwon')).toEqual([201, 400]);
    expect(by('hanyang')).toEqual([901, 1000]);
    expect(by('jeju')).toBeNull();
  });

  it('이름표와 산, 길이 모두 지도 안에 있다', () => {
    for (const v of VIEWS) {
      const { bounds: b } = v;
      const points = [...areasIn(v.id).flatMap((a) => [a.at, ...(a.seat ? [a.seat.at] : [])]), ...v.marks.map((m) => m.at), ...v.lines.flatMap((l) => [...l.via])];
      for (const [lon, lat] of points) expect(lon > b.west && lon < b.east && lat > b.south && lat < b.north, `${v.id} ${lon},${lat}`).toBe(true);
    }
  });

  it('테두리가 실제 자리와 맞는다: 감영과 이름난 고을', () => {
    for (const a of areasIn('peninsula')) if (a.seat && a.id !== 'gyeonggi') expect(where(...(a.seat.at as [number, number])), a.name).toContain(a.id);
    // 지금과 도가 다른 고을을 옛 도로 되돌렸다
    expect(where(126.55, 37.97)).toEqual(['gyeonggi']); // 개성
    expect(where(129.35, 36.98)).toEqual(['gangwon']); // 울진
    expect(where(127.49, 36.1)).toEqual(['jeolla']); // 금산
    expect(where(127.4, 39.1)).toEqual(['hamgyeong']); // 원산 근처
    expect(where(130.87, 37.5)).toEqual(['gangwon']); // 울릉도
    expect(where(131.87, 37.24)).toEqual(['gangwon']); // 독도
    expect(where(130.6, 39)).toEqual([]); // 동해
  });

  it('고장마다 그림이 있고, 게임이 받는 자리에도 같은 그림이 있다', () => {
    const files = (all: Record<string, unknown>, head: string) => Object.keys(all).map((f) => f.split('/').pop()!.slice(head.length, -5)).sort();
    const names = [...VIEWS.map((v) => v.id as string), ...AREAS.filter((a) => a.kind !== 'district' && a.id !== 'joseon').map((a) => `scene_${a.id}`)].sort();
    expect(files(import.meta.glob('../../art/world/*.webp'), '')).toEqual(names);
    expect(files(import.meta.glob('../../public/assets/world-*.webp'), 'world-')).toEqual(names);
  });

  it('고장마다 사실과 창작을 나누어 적는다', () => {
    for (const a of AREAS) {
      if (a.id === 'joseon') continue;
      expect(a.lore.length, a.name).toBeGreaterThan(0);
      expect(a.planned.length, a.name).toBeGreaterThan(0);
      if (a.kind !== 'district') expect(a.facts.length, a.name).toBeGreaterThan(0);
    }
  });

  it('역참 관리인이 팔도 지도를 편다', () => {
    const station = TOWN.npcs.find((n) => n.id === 'station')!;
    expect(station.actions.map((a) => a.do)).toEqual(['world', 'return', 'menu', 'go']);
    expect(TOWN.npcs).toHaveLength(8);
  });
});
