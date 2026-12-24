import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const fx = (name: string, width: number, height: number, fn: ImageAsset['draw']): ImageAsset => ({
  url: `assets/effects/${name}.webp`, width, height, draw: fn,
});

export const EFFECTS = {
  arrow: fx('arrow', 96, 20, draw.arrow),
  piercingArrow: fx('piercingArrow', 190, 56, draw.piercingArrow),
  ghostFire: fx('ghostFire', 60, 60, draw.ghostFire),
  coin: fx('coin', 24, 24, draw.coin),
  expOrb: fx('expOrb', 30, 30, draw.expOrb),
  actorShadow: fx('actorShadow', 64, 32, draw.actorShadow),
  playerRing: fx('playerRing', 84, 42, draw.ring),
  glow: fx('glow', 64, 64, draw.softGlow),
  spark: fx('spark', 40, 10, draw.spark),
  hitBurst: fx('hitBurst', 96, 96, draw.burst),
  critBurst: fx('critBurst', 150, 150, draw.burst),
  smoke: fx('smoke', 64, 64, draw.softGlow),
  shockRing: fx('shockRing', 180, 90, draw.ring),
  pillar: fx('pillar', 120, 260, draw.pillar),
  crack: fx('crack', 170, 86, draw.ring),
  leaf: fx('leaf', 16, 12, draw.leaf),
  glint: fx('glint', 48, 12, draw.spark),
  vignette: { width: 512, height: 288, url: 'assets/effects/vignette.webp', draw: () => undefined },
} satisfies Record<string, ImageAsset>;
export type EffectKey = keyof typeof EFFECTS;
