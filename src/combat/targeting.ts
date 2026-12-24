import type { CollisionMap } from '../systems/CollisionMap';
import { dist, type Vec2 } from '../systems/math';

/** 사거리 안에서 사선이 막히지 않은 가장 가까운 대상 */
export function findTarget<T extends { pos: Vec2; alive: boolean }>(
  from: Vec2,
  targets: readonly T[],
  range: number,
  map: CollisionMap,
): T | null {
  let best: T | null = null;
  let bestDist = range;
  for (const t of targets) {
    if (!t.alive) continue;
    const d = dist(from, t.pos);
    if (d <= bestDist && map.lineClear(from, t.pos, 'shot')) {
      best = t;
      bestDist = d;
    }
  }
  return best;
}
