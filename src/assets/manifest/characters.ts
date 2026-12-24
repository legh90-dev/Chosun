import { drawArcherSheet } from '../placeholder/actors';
import type { SheetAsset } from './types';

export interface ActorAsset extends SheetAsset {
  /** 화면에 그릴 배율 */
  scale: number;
  /** 머리 위 표시(체력, 이름)가 놓이는 높이 */
  headY: number;
}

export const CHARACTER_SHEETS = {
  archer: { url: 'assets/characters/archer_body.webp', scale: 0.86, headY: 108, draw: drawArcherSheet },
} satisfies Record<string, ActorAsset>;

/** 본체 위에 겹치는 장비 시트. 장비를 추가하려면 같은 규격의 시트를 등록한다 */
export const GEAR_SHEETS = {
  // 임시 궁수 그래픽에는 활이 함께 그려져 있으므로 장비의 임시 그래픽은 비워 둔다.
  hornBow: { url: 'assets/characters/archer_bow.webp', draw: () => undefined },
} satisfies Record<string, SheetAsset>;
