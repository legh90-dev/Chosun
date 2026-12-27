import type { ClassId } from './classes';
import { MAX_LEVEL } from './levels';

/** 레벨이 오를 때마다 받는 스텟 포인트 */
export const POINTS_PER_LEVEL = 3;
/** 그 레벨까지 받은 스텟 포인트의 합 */
export const earnedPoints = (level: number): number => POINTS_PER_LEVEL * (level - 1);

/** 저장 기록에 그대로 적히므로 이름을 바꾸지 않는다 */
export type AttributeKey = 'str' | 'agi' | 'qi' | 'wis' | 'kill' | 'vit';
/** 스텟마다 투자한 포인트 */
export type Attributes = Record<AttributeKey, number>;
export const ATTRIBUTES: Record<AttributeKey, { name: string; note: string }> = {
  str: { name: '힘', note: '공격력, 관통력' },
  agi: { name: '민첩성', note: '공격속도, 명중률, 회피율' },
  qi: { name: '기', note: '무공 피해, 최대 MP, MP 회복' },
  wis: { name: '지', note: '방어력, HP 회복량, 상태이상 저항' },
  kill: { name: '살기', note: '치명타 확률과 피해, 연속 공격' },
  vit: { name: '체력', note: '최대 HP' },
};
export const ATTRIBUTE_KEYS = Object.keys(ATTRIBUTES) as AttributeKey[];
export const noAttributes = (): Attributes => ({ str: 0, agi: 0, qi: 0, wis: 0, kill: 0, vit: 0 });
export const spentPoints = (a: Readonly<Attributes>): number => ATTRIBUTE_KEYS.reduce((n, k) => n + a[k], 0);

/** 직업마다 효율이 높은 스텟 */
export const SPECIALTY: Record<ClassId, AttributeKey> = { swordsman: 'str', archer: 'agi', taoist: 'qi', monk: 'wis', fighter: 'kill' };
export const SPECIALTY_RATE = 1.3;

/** 한 스텟에 많이 투자할수록 낮아지는 효율(%). upTo까지의 포인트에 적용한다 */
export const SOFT_CAP: readonly { upTo: number; percent: number }[] = [
  { upTo: 200, percent: 100 }, { upTo: 500, percent: 80 }, { upTo: 900, percent: 60 }, { upTo: 1400, percent: 40 }, { upTo: Infinity, percent: 20 },
];
/** 다음 1포인트의 효율(%) */
export const nextEfficiency = (points: number): number => SOFT_CAP.find((s) => points < s.upTo)!.percent;

/** 투자한 포인트 → 구간별 효율 → 특화 배율. 여기서는 반올림하지 않는다 */
export function effectivePoints(points: number, specialty = false): number {
  let sum = 0;
  let from = 0;
  for (const { upTo, percent } of SOFT_CAP) {
    // 정수(%)로 더한 뒤 한 번만 나눠 오차가 쌓이지 않게 한다.
    sum += Math.max(0, Math.min(points, upTo) - from) * percent;
    from = upTo;
  }
  return (sum / 100) * (specialty ? SPECIALTY_RATE : 1);
}

/** 유효 1포인트의 효과. 0.001은 0.1%다 */
export const PER_POINT = {
  attack: 0.001, penetration: 0.0002,
  attackSpeed: 0.0005, accuracy: 0.0001, evasion: 0.00012,
  skillDamage: 0.0011, maxMp: 0.0015, mpRegen: 0.0015,
  defense: 0.0012, healing: 0.001, resist: 0.0006,
  critChance: 0.0003, critDamage: 0.0008, comboChance: 0.0002,
  maxHp: 0.0014,
  /** 특화 스텟이 덤으로 올리는 공격력 */
  specialtyAttack: 0.0005,
};

export interface AttributeBonus {
  /** 최종값에 곱하는 비율의 증가분 */
  rate: { attack: number; defense: number; maxHp: number; maxMp: number; mpRegen: number };
  /** 최종값에 더하는 값 */
  add: { penetration: number; attackSpeed: number; accuracy: number; evasion: number; skillDamage: number; healing: number; resist: number; critChance: number; critDamage: number; comboChance: number };
}
/** 투자한 스텟이 능력치에 주는 효과. 상한은 Player.refreshStats가 맡는다 */
export function attributeBonus(classId: ClassId, a: Readonly<Attributes>): AttributeBonus {
  const main = SPECIALTY[classId];
  const p = (k: AttributeKey) => effectivePoints(a[k], k === main);
  const [str, agi, qi, wis, kill, vit] = ATTRIBUTE_KEYS.map(p);
  const c = PER_POINT;
  return {
    rate: { attack: str * c.attack + p(main) * c.specialtyAttack, defense: wis * c.defense, maxHp: vit * c.maxHp, maxMp: qi * c.maxMp, mpRegen: qi * c.mpRegen },
    add: {
      penetration: str * c.penetration, attackSpeed: agi * c.attackSpeed, accuracy: agi * c.accuracy, evasion: agi * c.evasion, skillDamage: qi * c.skillDamage,
      healing: wis * c.healing, resist: wis * c.resist, critChance: kill * c.critChance, critDamage: kill * c.critDamage, comboChance: kill * c.comboChance,
    },
  };
}

/** 직업마다 권하는 투자 비율. '추천 배분' 단추와 몬스터의 세기가 이 비율을 따른다 */
export const RECOMMENDED: Record<ClassId, Readonly<Attributes>> = {
  swordsman: { str: 40, agi: 0, qi: 10, wis: 10, kill: 15, vit: 25 },
  archer: { str: 20, agi: 40, qi: 0, wis: 5, kill: 15, vit: 20 },
  taoist: { str: 0, agi: 0, qi: 45, wis: 15, kill: 15, vit: 25 },
  monk: { str: 15, agi: 0, qi: 20, wis: 40, kill: 0, vit: 25 },
  fighter: { str: 20, agi: 15, qi: 0, wis: 0, kill: 40, vit: 25 },
};
/** points를 추천 비율에 가장 가까워지도록 나눈다. 이미 투자한 것(have)도 셈에 넣는다 */
export function recommend(classId: ClassId, points: number, have: Readonly<Attributes> = noAttributes()): Attributes {
  const weight = RECOMMENDED[classId];
  const plan = noAttributes();
  for (let i = 0; i < points; i++) {
    let best: AttributeKey | null = null;
    for (const k of ATTRIBUTE_KEYS) {
      if (weight[k] > 0 && (best === null || (have[k] + plan[k] + 1) / weight[k] < (have[best] + plan[best] + 1) / weight[best])) best = k;
    }
    plan[best!]++;
  }
  return plan;
}

/** 저장 기록에서 읽은 투자량이 쓸 수 있는 값인지. 정수가 아니거나 받은 포인트보다 많으면 거짓 */
export function validAttributes(v: unknown, level: number): v is Attributes {
  if (typeof v !== 'object' || v === null) return false;
  const a = v as Record<string, unknown>;
  return ATTRIBUTE_KEYS.every((k) => Number.isSafeInteger(a[k]) && (a[k] as number) >= 0) && spentPoints(a as Attributes) <= earnedPoints(Math.min(level, MAX_LEVEL));
}
/** 아는 스텟만 옮겨 담는다 */
export const pickAttributes = (a: Readonly<Attributes>): Attributes => Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, a[k]])) as Attributes;
