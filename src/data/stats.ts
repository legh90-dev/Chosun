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
}
export type StatKey = keyof Stats;

export const STAT_LABEL: Record<StatKey, string> = {
  attack: '공격력', defense: '방어력', maxHp: '최대 HP', maxMp: '최대 MP', attackSpeed: '공격속도',
  accuracy: '명중률', critChance: '치명타 확률', moveSpeed: '이동속도', mpRegen: 'MP 회복(초당)', evasion: '회피율', penetration: '관통력',
};
export const STAT_KEYS = Object.keys(STAT_LABEL) as StatKey[];

const RATE: ReadonlySet<StatKey> = new Set(['attackSpeed', 'accuracy', 'critChance', 'moveSpeed', 'evasion', 'penetration']);
/** 화면 표시용 문자열 */
export function formatStat(key: StatKey, value: number): string {
  if (RATE.has(key)) return `${Math.round(value * 1000) / 10}%`;
  return `${key === 'mpRegen' ? Math.round(value * 10) / 10 : Math.round(value)}`;
}

/** 회피가 아무리 높아도 이 이상은 피하지 못한다 */
export const MAX_EVASION = 0.4;
export const MAX_PENETRATION = 0.8;

/** 능력치를 한 숫자로 요약한 전투력. 화면 표시에만 쓴다. */
export function combatPower(s: Stats): number {
  const offense = s.attack * 6 * (1 + s.attackSpeed) * (1 + s.critChance * 0.6) * Math.min(1.1, s.accuracy) * (1 + s.penetration * 0.25);
  const guard = (s.maxHp * 0.5 + s.defense * 8) * (1 + s.evasion);
  return Math.round(offense + guard + s.maxMp * 0.4 + s.mpRegen * 6 + s.moveSpeed * 100);
}
