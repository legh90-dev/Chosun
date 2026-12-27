import { describe, expect, it } from 'vitest';
import { TOWN, npcTouch } from '../../src/data/town';
import { toScreen } from '../../src/systems/iso';
import { planScreen } from '../../src/systems/screenPlan';
import { facingAngle, onTownMap } from '../../src/ui/mapMarks';

describe('화면 배율', () => {
  it('PC는 전과 똑같이 1280x720을 기준으로 한다', () => {
    for (const [w, h] of [[1366, 768], [1920, 1080], [1280, 720], [2560, 1080]] as const) {
      const p = planScreen(w, h, false);
      expect(p.mode).toBe('wide');
      expect(p.base).toEqual({ width: 1280, height: 720 });
      expect([p.field, p.ui]).toEqual([p.unit, p.unit]);
      expect(p.unit).toBeCloseTo(Math.min(w / 1280, h / 720));
    }
  });
  it('태블릿 가로는 UI를 그대로 두고 세계만 조금 키운다', () => {
    for (const [w, h] of [[1280, 800], [1152, 720], [1024, 768]] as const) {
      const p = planScreen(w, h, true);
      expect(p.mode).toBe('wide');
      expect(p.ui).toBe(p.unit);
      expect(p.field / p.unit).toBeCloseTo(1.1);
    }
  });
  it('휴대폰 가로는 HUD가 들어갈 자리를 지키며 UI를 세계보다 더 키운다', () => {
    for (const [w, h] of [[800, 360], [844, 390], [915, 412], [667, 375], [932, 430]] as const) {
      const p = planScreen(w, h, true);
      expect(p.mode).toBe('phone');
      expect(p.ui).toBeGreaterThan(p.unit * 1.1);
      expect(w / p.ui).toBeGreaterThanOrEqual(1109.9);
      expect(h / p.ui).toBeGreaterThanOrEqual(479.9);
    }
  });
  it('세로 화면은 폭에 맞추고, 지면을 불러오는 범위보다 멀리 보이지 않는다', () => {
    for (const [w, h] of [[360, 800], [390, 844], [412, 915], [800, 1280]] as const) {
      const p = planScreen(w, h, true);
      expect(p.mode).toBe('tall');
      expect(p.base).toEqual({ width: 720, height: 1280 });
      expect(w / p.ui).toBeGreaterThanOrEqual(499.9);
      expect(h / p.field).toBeLessThanOrEqual(1120.1);
      expect(w / p.field).toBeLessThanOrEqual(760.1);
    }
  });
  it('휴대폰에서도 가장 긴 사거리까지 화면에 보인다', () => {
    // 세로로 가장 좁은 화면의 절반이 화면 위쪽으로 몇 칸인지
    const { field } = planScreen(800, 360, true);
    const up = 360 / field / 2 / toScreen({ x: Math.SQRT1_2, y: Math.SQRT1_2 }).y;
    expect(up).toBeGreaterThan(8.5);
  });
  it('크기를 아직 모를 때도 셀 수 있는 값을 준다', () => {
    const p = planScreen(0, 0, false);
    expect(Object.values([p.unit, p.field, p.ui]).every((v) => v > 0 && Number.isFinite(v))).toBe(true);
  });
});

describe('마을 지도와 주민', () => {
  it('주민과 집이 모두 넓은 지도 안에 있다', () => {
    for (const pos of [...TOWN.npcs.map((n) => n.pos), ...TOWN.terrain.buildings!.map((b) => ({ x: b.tx, y: b.ty })), TOWN.terrain.entrance]) {
      const { left, top } = onTownMap(TOWN, pos);
      expect(left).toBeGreaterThan(1);
      expect(left).toBeLessThan(99);
      expect(top).toBeGreaterThan(1);
      expect(top).toBeLessThan(99);
    }
  });
  it('바깥으로 나간 자리는 지도의 가장자리에 둔다', () => {
    expect(onTownMap(TOWN, { x: 0, y: 0 })).toEqual({ left: 50, top: 0 });
    expect(onTownMap(TOWN, { x: 48, y: 0 }).left).toBe(100);
    expect(TOWN.view.width / TOWN.view.height).toBeGreaterThan(1.5);
  });
  it('화살표는 화면에서 보는 쪽을 가리킨다', () => {
    expect(facingAngle({ x: 1, y: -1 })).toBeCloseTo(0);
    expect(facingAngle({ x: 1, y: 1 })).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(facingAngle({ x: -1, y: 1 }))).toBeCloseTo(Math.PI);
  });
  it('주민을 누르는 자리가 서로 겹치지 않는다', () => {
    const areas = TOWN.npcs.map((n) => {
      const { x, y } = toScreen(n.pos);
      const { width, above, below } = npcTouch(n);
      return { id: n.id, left: x - width / 2, right: x + width / 2, top: y - above, bottom: y + below };
    });
    areas.forEach((a, i) => {
      for (const b of areas.slice(i + 1)) expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, `${a.id} ${b.id}`).toBe(false);
    });
  });
});
