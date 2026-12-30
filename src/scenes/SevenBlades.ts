import type { AppearanceId } from '../data/items';
import { isRich } from './artRise';
import { CIRCLE_W, type CombatEffects } from './CombatEffects';
import { effectLevel } from './effectLevel';

const BLUE = 0x5cc4ff;
const GOLD = 0xffd97a;
const WHITE = 0xffffff;
/** 휘두를 때 날 끝에서 튀는 빛의 수. 화려하게에서는 일곱 날에 하나씩이다 */
const TIPS = { high: 7, medium: 3, low: 0 } as const;
const SHARDS = { high: 4, medium: 2, low: 0 } as const;

export interface Swing { x: number; y: number; footY: number; angle: number; reach: number; arc: number; flip: boolean; heavy: boolean; hits: number }

/**
 * 칠지도를 들었을 때의 기본 공격. 늘 쓰는 검기와 타격 빛을 같은 크기의 전용 그림으로 바꿔 그리고, 세기에 따라 꾸밈을 더한다.
 * 이미 정해진 결과를 받아 그리기만 하므로 피해, 사거리, 공격 속도에는 아무것도 하지 않는다. 손으로 치든 자동사냥이든 같은 곳을 지난다.
 */
export class SevenBlades {
  /** 이번 휘두르기에 맞을 적의 수와 휘두른 때. 피해는 같은 프레임에 이어서 온다 */
  private left = 0;
  private at = -1;

  constructor(private readonly effects: CombatEffects, private readonly now: () => number) {}

  static worn(look: AppearanceId | null | undefined): boolean {
    return look === 'chiljido';
  }

  /** 다른 칼이나 무공을 휘둘렀다 */
  end(): void {
    this.left = 0;
  }

  slash(s: Swing): void {
    const { effects } = this;
    const { x, y, footY, angle, reach, arc, flip, heavy } = s;
    const level = effectLevel();
    const side = flip ? -1 : 1;
    this.left = s.hits;
    this.at = this.now();
    // 실제로 닿는 거리의 검기. 보통 칼의 검기와 자리, 크기, 장수가 같다
    effects.slash(x, y, footY, angle, { reach, arc, heavy, skill: null, flip, tint: WHITE, key: 'bladeSeven' });
    if (level === 'low' || !isRich(effects)) return;
    const depth = footY + (Math.sin(angle) >= 0 ? 2 : -2);
    if (level === 'high') effects.arc('bladeSeven', x, y, { from: angle - 0.72 * side, to: angle + 0.02 * side, reach: reach * 0.84, reachTo: reach * 0.96, flip, tint: BLUE, alpha: 0.4, delay: 45, duration: 260, depth: depth - 0.1 });
    if (heavy) effects.arc('bladeMoon', x, y, { from: angle - 0.4 * side, to: angle + 0.2 * side, reach: reach * 0.8, reachTo: reach, flip, tint: BLUE, alpha: 0.4, duration: 280, depth: depth - 0.2 });
    const n = TIPS[level];
    const r = reach * CIRCLE_W * 0.5 * 0.82;
    for (let i = 0; i < n; i++) {
      const q = angle + ((i + 0.5) / n - 0.5) * Math.min(arc, 3) * 0.85;
      const [cx, cy] = [Math.cos(q), Math.sin(q) * 0.5];
      effects.flash('spark', x + cx * r, y + cy * r, { from: 1.1, to: 0.5, duration: 220 + i * 14, rotation: Math.atan2(cy, cx) + 0.8 * side, toX: x + cx * (r + 14), toY: y + cy * (r + 14) - 5, tint: i % 2 ? BLUE : GOLD, depth: depth + 0.2 });
    }
  }

  /** 이 휘두르기가 적을 벴다. 그렸으면 true를 돌려주고, 보통 타격 빛은 그리지 않아도 된다 */
  hit(x: number, y: number, angle: number, crit: boolean): boolean {
    if (this.left <= 0 || this.at !== this.now()) return false;
    this.left--;
    const { effects } = this;
    const level = effectLevel();
    // 여럿을 한꺼번에 베어도 하얗게 뭉치지 않도록 그림의 색을 그대로 얹는다. 벤 방향을 비스듬히 가로지르는 칠지도 모양의 빛
    effects.flash('bladeSevenHit', x, y, { from: crit ? 0.5 : 0.38, to: crit ? 0.78 : 0.58, duration: crit ? 340 : 280, rotation: angle - 0.55, additive: false });
    if (crit) effects.flash('critBurst', x, y, { from: 0.35, to: 0.95, duration: 260, rotation: angle });
    if (SHARDS[level] && isRich(effects)) effects.shards(SHARDS[level], x, y, true);
    return true;
  }
}
