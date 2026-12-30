import { settings, type EffectLevel } from '../systems/settings';

/**
 * 무공 이펙트의 세기. 꾸밈의 수와 크기만 줄이며, 실제로 닿는 자리의 빛, 무공의 색과 단계의 차이는 어느 세기에서나 남는다.
 * 저사양 모드를 켜면 고른 세기와 상관없이 가장 간단히 그린다.
 */
export const effectLevel = (): EffectLevel => (settings.lowSpec ? 'low' : settings.effects);

/** 겹친 빛이 이보다 많으면 꾸밈을 줄인다. 무공 하나는 10단계라도 '화려하게'의 한도 안에 든다 */
export const BUSY: Record<EffectLevel, number> = { high: 90, medium: 55, low: 0 };

/** 검객과 궁수의 모습이 함께 갖는 꾸밈 */
interface Ornate { motif: number; sparks: number; shards: number; quake: number; crack: boolean; outer: number; aura: number; pillar: number; shake: number; ghosts?: number; trail?: number; cuts?: number }

/** 고른 세기에 맞춘 모습. '화려하게'는 정해 둔 그대로다 */
export function soften<T extends Ornate>(look: T, level = effectLevel()): T {
  if (level === 'high') return look;
  const mid = level === 'medium';
  const some = (n: number) => Math.ceil(n * (mid ? 0.6 : 0.4));
  return {
    ...look, ...(look.ghosts === undefined ? {} : { ghosts: some(look.ghosts) }), ...(look.trail === undefined ? {} : { trail: some(look.trail) }), ...(look.cuts === undefined ? {} : { cuts: some(look.cuts) }),
    motif: some(look.motif), sparks: some(look.sparks), shards: some(look.shards), outer: 0,
    aura: look.aura * (mid ? 0.8 : 0.55), pillar: mid ? look.pillar * 0.8 : 0, quake: look.quake * (mid ? 0.9 : 0.7), crack: look.crack && mid, shake: mid ? look.shake * 0.6 : 0,
  };
}
