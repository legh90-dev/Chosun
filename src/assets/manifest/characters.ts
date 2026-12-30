import type { AppearanceId } from '../../data/items';
import { drawArcherSheet } from '../placeholder/actors';
import type { SheetAsset } from './types';

export interface ActorAsset extends SheetAsset {
  /** 화면에 그릴 배율 */
  scale: number;
  /** 머리 위 표시(체력, 이름)가 놓이는 높이 */
  headY: number;
}

export const CHARACTER_SHEETS = {
  archer: { scale: 0.86, headY: 108, draw: drawArcherSheet },
  swordsman: { scale: 0.86, headY: 108, draw: drawArcherSheet },
} satisfies Record<string, ActorAsset>;

/** 본체 위에 겹치는 장비 시트. 장비를 추가하려면 같은 규격의 시트를 등록한다 */
export const GEAR_SHEETS: Record<'hornBow' | 'ironSword' | AppearanceId, SheetAsset> = {
  // 임시 궁수 그래픽에는 활이 함께 그려져 있으므로 장비의 임시 그래픽은 비워 둔다.
  hornBow: { draw: () => undefined },
  rareBow: { draw: () => undefined }, heroBow: { draw: () => undefined }, legendBow: { draw: () => undefined },
  flameBow: { draw: () => undefined }, tigerBow: { draw: () => undefined },
  ironSword: { draw: () => undefined }, rareSword: { draw: () => undefined }, heroSword: { draw: () => undefined }, legendSword: { draw: () => undefined },
  flameSword: { draw: () => undefined }, tigerSword: { draw: () => undefined }, chiljido: { draw: () => undefined }, taejoBow: { draw: () => undefined },
};

/**
 * 움직이며 공격할 때 겹치는 조각. Legs는 방향마다 달리기 8칸, Upper는 방향마다 공격과 무공 12칸이다.
 * 없으면 온몸 그림을 그대로 쓴다.
 */
export const PART_SHEETS = {
  archerLegs: { draw: () => undefined }, archerUpper: { draw: () => undefined }, swordsmanLegs: { draw: () => undefined }, swordsmanUpper: { draw: () => undefined },
} satisfies Record<string, SheetAsset>;
