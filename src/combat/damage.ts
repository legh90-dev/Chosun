/** 공격력에 ±10% 편차를 준 뒤 방어력을 뺀다. 최소 1. */
export function rollDamage(attack: number, defense: number, rand: () => number): number {
  return Math.max(1, Math.round(attack * (0.9 + rand() * 0.2) - defense));
}

/** 방어력이 아무리 높아도 몬스터의 공격력에서 이만큼은 받는다. 방어에만 투자해 무적이 되는 것을 막는다 */
export const MIN_HURT_SHARE = 0.15;
