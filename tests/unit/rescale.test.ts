import { describe, expect, it } from 'vitest';
import { pointerRefit, refitCamera, type PressedPointer } from '../../src/systems/rescale';

const pointer = (x: number, y: number): PressedPointer => ({ position: { x, y }, prevPosition: { x: x - 4, y }, downX: x - 10, downY: y - 6, upX: x, upY: y });

describe('해상도가 바뀔 때의 포인터', () => {
  it('브라우저 화면의 자리는 그대로이고 캔버스의 화소만 바뀐다', () => {
    const scale = { canvasBounds: { x: 0, y: 0 }, displayScale: { x: 1, y: 1 } };
    const p = pointer(1000, 500);
    const refit = pointerRefit(scale, () => [p]);
    scale.displayScale = { x: 0.5, y: 0.5 };
    refit();
    expect(p).toEqual({ position: { x: 500, y: 250 }, prevPosition: { x: 498, y: 250 }, downX: 495, downY: 247, upX: 500, upY: 250 });
    // 크기가 그대로면 아무것도 하지 않는다
    refit();
    expect(p.position).toEqual({ x: 500, y: 250 });
  });
  it('캔버스가 놓인 자리가 함께 바뀌어도 맞고, 되돌리면 처음과 같다', () => {
    const scale = { canvasBounds: { x: 20, y: 0 }, displayScale: { x: 1.25, y: 1.25 } };
    const p = pointer(100, 50);
    const css = 100 / 1.25 + 20;
    const refit = pointerRefit(scale, () => [p]);
    scale.canvasBounds = { x: 0, y: 10 };
    scale.displayScale = { x: 0.85, y: 0.9 };
    refit();
    expect(p.position.x).toBeCloseTo(css * 0.85);
    expect(p.position.y).toBeCloseTo((50 / 1.25 - 10) * 0.9);
    scale.canvasBounds = { x: 20, y: 0 };
    scale.displayScale = { x: 1.25, y: 1.25 };
    refit();
    expect(p.position.x).toBeCloseTo(100);
    expect(p.downY).toBeCloseTo(44);
  });
  it('화면이 접혀 크기가 0이 되었다가 돌아와도 자리가 망가지지 않는다', () => {
    const scale = { canvasBounds: { x: 0, y: 0 }, displayScale: { x: 1, y: 1 } };
    const p = pointer(300, 200);
    const refit = pointerRefit(scale, () => [p]);
    scale.displayScale = { x: Infinity, y: NaN };
    refit();
    scale.displayScale = { x: 2, y: 2 };
    refit();
    expect(p.position).toEqual({ x: 600, y: 400 });
  });
});

describe('해상도가 바뀔 때의 카메라', () => {
  const make = () => {
    const log: number[][] = [];
    const c = {
      width: 1088, height: 612, scrollX: 100, scrollY: 50, midPoint: { x: 740, y: 410 }, lerp: { x: 0.12, y: 0.12 }, zoom: 1,
      setZoom(z: number) { this.zoom = z; },
      setLerp(x: number, y: number) { this.lerp = { x, y }; },
      preRender() { log.push([this.zoom, this.lerp.x, this.scrollX, this.scrollY]); },
    };
    return { c, log };
  };
  it('보던 한가운데를 지키고 변환을 바로 셈하며, 따라가는 빠르기는 그대로 둔다', () => {
    const { c, log } = make();
    refitCamera(c, 0.85, true);
    expect([c.scrollX + c.width / 2, c.scrollY + c.height / 2]).toEqual([740, 410]);
    expect(log).toEqual([[0.85, 0, 196, 104]]);
    expect(c.lerp).toEqual({ x: 0.12, y: 0.12 });
  });
  it('왼쪽 위에 붙은 UI 카메라는 움직이지 않는다', () => {
    const { c, log } = make();
    refitCamera(c, 0.85, false);
    expect([c.scrollX, c.scrollY]).toEqual([100, 50]);
    expect(log).toHaveLength(1);
  });
});
