export type MonsterType = 'dhole' | 'wraith' | 'dokkaebi';

export interface MonsterDef {
  name: string;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  radius: number;
  detectRange: number;
  /** 추격을 포기하는 거리(스폰 지점 기준) */
  leashRange: number;
  attackRange: number;
  /** 공격 예비 동작 시간. 이 사이에 벗어나면 피할 수 있다 */
  windup: number;
  attackCooldown: number;
  /** 있으면 원거리 공격 */
  projectileSpeed?: number;
  /** 피격 시 밀려나는 거리 */
  knockback: number;
  /** 회피율. 심안이나 장비로 명중률을 올리면 상쇄된다 */
  evasion: number;
  exp: number;
  gold: [min: number, max: number];
}

export const MONSTERS: Record<MonsterType, MonsterDef> = {
  // 빠르게 달려드는 근접형
  dhole: {
    name: '승냥이', maxHp: 32, attack: 7, defense: 0, speed: 3.4, radius: 0.3,
    detectRange: 5.5, leashRange: 12, attackRange: 0.95, windup: 0.28, attackCooldown: 1.1,
    knockback: 0.22, evasion: 0.05, exp: 8, gold: [2, 5],
  },
  // 거리를 두고 도깨비불을 날리는 원거리형
  wraith: {
    name: '원혼', maxHp: 45, attack: 10, defense: 0, speed: 1.9, radius: 0.3,
    detectRange: 7, leashRange: 11, attackRange: 5, windup: 0.6, attackCooldown: 2.2, projectileSpeed: 5,
    knockback: 0.15, evasion: 0.08, exp: 14, gold: [4, 9],
  },
  // 느리지만 단단하고 강한 근접형
  dokkaebi: {
    name: '도깨비', maxHp: 120, attack: 20, defense: 3, speed: 2.1, radius: 0.42,
    detectRange: 5.5, leashRange: 11, attackRange: 1.25, windup: 0.7, attackCooldown: 1.8,
    knockback: 0.05, evasion: 0, exp: 30, gold: [12, 22],
  },
};

export const MONSTER_RESPAWN_SEC = 14;
/** 스폰 지점이 주인공과 이보다 가까우면 재등장을 미룬다 */
export const RESPAWN_MIN_PLAYER_DISTANCE = 8;
