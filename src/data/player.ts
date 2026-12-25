import { toOldLevel } from './levels';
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
  /** 연속 공격이 이어서 주는 피해. 첫 피해에 대한 비율 */
  comboRate: 0.6,
  invulnerableTime: 0.35,
  /** 이 시간 동안 피격이 없으면 빠르게 회복한다 */
  outOfCombatDelay: 5,
  hpRegenRate: 0.004,
  hpRegenRateOutOfCombat: 0.05,
  mpRegenPerSec: 2.2,
};

/** 장비와 버프를 더하기 전의 기본 능력치. 레벨 열이 옛 한 레벨만큼 자란다 */
export function statsForLevel(level: number): Stats {
  const n = toOldLevel(level) - 1;
  return {
    maxHp: 100 + 18 * n, maxMp: 40 + 5 * n, attack: 14 + 3 * n, defense: 2 + n,
    attackSpeed: 0, accuracy: 1, critChance: PLAYER.critChance, moveSpeed: 0, mpRegen: PLAYER.mpRegenPerSec, evasion: 0, penetration: 0,
    critDamage: PLAYER.critRate, skillDamage: 0, comboChance: 0, healing: 0, resist: 0,
  };
}
