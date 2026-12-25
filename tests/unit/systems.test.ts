import { describe, expect, it } from 'vitest';
import { withDirection, withObject, withSubject } from '../../src/systems/text';
import { CollisionMap } from '../../src/systems/CollisionMap';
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

describe('조사', () => {
  it('받침에 맞춰 붙이고, ㄹ 받침 뒤에는 로를 쓴다', () => {
    expect([withObject('활'), withObject('투구'), withSubject('산군'), withSubject('우두머리')]).toEqual(['활을', '투구를', '산군이', '우두머리가']);
    expect([withDirection('초보자의 숲'), withDirection('안개 계곡'), withDirection('마을'), withDirection('폐가')]).toEqual(['초보자의 숲으로', '안개 계곡으로', '마을로', '폐가로']);
  });
});
