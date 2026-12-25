export interface AutoHuntConfig {
  /** 기준점에서 사냥하는 거리(칸 = 타일) */
  huntingRadius: number;
  targetPriority: 'nearest';
  /** 범위를 벗어나면 대상을 포기하고 기준점으로 돌아간다 */
  returnToAnchor: boolean;
}

/** 플레이어가 따로 바꾸지 않으면 쓰는 기본값 */
export const AUTO_HUNT_DEFAULTS: Readonly<AutoHuntConfig> = {
  huntingRadius: 50,
  targetPriority: 'nearest',
  returnToAnchor: true,
};

/** 설정에서 고를 수 있는 사냥 범위 */
export const HUNTING_RADII = [20, 50, 100] as const;
