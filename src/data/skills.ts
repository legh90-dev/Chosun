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
