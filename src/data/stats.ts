/** 캐릭터 능력치. 비율 항목(attackSpeed 이하 rate 표시)은 0.05 = 5%다. */
export interface Stats {
  maxHp: number;
  maxMp: number;
  attack: number;
  defense: number;
  /** 공격 속도 증가율 */
  attackSpeed: number;
  /** 명중률. 대상의 회피율을 뺀 값이 실제로 맞을 확률이다 */
  accuracy: number;
  critChance: number;
  /** 이동 속도 증가율 */
  moveSpeed: number;
  /** 초당 MP 회복량 */
  mpRegen: number;
  /** 회피율 */
  evasion: number;
  /** 관통력. 대상의 방어력을 이 비율만큼 무시한다 */
  penetration: number;
  /** 치명타가 났을 때의 피해 배율. 1.6이면 160% */
  critDamage: number;
  /** 무공과 직업 기술의 피해 증가율 */
  skillDamage: number;
  /** 맞힌 뒤 곧바로 한 번 더 치는 확률 */
  comboChance: number;
  /** HP 회복량 증가율. 물약, 무공, 자연 회복에 모두 적용한다 */
  healing: number;
  /** 독, 둔화, 저주의 피해와 시간을 줄이는 비율 */
  resist: number;
}
export type StatKey = keyof Stats;

export const STAT_LABEL: Record<StatKey, string> = {
  attack: '공격력', defense: '방어력', maxHp: '최대 HP', maxMp: '최대 MP', attackSpeed: '공격속도',
  accuracy: '명중률', critChance: '치명타 확률', moveSpeed: '이동속도', mpRegen: 'MP 회복(초당)', evasion: '회피율', penetration: '관통력',
  critDamage: '치명타 피해', skillDamage: '무공 피해', comboChance: '연속 공격', healing: 'HP 회복량', resist: '상태이상 저항',
};
export const STAT_KEYS = Object.keys(STAT_LABEL) as StatKey[];

const RATE: ReadonlySet<StatKey> = new Set(['attackSpeed', 'accuracy', 'critChance', 'moveSpeed', 'evasion', 'penetration', 'critDamage', 'skillDamage', 'comboChance', 'healing', 'resist']);
/** 화면 표시용 문자열 */
export function formatStat(key: StatKey, value: number): string {
  if (RATE.has(key)) return `${Math.round(value * 1000) / 10}%`;
  return `${key === 'mpRegen' ? Math.round(value * 10) / 10 : Math.round(value)}`;
}

/** 회피가 아무리 높아도 이 이상은 피하지 못한다 */
export const MAX_EVASION = 0.4;
export const MAX_PENETRATION = 0.8;
/** 스텟 투자만으로는 이 위로 오르지 않는다. 장비와 무공으로 이미 넘었으면 깎지 않는다 */
export const ATTRIBUTE_LIMIT = { critChance: 0.75, comboChance: 0.3, resist: 0.7 } as const;

/** 능력치를 한 숫자로 요약한 전투력. 화면 표시에만 쓴다. */
export function combatPower(s: Stats): number {
  const offense = s.attack * 6 * (1 + s.attackSpeed) * (1 + s.critChance * (s.critDamage - 1)) * (1 + s.comboChance * 0.6) * (1 + s.skillDamage * 0.35) * Math.min(1.1, s.accuracy) * (1 + s.penetration * 0.25);
  const guard = (s.maxHp * 0.5 + s.defense * 8) * (1 + s.evasion);
  return Math.round(offense + guard + s.maxMp * 0.4 + s.mpRegen * 6 + s.moveSpeed * 100);
}
