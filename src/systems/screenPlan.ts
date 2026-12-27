/** 게임 화면과 UI의 배율을 화면 크기에 맞춰 정한다. 보이는 크기만 정하며 이동 속도나 사거리 같은 게임 규칙에는 쓰지 않는다. */

import type { HudDevice } from './hud';

/** wide: PC와 태블릿의 가로 화면, phone: 휴대폰의 가로 화면, tall: 세로 화면 */
export type ScreenMode = 'wide' | 'phone' | 'tall';

export interface ScreenPlan {
  mode: ScreenMode;
  /** HUD의 배치와 설정을 나누는 기기의 종류. 돌려도 바뀌지 않는다 */
  device: HudDevice;
  /** 캔버스의 기준 크기. 여기에 화질 배율을 곱한다 */
  base: { width: number; height: number };
  /** 기준 단위 하나, 게임 세계의 단위 하나, UI의 단위 하나가 차지하는 CSS 화소 */
  unit: number;
  field: number;
  ui: number;
}

const LONG = 1280;
const SHORT = 720;
/** 짧은 쪽이 이보다 작은 화면(CSS px)은 휴대폰으로 본다 */
const PHONE_SIDE = 480;
/** 휴대폰 가로 화면에서 HUD가 서로 겹치지 않는 가장 작은 폭과 높이(UI 단위) */
const PHONE_UI = { width: 1110, height: 480, max: 0.82 };
/** 휴대폰과 태블릿에서 인물과 건물을 키우는 비율 */
const PHONE_FIELD = 1.2;
const TABLET_FIELD = 1.1;
/** 세로 화면에서 보이는 세계의 최대 크기. 이보다 멀리는 지면을 미리 불러오지 않는다 */
const TALL_FIELD = { width: 760, height: 1120 };
const TALL_UI_WIDTH = 500;

export function planScreen(width: number, height: number, touch: boolean): ScreenPlan {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const device: HudDevice = Math.min(w, h) < PHONE_SIDE ? 'phone' : touch ? 'tablet' : 'pc';
  if (w < h) {
    const unit = Math.min(w / SHORT, h / LONG);
    return {
      mode: 'tall', device, base: { width: SHORT, height: LONG }, unit,
      field: Math.max(w / TALL_FIELD.width, h / TALL_FIELD.height),
      ui: Math.min(w / TALL_UI_WIDTH, Math.max(1, w / 660)),
    };
  }
  const unit = Math.min(w / LONG, h / SHORT);
  const base = { width: LONG, height: SHORT };
  if (h < PHONE_SIDE) {
    return { mode: 'phone', device, base, unit, field: unit * PHONE_FIELD, ui: Math.min(PHONE_UI.max, w / PHONE_UI.width, h / PHONE_UI.height) };
  }
  return { mode: 'wide', device, base, unit, field: touch ? unit * TABLET_FIELD : unit, ui: unit };
}
