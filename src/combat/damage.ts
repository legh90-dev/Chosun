/** 공격력에 ±10% 편차를 준 뒤 방어력을 뺀다. 최소 1. */
export function rollDamage(attack: number, defense: number, rand: () => number): number {
  return Math.max(1, Math.round(attack * (0.9 + rand() * 0.2) - defense));
}
