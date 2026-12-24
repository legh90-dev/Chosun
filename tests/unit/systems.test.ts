import { describe, expect, it } from 'vitest';
import { createForestMap } from '../../src/data/forestMap';
import { CollisionMap } from '../../src/systems/CollisionMap';
import { FlowField } from '../../src/systems/FlowField';
import { groundToDir8, screenInputToGround8, toGround, toScreen } from '../../src/systems/iso';

describe('쿼터뷰 좌표', () => {
  it('지면과 화면 좌표가 서로 역변환된다', () => {
    const g = toGround(toScreen({ x: 3.25, y: -7.5 }));
    expect(g.x).toBeCloseTo(3.25);
    expect(g.y).toBeCloseTo(-7.5);
  });

  it('8방향 입력이 화면에서 같은 방향으로 보이고 속력이 같다', () => {
    for (let dir = 0; dir < 8; dir++) {
      const a = dir * (Math.PI / 4);
      const move = screenInputToGround8({ x: Math.cos(a) * 0.7, y: Math.sin(a) * 0.7 });
      expect(groundToDir8(move)).toBe(dir);
      expect(Math.hypot(move.x, move.y)).toBeCloseTo(1);
      const s = toScreen(move);
      expect(Math.sign(Math.round(s.x))).toBe(Math.sign(Math.round(Math.cos(a) * 10)));
      expect(Math.sign(Math.round(s.y))).toBe(Math.sign(Math.round(Math.sin(a) * 10)));
    }
  });

  it('입력이 없으면 움직이지 않는다', () => {
    expect(screenInputToGround8({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe('충돌', () => {
  it('원형 장애물과 상자 밖으로 밀려난다', () => {
    const map = new CollisionMap(10, 10);
    map.set(5, 5, { shape: 'circle', r: 0.3, blocksShots: true });
    map.set(2, 2, { shape: 'box', r: 0.5, blocksShots: false });
    const a = { x: 5.4, y: 5.5 };
    map.resolve(a, 0.3);
    expect(Math.hypot(a.x - 5.5, a.y - 5.5)).toBeGreaterThanOrEqual(0.6 - 1e-6);
    const b = { x: 1.9, y: 2.5 };
    map.resolve(b, 0.3);
    expect(b.x).toBeCloseTo(1.7);
  });

  it('맵 밖으로 나갈 수 없다', () => {
    const map = new CollisionMap(4, 4);
    const p = { x: 0.1, y: 2 };
    map.resolve(p, 0.3);
    expect(p.x).toBeCloseTo(0.3);
  });

  it('물은 걸음만 막고 화살은 통과시킨다', () => {
    const map = new CollisionMap(6, 3);
    map.set(3, 1, { shape: 'box', r: 0.5, blocksShots: false });
    const a = { x: 1.5, y: 1.5 };
    const b = { x: 5.5, y: 1.5 };
    expect(map.lineClear(a, b, 'walk')).toBe(false);
    expect(map.lineClear(a, b, 'shot')).toBe(true);
  });
});

describe('숲 사냥터', () => {
  const map = createForestMap();

  it('항상 같은 맵이 만들어진다', () => {
    expect(createForestMap().props).toEqual(map.props);
    expect(createForestMap().spawns).toEqual(map.spawns);
  });

  it('몬스터 3종이 모두 걸어서 닿는 곳에 배치된다', () => {
    const flow = new FlowField(map.collision);
    flow.update(map.playerStart);
    expect(new Set(map.spawns.map((s) => s.type)).size).toBe(3);
    expect(map.spawns).toHaveLength(23);
    for (const s of map.spawns) {
      expect(flow.distanceAt(Math.floor(s.pos.x), Math.floor(s.pos.y))).toBeLessThan(Infinity);
    }
  });

  it('건물은 3x3 타일을 막고, 난간은 길을 막지 않는다', () => {
    for (const type of ['pavilion', 'ruin'] as const) {
      const b = map.props.find((p) => p.type === type)!;
      for (let y = b.ty - 1; y <= b.ty + 1; y++) for (let x = b.tx - 1; x <= b.tx + 1; x++) expect(map.collision.isOpen(x, y)).toBe(false);
      expect(map.props.filter((p) => Math.abs(p.tx - b.tx) <= 1 && Math.abs(p.ty - b.ty) <= 1)).toHaveLength(1);
    }
    const rails = map.props.filter((p) => p.type === 'rail');
    expect(rails.length).toBeGreaterThan(3);
    for (const r of rails) expect(map.collision.isOpen(r.tx, r.ty)).toBe(true);
  });

  it('장식은 물이나 길 위에 놓이지 않는다', () => {
    expect(map.decor.length).toBeGreaterThan(300);
    for (const d of map.decor) expect(map.ground[Math.floor(d.pos.y) * map.size + Math.floor(d.pos.x)]).toMatch(/^grass/);
  });

  it('개울 남북이 다리로 이어진다', () => {
    const flow = new FlowField(map.collision);
    flow.update(map.playerStart);
    let south = 0;
    for (let x = 2; x < 42; x++) if (flow.distanceAt(x, 38) < Infinity) south++;
    expect(south).toBeGreaterThan(20);
    expect(map.ground).toContain('water');
    expect(map.ground).toContain('bridge');
  });
});
