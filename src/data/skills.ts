import type { ClassId } from './classes';
import { ARTS } from './mastery';
import type { StatKey } from './stats';

/** [숙련도 0%, 숙련도 100%]일 때의 값. 그 사이는 비례해서 오른다 */
export type Scale = readonly [start: number, master: number];
export const atMastery = ([start, master]: Scale, mastery: number): number => start + ((master - start) * mastery) / 100;

export type SkillId = 'heavyShot' | 'volley' | 'fullMoon' | 'waterGuard' | 'skyStep' | 'calmMind' | 'insight' | 'arhat' | 'swiftHand' | 'armorBreak'
  | 'flash' | 'chainBlade' | 'crescent' | 'muhyeong' | 'ironWall' | 'swordAura';
/** 액티브는 눌러서 쓰고, 패시브는 장착한 동안 늘 적용된다 */
export type SkillMode = 'active' | 'passive';
export type SkillType = 'attack' | 'buff' | 'guard' | 'area' | 'move' | 'heal';
/** 무공을 익힐 수 있는 직업 */
export type SkillCategory = ClassId;

/** 칼을 휘둘러 쏜다. windup은 휘두르기 시작해 칼끝에서 떠나기까지(초), recover는 쏜 뒤 다음 공격까지 자세를 거두는 시간(초), accel은 쏜 뒤 빨라지는 정도(칸/초²). look은 날아가는 것의 모양 */
export interface Charge { windup: number; recover: number; accel: number; look: 'swordOrb' }

/** 무공이 실제로 하는 일. 새 무공은 되도록 이 가운데 하나를 골라 수치만 정한다. */
export type SkillEffect =
  /** 화살을 쏜다. 한 발이 targets명까지 꿰뚫는다 */
  | { kind: 'shot'; arrows: Scale; interval: number; targets: Scale; arrowSpeed: number; arrowRadius: number; charge?: Charge }
  /** 칼을 hits번 휘둘러, 휘두를 때마다 부채꼴 안의 적을 targets명까지 벤다 */
  | { kind: 'slash'; hits: Scale; interval: number; reach: Scale; arc: number; targets: Scale; windup: number }
  /** 주위의 적을 가까운 순서로 targets명까지 친다 */
  | { kind: 'nova'; radius: Scale; targets: Scale }
  /** 장착한 동안 능력치를 올린다. add는 더하고 rate는 비율로 올린다 */
  | { kind: 'passive'; add?: Partial<Record<StatKey, Scale>>; rate?: Partial<Record<StatKey, Scale>> }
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
  mode: SkillMode;
  grade: 'common' | 'uncommon' | 'rare';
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
  /** 패시브의 숙련 조건. 장착한 채 trigger가 일어나면 gain(%)만큼 오르되, interval초에 한 번만 센다 */
  practice?: { trigger: PracticeTrigger; gain: number; interval: number };
  unlockCondition: { level: number };
}
/** 명중, 치명타 명중, 방어력이 있는 적에게 명중, 피격 */
export type PracticeTrigger = 'hit' | 'crit' | 'pierce' | 'hurt';
export const PRACTICE_LABEL: Record<PracticeTrigger, string> = { hit: '적을 맞힐 때마다', crit: '치명타가 터질 때마다', pierce: '방어력이 있는 적을 맞힐 때마다', hurt: '적에게 맞을 때마다' };

const NO_HIT = { hit: 0, extra: 0, extraMax: 0 };
const PASSIVE = { category: 'archer', mode: 'passive', skillType: 'buff', mpCost: 0, cooldown: 0, baseDamage: 0, masterDamage: 0, range: 0, training: { use: 0, ...NO_HIT } } as const;

export const SKILLS: Record<SkillId, MartialArt> = {
  heavyShot: {
    skillId: 'heavyShot', mode: 'active', grade: 'common', skillName: '이격필살', category: 'archer', skillType: 'attack',
    description: '숨을 멈추고 온 힘을 실어 한 발을 쏜다. 익힐수록 강해지고 더 많은 적을 꿰뚫는다.',
    mpCost: 14, cooldown: 6, baseDamage: 3.2, masterDamage: 4.6, range: 7.5,
    effect: { kind: 'shot', arrows: [1, 1], interval: 0, targets: [1, 4], arrowSpeed: 21, arrowRadius: 0.2 },
    training: { use: 0.15, hit: 0.2, extra: 0.05, extraMax: 0.15 }, unlockCondition: { level: 1 },
  },
  volley: {
    skillId: 'volley', mode: 'active', grade: 'common', skillName: '연환격', category: 'archer', skillType: 'attack',
    description: '화살을 고리처럼 이어 쏜다. 익힐수록 이어지는 화살이 늘어난다.',
    mpCost: 13, cooldown: 7, baseDamage: 0.95, masterDamage: 1.1, range: 6.5,
    effect: { kind: 'shot', arrows: [4, 7], interval: 0.09, targets: [1, 1], arrowSpeed: 17, arrowRadius: 0.12 },
    training: { use: 0.15, hit: 0.2, extra: 0.05, extraMax: 0.15 }, unlockCondition: { level: 1 },
  },
  waterGuard: {
    skillId: 'waterGuard', mode: 'active', grade: 'common', skillName: '수벽', category: 'archer', skillType: 'guard',
    description: '물결 같은 기운을 둘러 한동안 피해를 대신 받게 한다.',
    mpCost: 12, cooldown: 20, baseDamage: 0, masterDamage: 0, range: 0,
    effect: { kind: 'shield', duration: 10, absorb: [0.2, 0.45] },
    training: { use: 0.8, ...NO_HIT }, unlockCondition: { level: 11 },
  },
  fullMoon: {
    skillId: 'fullMoon', mode: 'active', grade: 'rare', skillName: '만월경', category: 'archer', skillType: 'area',
    description: '보름달처럼 둥근 기운을 터뜨려 주위의 적을 한꺼번에 친다. 익힐수록 넓어지고 더 많은 적에게 닿는다.',
    mpCost: 16, cooldown: 9, baseDamage: 1.5, masterDamage: 2, range: 3,
    effect: { kind: 'nova', radius: [3, 4.2], targets: [5, 10] },
    training: { use: 0.15, hit: 0.15, extra: 0.03, extraMax: 0.12 }, unlockCondition: { level: 31 },
  },
  skyStep: {
    skillId: 'skyStep', mode: 'active', grade: 'uncommon', skillName: '비천보', category: 'archer', skillType: 'move',
    description: '땅을 박차고 뒤로 물러난다. 물러나는 동안에는 맞지 않는다.',
    mpCost: 8, cooldown: 7, baseDamage: 0, masterDamage: 0, range: 2,
    effect: { kind: 'dash', distance: [3, 4.5], evade: [0.35, 0.8] },
    training: { use: 0.4, ...NO_HIT }, unlockCondition: { level: 21 },
  },
  calmMind: {
    skillId: 'calmMind', mode: 'active', grade: 'common', skillName: '도심경', category: 'archer', skillType: 'heal',
    description: '고요히 마음을 다스려 HP와 MP 가운데 더 모자란 쪽을 채운다.',
    mpCost: 6, cooldown: 18, baseDamage: 0, masterDamage: 0, range: 0,
    effect: { kind: 'heal', hp: [0.22, 0.45], mp: [0.35, 0.6] },
    training: { use: 0.8, ...NO_HIT }, unlockCondition: { level: 11 },
  },
  insight: {
    ...PASSIVE, skillId: 'insight', grade: 'uncommon', skillName: '심안',
    description: '마음의 눈으로 적의 빈틈을 본다. 명중률과 치명타 확률이 오른다.',
    effect: { kind: 'passive', add: { accuracy: [0.04, 0.1], critChance: [0.06, 0.16] } },
    practice: { trigger: 'crit', gain: 0.08, interval: 1.5 }, unlockCondition: { level: 21 },
  },
  arhat: {
    ...PASSIVE, skillId: 'arhat', grade: 'rare', skillName: '나한기공',
    description: '산사에서 전해 온 호흡으로 몸을 단단히 한다. 공격력과 방어력이 오른다.',
    effect: { kind: 'passive', rate: { attack: [0.08, 0.2], defense: [0.1, 0.3] } },
    practice: { trigger: 'hurt', gain: 0.1, interval: 1.5 }, unlockCondition: { level: 41 },
  },
  swiftHand: {
    ...PASSIVE, skillId: 'swiftHand', grade: 'rare', skillName: '속사결',
    description: '시위를 놓기 전에 다음 화살을 쥔다. 공격속도가 오른다.',
    effect: { kind: 'passive', add: { attackSpeed: [0.08, 0.22] } },
    practice: { trigger: 'hit', gain: 0.05, interval: 1.5 }, unlockCondition: { level: 71 },
  },
  armorBreak: {
    ...PASSIVE, skillId: 'armorBreak', grade: 'rare', skillName: '파갑공',
    description: '갑옷의 이음매를 꿰뚫는다. 적의 방어력을 일부 무시한다.',
    effect: { kind: 'passive', add: { penetration: [0.15, 0.45] } },
    practice: { trigger: 'pierce', gain: 0.05, interval: 1.5 }, unlockCondition: { level: 111 },
  },
  // 검객
  flash: {
    skillId: 'flash', mode: 'active', grade: 'common', skillName: '일섬', category: 'swordsman', skillType: 'attack',
    description: '칼집에서 뽑는 순간 이미 베었다. 한 명에게 온 힘을 싣는다.',
    mpCost: 13, cooldown: 6, baseDamage: 3.9, masterDamage: 5.8, range: 2.2,
    effect: { kind: 'slash', hits: [1, 1], interval: 0, reach: [2.2, 2.6], arc: 1.1, targets: [1, 1], windup: 0.1 },
    training: { use: 0.15, hit: 0.2, extra: 0.05, extraMax: 0.15 }, unlockCondition: { level: 1 },
  },
  chainBlade: {
    skillId: 'chainBlade', mode: 'active', grade: 'common', skillName: '연환검', category: 'swordsman', skillType: 'attack',
    description: '칼끝이 고리를 그리며 쉬지 않고 이어진다. 익힐수록 이어지는 검격이 늘어난다.',
    mpCost: 14, cooldown: 7, baseDamage: 1, masterDamage: 1.2, range: 1.8,
    effect: { kind: 'slash', hits: [3, 6], interval: 0.16, reach: [1.8, 2], arc: 1.7, targets: [2, 3], windup: 0.08 },
    training: { use: 0.15, hit: 0.2, extra: 0.05, extraMax: 0.15 }, unlockCondition: { level: 1 },
  },
  crescent: {
    skillId: 'crescent', mode: 'active', grade: 'rare', skillName: '반월참', category: 'swordsman', skillType: 'area',
    description: '반달 모양의 큰 검격으로 앞을 휩쓴다. 익힐수록 넓어지고 더 많은 적을 벤다.',
    mpCost: 16, cooldown: 8, baseDamage: 1.8, masterDamage: 2.5, range: 2.8,
    effect: { kind: 'slash', hits: [1, 1], interval: 0, reach: [2.8, 3.6], arc: 3.4, targets: [5, 10], windup: 0.14 },
    training: { use: 0.15, hit: 0.15, extra: 0.03, extraMax: 0.12 }, unlockCondition: { level: 31 },
  },
  muhyeong: {
    skillId: 'muhyeong', mode: 'active', grade: 'rare', skillName: '무형검', category: 'swordsman', skillType: 'attack',
    description: '칼을 휘둘러 칼끝에서 둥근 검기를 날려 보낸다. 먼 곳의 한 명에게만 닿는다.',
    mpCost: 30, cooldown: 5, baseDamage: 2.5, masterDamage: 4, range: 6.5,
    effect: { kind: 'shot', arrows: [1, 1], interval: 0, targets: [1, 1], arrowSpeed: 19, arrowRadius: 0.26, charge: { windup: 0.12, recover: 0.33, accel: 60, look: 'swordOrb' } },
    // 숙련도(%)가 아니라 아래 DISCIPLINES의 수련 횟수로 자란다.
    training: { use: 0, ...NO_HIT }, unlockCondition: { level: 100 },
  },
  ironWall: {
    ...PASSIVE, category: 'swordsman', skillId: 'ironWall', grade: 'uncommon', skillType: 'guard', skillName: '철벽심법',
    description: '숨을 단전에 가라앉혀 몸을 쇠벽처럼 굳힌다. 방어력과 최대 HP가 오른다.',
    effect: { kind: 'passive', rate: { defense: [0.2, 0.55], maxHp: [0.06, 0.18] } },
    practice: { trigger: 'hurt', gain: 0.1, interval: 1.5 }, unlockCondition: { level: 11 },
  },
  swordAura: {
    ...PASSIVE, category: 'swordsman', skillId: 'swordAura', grade: 'rare', skillName: '검기집중',
    description: '흩어진 기운을 칼날에 모은다. 공격력과 치명타 확률이 오른다.',
    effect: { kind: 'passive', add: { critChance: [0.05, 0.14] }, rate: { attack: [0.08, 0.22] } },
    practice: { trigger: 'crit', gain: 0.08, interval: 1.5 }, unlockCondition: { level: 21 },
  },
};

/** 숙련도(%) 대신 실제로 쓴 횟수로 오래 갈고닦는 무공. 캐릭터의 레벨과는 상관없다 */
export interface Stage {
  name: string;
  /** 다음 단계까지 이 단계에서 채울 수련. 마지막 단계는 0 */
  need: number;
  /** 공격력에 곱하는 배율 */
  rate: number;
}
/** 필요한 수련을 정한 근거는 docs/v0.12.0-mastery-storage.md에 있다 */
export const DISCIPLINES: Partial<Record<SkillId, readonly Stage[]>> = {
  muhyeong: [
    { name: '입문', need: 500, rate: 2.5 }, { name: '초식', need: 1500, rate: 2.6 }, { name: '숙련', need: 4000, rate: 2.7 }, { name: '정교', need: 9000, rate: 2.85 }, { name: '완성', need: 60_000, rate: 3 },
    { name: '심화', need: 120_000, rate: 3.15 }, { name: '고수', need: 180_000, rate: 3.3 }, { name: '절정', need: 240_000, rate: 3.5 }, { name: '극의', need: 335_000, rate: 3.7 }, { name: '대성', need: 0, rate: 4 },
  ],
};
/** 수련 횟수가 이른 단계. index는 0부터, gained는 이 단계에서 채운 만큼 */
export function stageOf(stages: readonly Stage[], drill: number): { index: number; gained: number } {
  let index = 0;
  let gained = drill;
  while (index < stages.length - 1 && gained >= stages[index].need) gained -= stages[index++].need;
  return { index, gained };
}
/** 끝 단계에 이른 무공 */
export const mastered = (classId: ClassId, skills: { masteryLevel(id: SkillId): number }): SkillId[] => skillsOf(classId).filter((id) => DISCIPLINES[id] && skills.masteryLevel(id) === DISCIPLINES[id].length - 1);
/** 대성까지의 수련. 그 뒤로는 더 세지 않는다 */
export const fullDrill = (stages: readonly Stage[]): number => stages.reduce((sum, s) => sum + s.need, 0);

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];
/** 그 직업이 익힐 수 있는 무공 */
export const skillsOf = (classId: ClassId): SkillId[] => SKILL_IDS.filter((id) => SKILLS[id].category === classId);
/** 액티브와 패시브의 장착 칸 수. 서로 따로 센다 */
export const SKILL_SLOTS = 3;
export const SKILL_MODE_LABEL: Record<SkillMode, string> = { active: '액티브', passive: '패시브' };

export const SKILL_TYPE_LABEL: Record<SkillType, string> = { attack: '공격', buff: '강화', guard: '방어', area: '광역', move: '이동', heal: '회복' };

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
  /** 적이 이 거리 안에 있을 때만 방어 무공을 쓴다 */
  combatRange: 6.5,
  /** 방어 무공은 HP가 이 비율보다 낮을 때 쓴다 */
  guardHp: 0.9,
  /** HP가 넉넉해도 적이 이만큼 다가오면 방어 무공을 미리 쓴다 */
  guardClose: 2.5,
};

/** 숙련도가 오르는 까닭: 사용, 첫 명중, 추가 명중, 패시브의 숙련 조건 */
export const TRAIN_KINDS = ['use', 'hit', 'extra', 'practice'] as const;
export type TrainKind = (typeof TRAIN_KINDS)[number];
/** 한 번에 오르는 양(%) */
export const trainGain = (id: SkillId, kind: TrainKind): number => (kind === 'practice' ? SKILLS[id].practice?.gain ?? 0 : SKILLS[id].training[kind]);
/** 1초에 아무리 많아도 이만큼 일어난다 */
export function trainPerSec(id: SkillId, kind: TrainKind | 'art'): number {
  const { mode, cooldown, training, practice } = SKILLS[id];
  // 열 단계 숙련(data/mastery.ts)은 한 번 쓸 때 한 번 센다.
  if (kind === 'art') return ARTS[id] ? 1 / cooldown : 0;
  // 수련하는 무공은 쏜 것, 맞힌 것, 실전에서 쏜 것(practice)을 센다. 모두 재사용 시간보다 잦을 수 없다.
  if (DISCIPLINES[id]) return kind === 'extra' ? 0 : 1 / cooldown;
  if (kind === 'practice') return practice ? 1 / practice.interval : 0;
  if (mode === 'passive' || training[kind] === 0) return 0;
  return (kind === 'extra' ? Math.floor(training.extraMax / training.extra + 1e-9) : 1) / cooldown;
}
