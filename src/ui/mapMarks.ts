import type { Monster } from '../monsters/Monster';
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
