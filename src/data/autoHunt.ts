export interface AutoHuntConfig {
  /** 기준점에서 사냥하는 거리(칸 = 타일) */
  huntingRadius: number;
  targetPriority: 'nearest';
  /** 범위를 벗어나면 대상을 포기하고 기준점으로 돌아간다 */
  returnToAnchor: boolean;
  /** 준보스와 보스가 나타나면 먼저 노린다 */
  bossPriority: boolean;
  /** 보스와 싸우다 위험해지면 물러나고, 버틸 수 없으면 일반 사냥으로 돌아간다 */
  bossRetreat: boolean;
}

/** 플레이어가 따로 바꾸지 않으면 쓰는 기본값 */
export const AUTO_HUNT_DEFAULTS: Readonly<AutoHuntConfig> = {
  huntingRadius: 50,
  targetPriority: 'nearest',
  returnToAnchor: true,
  bossPriority: true,
  bossRetreat: true,
};

/** 설정에서 고를 수 있는 사냥 범위 */
export const HUNTING_RADII = [20, 50, 100] as const;

/** 보스에게서 물러나는 기준 */
export const RETREAT = {
  /** HP가 이 비율보다 낮아지면 물러난다 */
  below: 0.3,
  /** 이만큼 회복하면 다시 사냥한다 */
  until: 0.7,
  /** 보스가 이 거리(칸) 안에 있을 때만 위험하다고 본다 */
  within: 10,
  /** 아무리 길어도 이 시간 뒤에는 사냥으로 돌아간다(초) */
  maxSec: 25,
  /** 한 보스에게서 이만큼 물러났으면 더 노리지 않는다 */
  giveUpAfter: 3,
};
