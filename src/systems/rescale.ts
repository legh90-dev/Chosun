/**
 * 캔버스의 해상도나 화면 크기가 바뀌는 순간에, 보이는 자리와 눌리는 자리를 함께 새 크기로 옮긴다.
 * Phaser는 카메라의 변환을 다음 장면을 그릴 때 고치고, 이미 눌려 있는 손가락의 자리는 다음에 움직일 때까지 옛 화소로 둔다.
 * 그 사이에 누르거나 떼면 엉뚱한 곳을 누른 것이 되므로, 바뀐 바로 그때 맞춘다.
 */

/** 브라우저 화면의 자리를 캔버스의 화소로 바꾸는 값 */
export interface Fit {
  left: number;
  top: number;
  x: number;
  y: number;
}
interface Point {
  x: number;
  y: number;
}
/** Phaser의 포인터에서 캔버스의 화소로 적힌 자리들 */
export interface PressedPointer {
  position: Point;
  prevPosition: Point;
  downX: number;
  downY: number;
  upX: number;
  upY: number;
}
interface FitSource {
  canvasBounds: { x: number; y: number };
  displayScale: Point;
}

const fitOf = ({ canvasBounds, displayScale }: FitSource): Fit => ({ left: canvasBounds.x, top: canvasBounds.y, x: displayScale.x, y: displayScale.y });
const refit = (v: number, from: number, was: number, to: number, now: number): number => (v / was + from - to) * now;

/** 포인터가 가리키던 브라우저 화면의 자리는 그대로 두고, 캔버스의 화소로 적힌 값만 새 해상도로 고친다 */
export function refitPointer(p: PressedPointer, a: Fit, b: Fit): void {
  const x = (v: number): number => refit(v, a.left, a.x, b.left, b.x);
  const y = (v: number): number => refit(v, a.top, a.y, b.top, b.y);
  for (const at of [p.position, p.prevPosition]) {
    at.x = x(at.x);
    at.y = y(at.y);
  }
  p.downX = x(p.downX);
  p.downY = y(p.downY);
  p.upX = x(p.upX);
  p.upY = y(p.upY);
}

/** 크기가 바뀔 때마다 부를 함수를 만든다. 바로 앞의 크기를 기억해 두고 모든 포인터를 옮긴다 */
export function pointerRefit(scale: FitSource, pointers: () => readonly PressedPointer[]): () => void {
  let last = fitOf(scale);
  return () => {
    const next = fitOf(scale);
    const usable = [last, next].every((f) => f.x > 0 && f.y > 0 && Number.isFinite(f.x + f.y));
    if (usable && (['left', 'top', 'x', 'y'] as const).some((k) => last[k] !== next[k])) for (const p of pointers()) refitPointer(p, last, next);
    if (next.x > 0 && next.y > 0 && Number.isFinite(next.x + next.y)) last = next;
  };
}

interface FittedCamera {
  width: number;
  height: number;
  scrollX: number;
  scrollY: number;
  midPoint: Point;
  lerp: Point;
  setZoom(zoom: number): unknown;
  setLerp(x: number, y: number): unknown;
}
/** Phaser가 그리기 직전에 부르는, 카메라의 변환을 다시 셈하는 함수. 형식 선언에는 빠져 있다 */
const refresh = (camera: FittedCamera): void => (camera as unknown as { preRender(): void }).preRender();

/**
 * 카메라의 배율을 바꾸고, 누른 자리의 셈에 쓰는 변환까지 바로 맞춘다.
 * keepCenter면 보고 있던 한가운데를 지킨다. 카메라의 자리는 왼쪽 위 화소로 적혀 있어, 크기만 바뀌면 가운데가 밀린다.
 */
export function refitCamera(camera: FittedCamera, zoom: number, keepCenter: boolean): void {
  if (keepCenter) {
    camera.scrollX = camera.midPoint.x - camera.width / 2;
    camera.scrollY = camera.midPoint.y - camera.height / 2;
  }
  camera.setZoom(zoom);
  // 주인공을 따라가는 걸음은 그릴 때의 몫이므로 여기서는 나아가지 않게 한다.
  const { x, y } = camera.lerp;
  camera.setLerp(0, 0);
  refresh(camera);
  camera.setLerp(x, y);
}
