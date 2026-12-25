export interface SkillDef {
  name: string;
  mpCost: number;
  cooldown: number;
  damageRate: number;
  range: number;
  arrowSpeed: number;
  arrowRadius: number;
}

/** 관통 사격: 일직선상의 모든 적을 꿰뚫는 강한 화살 */
export const PIERCING_SHOT: SkillDef = {
  name: '관통',
  mpCost: 12,
  cooldown: 4,
  damageRate: 2.2,
  range: 9,
  arrowSpeed: 19,
  arrowRadius: 0.3,
};

/** [숙련도 0%, 숙련도 100%]일 때의 값. 그 사이는 비례해서 오른다 */
export type Scale = readonly [start: number, master: number];
export const atMastery = ([start, master]: Scale, mastery: number): number => start + ((master - start) * mastery) / 100;

export type SkillId = 'heavyShot' | 'volley' | 'insight' | 'waterGuard' | 'fullMoon' | 'arhat' | 'skyStep' | 'calmMind';
export type SkillType = 'attack' | 'buff' | 'guard' | 'area' | 'move' | 'heal';
/** 무공 계열. 전사, 도사를 추가할 때 여기에 더한다 */
export type SkillCategory = 'archer';

/** 무공이 실제로 하는 일. 새 무공은 되도록 이 가운데 하나를 골라 수치만 정한다. */
export type SkillEffect =
  /** 화살을 쏜다. 한 발이 targets명까지 꿰뚫는다 */
  | { kind: 'shot'; arrows: Scale; interval: number; targets: Scale; arrowSpeed: number; arrowRadius: number }
  /** 주위의 적을 가까운 순서로 targets명까지 친다 */
  | { kind: 'nova'; radius: Scale; targets: Scale }
  /** duration초 동안 능력치를 올린다. add는 더하고 rate는 비율로 올린다 */
  | { kind: 'buff'; duration: number; add?: Partial<Record<'accuracy' | 'critChance', Scale>>; rate?: Partial<Record<'attack' | 'defense', Scale>> }
  /** duration초 동안 최대 HP의 absorb만큼 피해를 대신 받는다 */
  | { kind: 'shield'; duration: number; absorb: Scale }
  /** 적의 반대쪽으로 물러난다. evade초 동안 맞지 않는다 */
  | { kind: 'dash'; distance: Scale; evade: Scale }
  /** HP와 MP 중 더 모자란 쪽을 최대치의 비율만큼 채운다 */
  | { kind: 'heal'; hp: Scale; mp: Scale };

export interface MartialArt {
  skillId: SkillId;
  skillName: string;
  description: string;
  category: SkillCategory;
  skillType: SkillType;
  mpCost: number;
  cooldown: number;
  /** 공격력에 곱하는 배율. 공격하지 않는 무공은 0 */
  baseDamage: number;
  /** 숙련도 100%일 때의 배율 */
  masterDamage: number;
  /** 대상을 찾는 거리(칸) */
  range: number;
  effect: SkillEffect;
  /** 숙련도 상승량(%). 여러 명을 맞혀도 한 번 쓸 때의 추가분은 extraMax를 넘지 않는다 */
  training: { use: number; hit: number; extra: number; extraMax: number };
  unlockCondition: { level: number };
}

const NO_HIT = { hit: 0, extra: 0, extraMax: 0 };

export const SKILLS: Record<SkillId, MartialArt> = {
  heavyShot: {
    skillId: 'heavyShot', skillName: '이격필살', category: 'archer', skillType: 'attack',
    description: '숨을 멈추고 온 힘을 실어 한 발을 쏜다. 익힐수록 강해지고 더 많은 적을 꿰뚫는다.',
    mpCost: 14, cooldown: 6, baseDamage: 3.2, masterDamage: 4.6, range: 7.5,
    effect: { kind: 'shot', arrows: [1, 1], interval: 0, targets: [1, 4], arrowSpeed: 21, arrowRadius: 0.2 },
    training: { use: 0.15, hit: 0.2, extra: 0.05, extraMax: 0.15 }, unlockCondition: { level: 1 },
  },
  volley: {
    skillId: 'volley', skillName: '연환격', category: 'archer', skillType: 'attack',
    description: '화살을 고리처럼 이어 쏜다. 익힐수록 이어지는 화살이 늘어난다.',
    mpCost: 13, cooldown: 7, baseDamage: 0.95, masterDamage: 1.1, range: 6.5,
    effect: { kind: 'shot', arrows: [4, 7], interval: 0.09, targets: [1, 1], arrowSpeed: 17, arrowRadius: 0.12 },
    training: { use: 0.15, hit: 0.2, extra: 0.05, extraMax: 0.15 }, unlockCondition: { level: 1 },
  },
  insight: {
    skillId: 'insight', skillName: '심안', category: 'archer', skillType: 'buff',
    description: '마음의 눈으로 적의 빈틈을 본다. 한동안 명중률과 치명타 확률이 오른다.',
    mpCost: 10, cooldown: 25, baseDamage: 0, masterDamage: 0, range: 0,
    effect: { kind: 'buff', duration: 15, add: { accuracy: [0.05, 0.15], critChance: [0.12, 0.3] } },
    training: { use: 1, ...NO_HIT }, unlockCondition: { level: 3 },
  },
  waterGuard: {
    skillId: 'waterGuard', skillName: '수벽', category: 'archer', skillType: 'guard',
    description: '물결 같은 기운을 둘러 한동안 피해를 대신 받게 한다.',
    mpCost: 12, cooldown: 20, baseDamage: 0, masterDamage: 0, range: 0,
    effect: { kind: 'shield', duration: 10, absorb: [0.2, 0.45] },
    training: { use: 0.8, ...NO_HIT }, unlockCondition: { level: 2 },
  },
  fullMoon: {
    skillId: 'fullMoon', skillName: '만월경', category: 'archer', skillType: 'area',
    description: '보름달처럼 둥근 기운을 터뜨려 주위의 적을 한꺼번에 친다. 익힐수록 넓어지고 더 많은 적에게 닿는다.',
    mpCost: 16, cooldown: 9, baseDamage: 1.5, masterDamage: 2, range: 3,
    effect: { kind: 'nova', radius: [3, 4.2], targets: [5, 10] },
    training: { use: 0.15, hit: 0.15, extra: 0.03, extraMax: 0.12 }, unlockCondition: { level: 4 },
  },
  arhat: {
    skillId: 'arhat', skillName: '나한기공', category: 'archer', skillType: 'buff',
    description: '산사에서 전해 온 호흡으로 몸을 단단히 한다. 한동안 공격력과 방어력이 오른다.',
    mpCost: 14, cooldown: 35, baseDamage: 0, masterDamage: 0, range: 0,
    effect: { kind: 'buff', duration: 20, rate: { attack: [0.15, 0.35], defense: [0.2, 0.5] } },
    training: { use: 1.3, ...NO_HIT }, unlockCondition: { level: 5 },
  },
  skyStep: {
    skillId: 'skyStep', skillName: '비천보', category: 'archer', skillType: 'move',
    description: '땅을 박차고 뒤로 물러난다. 물러나는 동안에는 맞지 않는다.',
    mpCost: 8, cooldown: 7, baseDamage: 0, masterDamage: 0, range: 2,
    effect: { kind: 'dash', distance: [3, 4.5], evade: [0.35, 0.8] },
    training: { use: 0.4, ...NO_HIT }, unlockCondition: { level: 3 },
  },
  calmMind: {
    skillId: 'calmMind', skillName: '도심경', category: 'archer', skillType: 'heal',
    description: '고요히 마음을 다스려 HP와 MP 가운데 더 모자란 쪽을 채운다.',
    mpCost: 6, cooldown: 18, baseDamage: 0, masterDamage: 0, range: 0,
    effect: { kind: 'heal', hp: [0.22, 0.45], mp: [0.35, 0.6] },
    training: { use: 0.8, ...NO_HIT }, unlockCondition: { level: 2 },
  },
};
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];
export const SKILL_SLOTS = 3;

export const SKILL_TYPE_LABEL: Record<SkillType, string> = { attack: '공격', buff: '버프', guard: '방어', area: '광역', move: '이동', heal: '회복' };

export const MASTERY_LEVELS = [
  { from: 0, name: '초급' }, { from: 20, name: '중급' }, { from: 40, name: '숙련' },
  { from: 60, name: '고급' }, { from: 80, name: '달인' }, { from: 100, name: '대성' },
] as const;
/** 숙련도에 해당하는 단계 번호(0~5) */
export const masteryLevel = (mastery: number): number => MASTERY_LEVELS.filter((l) => mastery >= l.from).length - 1;

/** 자동사냥이 장착한 무공을 쓰는 조건 */
export const AUTO_SKILL = {
  /** HP나 MP가 이 비율보다 낮으면 회복한다 */
  healHp: 0.5,
  healMp: 0.25,
  /** 광역 무공을 쓰는 최소 적의 수 */
  areaTargets: 2,
  /** 적이 하나뿐이어도 이만큼 가까우면 광역 무공을 쓴다 */
  areaClose: 2.2,
  /** 적이 이 거리 안으로 들어오면 물러난다 */
  dashWithin: 1.7,
  /** 적이 이 거리 안에 있을 때만 버프와 방어 무공을 쓴다 */
  combatRange: 6.5,
  /** 방어 무공은 HP가 이 비율보다 낮을 때 쓴다 */
  guardHp: 0.9,
  /** HP가 넉넉해도 적이 이만큼 다가오면 방어 무공을 미리 쓴다 */
  guardClose: 2.5,
};
