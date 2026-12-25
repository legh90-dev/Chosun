export type MonsterType =
  | 'boar' | 'dhole' | 'bandit' | 'wraith' | 'dokkaebi' | 'banditChief' | 'centipede' | 'mountainGhost' | 'shade'
  | 'fiend' | 'demon' | 'tigerling' | 'specter' | 'rakshasa' | 'guardian'
  | 'madBeast' | 'wraithElder' | 'miasmaGhost' | 'sangun' | 'rakshasaKing' | 'wraithLord' | 'ruinGuardian';
export type MonsterRank = 'normal' | 'midboss' | 'boss';
export const RANK_LABEL: Record<MonsterRank, string> = { normal: '일반', midboss: '준보스', boss: '보스' };

/** 맞은 뒤 sec초 동안 초마다 공격력의 rate만큼 피해를 준다. 방어력의 영향을 받지 않는다 */
export interface Poison {
  rate: number;
  sec: number;
}
/** 공격 한 가지. 예비 동작이 끝나는 순간에 판정한다 */
export type AttackMove = { range: number; windup: number; rate: number; poison?: Poison } & (
  | { kind: 'melee' }
  /** count발을 spread(라디안) 간격으로 날린다 */
  | { kind: 'shot'; speed: number; count: number; spread: number; look: 'ghostFire' | 'venom' }
  /** 자신을 중심으로 radius 안을 친다. 예비 동작 동안 범위가 바닥에 보인다 */
  | { kind: 'area'; radius: number }
);

export interface MonsterDef {
  name: string;
  rank: MonsterRank;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  radius: number;
  detectRange: number;
  /** 추격을 포기하는 거리(스폰 지점 기준) */
  leashRange: number;
  attackCooldown: number;
  basic: AttackMove;
  /** 기본 공격을 every번 할 때마다 대신 쓰는 공격 */
  special?: { every: number; move: AttackMove };
  /** 피격 시 밀려나는 거리 */
  knockback: number;
  /** 회피율. 심안이나 장비로 명중률을 올리면 상쇄된다 */
  evasion: number;
  exp: number;
  gold: [min: number, max: number];
}

/** 같은 레벨의 주인공과 겨룰 때를 기준으로 한 능력치. rate로 몬스터의 개성을 정한다 */
function power(level: number, rate: { hp?: number; attack?: number; defense?: number; reward?: number }) {
  const { hp = 1, attack = 1, defense = 1, reward = hp } = rate;
  const n = level - 1;
  const def = Math.max(0, level - 4) * 0.9;
  const heroAttack = 16 + 3.6 * n - def;
  const heroDefense = 2 + 1.3 * n;
  const heroHp = 100 + 20 * n;
  const exp = (2.6 + 1.25 * level) * Math.pow(1.045, level);
  const gold = (3 + level * 0.9) * reward;
  return {
    level,
    maxHp: Math.round(heroAttack * (2 + level * 0.055) * hp),
    attack: Math.round((heroDefense + heroHp * 0.055) * attack),
    defense: Math.round(def * defense),
    exp: Math.round(exp * reward),
    gold: [Math.round(gold * 0.65), Math.round(gold * 1.35)] as [number, number],
  };
}
const melee = (range: number, windup: number, poison?: Poison): AttackMove => ({ kind: 'melee', range, windup, rate: 1, poison });
const shot = (range: number, windup: number, speed: number, look: 'ghostFire' | 'venom' = 'ghostFire', poison?: Poison): AttackMove =>
  ({ kind: 'shot', range, windup, rate: 1, speed, count: 1, spread: 0, look, poison });

/** 움직임의 유형. 몬스터마다 필요한 항목만 바꾼다 */
const BEAST = { rank: 'normal', speed: 3.2, radius: 0.32, detectRange: 5.5, leashRange: 12, attackCooldown: 1.2, basic: melee(0.95, 0.32), knockback: 0.2, evasion: 0.04 } as const;
const BRUTE = { rank: 'normal', speed: 2.1, radius: 0.42, detectRange: 5.5, leashRange: 11, attackCooldown: 1.8, basic: melee(1.25, 0.7), knockback: 0.05, evasion: 0 } as const;
const SPIRIT = { rank: 'normal', speed: 1.9, radius: 0.3, detectRange: 7, leashRange: 11, attackCooldown: 2.2, basic: shot(5, 0.6, 5), knockback: 0.15, evasion: 0.08 } as const;
/** 준보스와 보스는 밀리지 않고, 더 멀리까지 쫓아온다 */
const BOSS = { rank: 'midboss', detectRange: 12, leashRange: 22, knockback: 0, evasion: 0.03 } as const;
const MID = { hp: 9, attack: 1.45, reward: 15 };
const LORD = { hp: 20, attack: 1.75, reward: 40 };

export const MONSTERS: Record<MonsterType, MonsterDef> = {
  // 초보자의 숲
  boar: { ...BEAST, ...power(2, { hp: 1.1 }), name: '산짐승', speed: 2.8, detectRange: 4.2 },
  dhole: { ...BEAST, ...power(4, { hp: 0.9 }), name: '들개', speed: 3.4, radius: 0.3, basic: melee(0.95, 0.28), attackCooldown: 1.1, knockback: 0.22, evasion: 0.05 },
  bandit: { ...BRUTE, ...power(8, { hp: 1.15 }), name: '산적', speed: 2.6, radius: 0.34, basic: melee(1.1, 0.5), attackCooldown: 1.5, knockback: 0.12 },
  // 버려진 마을
  wraith: { ...SPIRIT, ...power(12, { hp: 0.85 }), name: '원혼' },
  dokkaebi: { ...BRUTE, ...power(15, { hp: 1.5, attack: 1.3 }), name: '도깨비' },
  banditChief: { ...BRUTE, ...power(19, { hp: 1.35, attack: 1.15 }), name: '산적 두목', speed: 2.7, radius: 0.38, basic: melee(1.2, 0.5), attackCooldown: 1.5 },
  // 안개 계곡
  centipede: { ...BEAST, ...power(22, { attack: 0.85 }), name: '독충', speed: 2.6, basic: melee(1.1, 0.4, { rate: 0.08, sec: 4 }), attackCooldown: 1.6 },
  mountainGhost: { ...BRUTE, ...power(26, { hp: 1.45, attack: 1.2 }), name: '산귀', speed: 2.4 },
  shade: { ...SPIRIT, ...power(29, { hp: 0.95 }), name: '망령', speed: 2.2, evasion: 0.12 },
  // 검은 숲
  fiend: { ...BEAST, ...power(32, { attack: 1.05 }), name: '흉수', speed: 3.5 },
  demon: { ...BRUTE, ...power(36, { hp: 1.45, attack: 1.25 }), name: '악귀', speed: 2.5 },
  tigerling: { ...BEAST, ...power(39, { hp: 1.3, attack: 1.15 }), name: '산군의 수하', speed: 3.3, radius: 0.38, basic: melee(1.15, 0.4) },
  // 폐허가 된 사찰
  specter: { ...SPIRIT, ...power(42, { hp: 0.95, attack: 1.05 }), name: '원귀', speed: 2.3, evasion: 0.1 },
  rakshasa: { ...BRUTE, ...power(46, { hp: 1.45, attack: 1.25 }), name: '나찰 졸개', speed: 2.7 },
  guardian: { ...BRUTE, ...power(49, { hp: 1.8, attack: 1.2, defense: 1.5 }), name: '사찰 수호령', speed: 1.9, radius: 0.45, knockback: 0 },
  // 준보스
  madBeast: {
    ...BOSS, ...power(9, { ...MID, hp: 8 }), name: '광폭한 산짐승', speed: 3.7, radius: 0.5, attackCooldown: 0.9, basic: melee(1.35, 0.3),
    special: { every: 4, move: { kind: 'area', range: 2, radius: 2.2, windup: 0.8, rate: 1.3 } },
  },
  wraithElder: {
    ...BOSS, ...power(19, MID), name: '원혼의 우두머리', speed: 2.2, radius: 0.42, attackCooldown: 1.7, basic: { ...shot(6, 0.55, 6), count: 1 } as AttackMove,
    special: { every: 3, move: { kind: 'shot', range: 6.5, windup: 0.9, rate: 0.9, speed: 5, count: 5, spread: 0.32, look: 'ghostFire' } },
  },
  miasmaGhost: {
    ...BOSS, ...power(29, { ...MID, attack: 1.2 }), name: '독안개 산귀', speed: 2.6, radius: 0.5, attackCooldown: 1.6, basic: melee(1.5, 0.55, { rate: 0.12, sec: 5 }),
    special: { every: 3, move: { kind: 'shot', range: 6, windup: 0.9, rate: 0.7, speed: 4.5, count: 3, spread: 0.4, look: 'venom', poison: { rate: 0.14, sec: 6 } } },
  },
  sangun: {
    ...BOSS, ...power(39, { ...MID, hp: 10, attack: 1.7 }), name: '산군', speed: 3.6, radius: 0.55, attackCooldown: 1.5, basic: melee(1.7, 0.5),
    special: { every: 3, move: { kind: 'melee', range: 2.2, windup: 0.9, rate: 1.5 } },
  },
  rakshasaKing: {
    ...BOSS, ...power(49, { ...MID, hp: 10 }), name: '나찰', speed: 2.8, radius: 0.55, attackCooldown: 1.7, basic: melee(1.6, 0.6),
    special: { every: 2, move: { kind: 'area', range: 3, radius: 3.4, windup: 1.1, rate: 1.4 } },
  },
  // 사냥터의 주인
  wraithLord: {
    ...BOSS, ...power(22, LORD), rank: 'boss', name: '원혼의 군주', speed: 2.4, radius: 0.5, attackCooldown: 1.6, basic: { ...shot(6.5, 0.5, 6.5), count: 3, spread: 0.22 } as AttackMove,
    special: { every: 3, move: { kind: 'shot', range: 7, windup: 1.1, rate: 0.9, speed: 4.5, count: 12, spread: Math.PI / 6, look: 'ghostFire' } },
  },
  ruinGuardian: {
    ...BOSS, ...power(52, LORD), rank: 'boss', name: '폐허의 수호령', speed: 2.4, radius: 0.62, attackCooldown: 1.7, basic: melee(1.9, 0.65),
    special: { every: 3, move: { kind: 'area', range: 3.6, radius: 4.2, windup: 1.3, rate: 1.6 } },
  },
};

/** 스폰 지점이 주인공과 이보다 가까우면 재등장을 미룬다 */
export const RESPAWN_MIN_PLAYER_DISTANCE = 8;
/** 할 일이 없는 몬스터는 주인공이 이 거리(칸) 안에 있을 때만 움직인다 */
export const AWAKE_DISTANCE = 20;
export const MONSTER_RESPAWN_SEC = 14;
