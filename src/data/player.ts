import type { Stats } from './stats';

/** 주인공(궁수) 밸런스 수치. 거리는 타일, 시간은 초 단위. */
export const PLAYER = {
  radius: 0.3,
  speed: 4.2,
  /** 활을 쏘는 동안의 이동 속도 배율 */
  shootingSpeedRate: 0.55,
  attackRange: 6.5,
  attackCooldown: 0.55,
  attackAnimTime: 0.3,
  arrowSpeed: 15,
  arrowRadius: 0.12,
  critChance: 0.15,
  critRate: 1.6,
  invulnerableTime: 0.35,
  /** 이 시간 동안 피격이 없으면 빠르게 회복한다 */
  outOfCombatDelay: 5,
  hpRegenRate: 0.004,
  hpRegenRateOutOfCombat: 0.05,
  mpRegenPerSec: 2.2,
};

/** 장비와 버프를 더하기 전의 기본 능력치 */
export function statsForLevel(level: number): Stats {
  const n = level - 1;
  return {
    maxHp: 100 + 18 * n, maxMp: 40 + 5 * n, attack: 14 + 3 * n, defense: 2 + n,
    attackSpeed: 0, accuracy: 1, critChance: PLAYER.critChance, moveSpeed: 0, mpRegen: PLAYER.mpRegenPerSec, evasion: 0, penetration: 0,
  };
}

/** 이 레벨까지는 가파르게, 그 뒤로는 완만하게 필요 경험치가 는다 */
const STEEP_LEVELS = 12;
/** 현재 레벨에서 다음 레벨까지 필요한 경험치 */
export function expToNext(level: number): number {
  return Math.round(40 * Math.pow(1.35, Math.min(level, STEEP_LEVELS) - 1) * Math.pow(1.13, Math.max(0, level - STEEP_LEVELS)));
}
