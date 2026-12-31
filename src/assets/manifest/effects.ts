import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const fx = (width: number, height: number, fn: ImageAsset['draw']): ImageAsset => ({
  width, height, draw: fn,
});

export const EFFECTS = {
  arrow: fx(96, 20, draw.arrow),
  piercingArrow: fx(190, 56, draw.piercingArrow),
  ghostFire: fx(60, 60, draw.ghostFire),
  venom: fx(56, 56, draw.ghostFire),
  soulFire: fx(60, 60, draw.ghostFire),
  enemyArrow: fx(84, 20, draw.arrow),
  shuriken: fx(30, 30, draw.spark),
  explosion: fx(170, 170, draw.burst),
  /** 범위 공격이 떨어질 자리. 지름 180px */
  dangerZone: fx(188, 94, draw.ring),
  /** 붉은 달이 뜬 사냥터의 하늘 */
  redMoon: fx(200, 200, draw.softGlow),
  coin: fx(24, 24, draw.coin),
  expOrb: fx(30, 30, draw.expOrb),
  actorShadow: fx(64, 32, draw.actorShadow),
  playerRing: fx(84, 42, draw.ring),
  glow: fx(64, 64, draw.softGlow),
  spark: fx(40, 10, draw.spark),
  hitBurst: fx(96, 96, draw.burst),
  critBurst: fx(150, 150, draw.burst),
  /** 칼이 지나간 초승달. 오른쪽을 향하며 반지름은 92px이다 */
  slashArc: fx(200, 200, draw.softGlow),
  /** 검객 무공의 단계마다 겹치는 것. 얇은 칼날과 반달(slashArc와 같은 자리), 곧게 뻗는 섬광, 몸에서 이는 기운 */
  bladeEdge: fx(200, 200, draw.softGlow), bladeMoon: fx(200, 200, draw.softGlow), bladeLance: fx(240, 40, draw.spark), bladeAura: fx(120, 170, draw.softGlow),
  /** 칠지도의 기본 공격. 일곱 갈래 검기(slashArc와 같은 자리)와, 맞은 자리에 남는 칠지도 모양의 빛. 색이 그림에 들어 있다 */
  bladeSeven: fx(200, 200, draw.softGlow), bladeSevenHit: fx(170, 90, draw.burst),
  /** 태조의 궁의 기본 공격. 꼬리까지 그린 금빛 화살과, 맞은 자리에 퍼지는 금빛 충격파. 오른쪽으로 날아간다 */
  bowRoyal: fx(168, 34, draw.arrow), bowRoyalHit: fx(150, 150, draw.burst),
  /** 궁수 무공의 단계마다 겹치는 것. 화살을 감싼 빛(머리가 오른쪽), 화살이 꿰뚫은 고리, 보름달, 물의 막, 위에서 본 연꽃, 바람의 날개 */
  bowComet: fx(240, 64, draw.spark), bowRing: fx(56, 140, draw.softGlow), bowMoon: fx(200, 200, draw.softGlow), bowShell: fx(170, 210, draw.softGlow), bowLotus: fx(200, 200, draw.softGlow), bowWing: fx(220, 130, draw.softGlow),
  /** 무형검의 둥근 검기. 가운데 공, 도는 태극과 삼태극, 바깥 고리, 퍼지는 물결을 겹쳐 그린다 */
  swordOrb: fx(128, 128, draw.softGlow), orbSwirl: fx(128, 128, draw.softGlow), orbTrine: fx(128, 128, draw.softGlow), orbEdge: fx(144, 144, draw.softGlow), orbWave: fx(144, 144, draw.softGlow), orbRunes: fx(200, 200, draw.softGlow),
  smoke: fx(64, 64, draw.softGlow),
  shockRing: fx(180, 90, draw.ring),
  pillar: fx(120, 260, draw.pillar),
  crack: fx(170, 86, draw.ring),
  leaf: fx(16, 12, draw.leaf),
  glint: fx(48, 12, draw.spark),
  // 화면 가장자리를 어둡게 하는 네 띠
  vignetteTop: fx(256, 27, () => undefined), vignetteBottom: fx(256, 27, () => undefined),
  vignetteLeft: fx(48, 90, () => undefined), vignetteRight: fx(48, 90, () => undefined),
  /** 색을 입혀 막대와 점으로 쓰는 흰색 조각 */
  white: fx(4, 4, draw.white), dot: fx(24, 24, draw.disc(24, '#fff')),
} satisfies Record<string, ImageAsset>;
export type EffectKey = keyof typeof EFFECTS;
