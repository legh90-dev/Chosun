import type { Monster } from '../monsters/Monster';
import { toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';

export interface MapMark {
  icon: 'mapMidBoss' | 'mapBoss';
  pos: Vec2;
}

/** 미니맵에 따로 표시할 준보스와 보스. 쓰러지거나 떠난 것은 빠진다 */
export const bossMarks = (monsters: readonly Monster[]): MapMark[] =>
  monsters.filter((m) => m.alive && m.def.rank !== 'normal').map((m) => ({ icon: m.def.rank === 'boss' ? 'mapBoss' : 'mapMidBoss', pos: m.pos }));

/** 화면이 낮을수록 표시를 키운다. height는 화면의 CSS 높이(px) */
export const markSize = (height: number): number => 27 * Math.min(1.45, Math.max(1, 560 / height));

/** 보고 있는 쪽이 지도에서 가리키는 각도(라디안). 0이면 오른쪽 */
export function facingAngle(facing: Vec2): number {
  const { x, y } = toScreen(facing);
  return Math.atan2(y, x);
}

/** 넓은 지도에 담는 범위(화면 단위). 집과 길이 모두 들어가고 바깥 숲은 가장자리만 남는다 */
export const TOWN_VIEW = { x: -1700, y: 120, width: 3400, height: 2080 };
/** 넓은 지도에서의 자리(0~100%). 바깥으로 나가면 가장자리에 둔다 */
export function onTownMap(pos: Vec2): { left: number; top: number } {
  const { x, y } = toScreen(pos);
  const at = (v: number, from: number, size: number) => Math.min(100, Math.max(0, ((v - from) / size) * 100));
  return { left: at(x, TOWN_VIEW.x, TOWN_VIEW.width), top: at(y, TOWN_VIEW.y, TOWN_VIEW.height) };
}
