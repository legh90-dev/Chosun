import { settings } from '../systems/settings';
import { GROUND, type CombatEffects } from './CombatEffects';

/** 겹친 빛이 이보다 많으면 실제로 닿는 자리의 빛은 그대로 두고 꾸밈을 줄인다. 무공 하나는 10단계라도 이 안에 든다 */
const BUSY = 90;
export const isRich = (effects: CombatEffects): boolean => !settings.lowSpec && effects.layers < BUSY;

export interface RiseLook { tints: readonly number[]; inner: number; aura: number; pillar: number; runes: boolean }

/** 무공을 쓰는 몸에서 이는 기운. 검객과 궁수의 무공이 함께 쓴다 */
export function artRise(effects: CombatEffects, look: RiseLook, x: number, footY: number, time: number): void {
  const [tint] = look.tints;
  if (look.aura) {
    effects.flash('bladeAura', x, footY - 52, { from: 0.75, to: 0.95 + look.aura * 0.3, duration: time, depth: footY - 1, tint, alpha: Math.min(1, look.aura) });
    if (isRich(effects)) {
      effects.flash('bladeAura', x, footY - 44, { from: 0.55, to: 0.8, duration: time * 0.8, depth: footY + 1, tint: look.inner, alpha: look.aura * 0.35 });
      effects.flash('glow', x, footY - 44, { from: 1.4, to: 2.2 + look.aura, duration: time, depth: footY - 2, tint, alpha: 0.5 });
    }
  }
  if (look.pillar) effects.flash('bladeAura', x, footY - 100 * look.pillar, { from: look.pillar * 1.3, to: look.pillar * 1.8, duration: time + 260, depth: footY - 3, tint });
  if (!look.runes) return;
  // 10단계: 몸을 감싸고 두 겹으로 퍼지는 고리와 발밑의 팔괘
  if (isRich(effects)) for (const i of [0, 1]) effects.arc('orbWave', x, footY, { from: 0, to: 1, reach: 1 + i * 0.3, reachTo: 1.9 + i * 0.3, flip: false, tint: i ? look.inner : tint, alpha: 0.8, delay: 60 + i * 110, duration: 460, depth: footY - 4 });
  effects.arc('orbRunes', x, footY, { from: 0, to: 1.1, reach: 1, reachTo: 1.12, flip: false, tint, duration: time + 260, depth: GROUND + 1 });
}
