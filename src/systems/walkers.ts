import type { WalkerDef } from '../data/town';
import { dist, type Vec2 } from './math';

/** 오가는 사람의 지금 자리와 걷는 쪽. 시각만으로 정해지므로 따로 셈하거나 저장하지 않는다 */
export function walkerAt({ path, pace, from }: WalkerDef, sec: number): { pos: Vec2; dir: Vec2 } {
  const legs = path.slice(1).map((p, i) => dist(path[i], p));
  const whole = legs.reduce((a, b) => a + b, 0);
  const gone = (from * whole * 2 + sec * pace) % (whole * 2);
  const back = gone > whole;
  let left = back ? whole * 2 - gone : gone;
  let i = 0;
  while (i < legs.length - 1 && left > legs[i]) left -= legs[i++];
  const [a, b] = [path[i], path[i + 1]];
  const [dx, dy] = [(b.x - a.x) / legs[i], (b.y - a.y) / legs[i]];
  return { pos: { x: a.x + dx * left, y: a.y + dy * left }, dir: back ? { x: -dx, y: -dy } : { x: dx, y: dy } };
}
