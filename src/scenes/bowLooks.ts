import type { SkillId } from '../data/skills';

/**
 * 궁수의 무공 여섯이 열 단계마다 어떻게 보이는지. 모습만 정하며, 피해와 닿는 거리, 막는 양과 채우는 양은 정하지 않는다.
 * 1단계는 전부터 있던 모습이고, 그 위에 한 겹씩 더한다.
 */
export interface BowLook {
  /** 무공의 색. 이어 쏘거나 여러 겹일 때는 차례로 돌려 쓴다 */
  tints: readonly number[];
  inner: number;
  /** 잔상의 수: 화살이 남기는 빛, 달빛의 갈래, 물결과 꽃잎의 겹, 물러난 자리에 남는 몸 */
  trail: number;
  /** 화살을 감싼 빛, 달, 물의 막, 연꽃, 바람의 크기. 0이면 없다 */
  halo: number;
  /** 무공마다의 무늬의 수: 꿰뚫은 고리, 화살을 감는 빛, 뜨는 달, 물방울, 둘레의 빛, 날개 */
  motif: number;
  sparks: number;
  /** 맞은 자리의 파편, 고리의 크기 */
  shards: number;
  ring: number;
  /** 땅에 퍼지는 고리와 금 */
  quake: number;
  crack: boolean;
  /** 실제로 닿는 곳보다 넓게 번지는 옅은 잔상의 크기. 만월경에만 쓴다 */
  outer: number;
  aura: number;
  pillar: number;
  runes: boolean;
  shake: number;
  gold: boolean;
}
export type BowArt = 'heavyShot' | 'volley' | 'fullMoon' | 'waterGuard' | 'calmMind' | 'skyStep';

const FIRST: BowLook = { tints: [0xffffff], inner: 0xffffff, trail: 0, halo: 0, motif: 0, sparks: 0, shards: 0, ring: 0, quake: 0, crack: false, outer: 0, aura: 0, pillar: 0, runes: false, shake: 0, gold: false };
/** 여섯 무공이 함께 따르는 차례. 앞 단계에서 달라지는 것만 적는다 */
const STEPS: readonly Partial<BowLook>[] = [
  {},
  { trail: 1, sparks: 3 },
  { trail: 2, halo: 0.5, sparks: 4, shards: 3 },
  { halo: 0.75, sparks: 6, shards: 5, ring: 0.5 },
  { trail: 3, halo: 1, motif: 2, aura: 0.55, sparks: 8, shards: 8, ring: 0.7, quake: 1.05 },
  { outer: 1.1, aura: 0.65, sparks: 10, shards: 9, ring: 0.75, quake: 1.15, shake: 0.0015 },
  { motif: 3, halo: 1.12, aura: 0.75, sparks: 11, shards: 11, ring: 0.85, quake: 1.25, shake: 0.002 },
  { trail: 4, halo: 1.2, outer: 1.15, aura: 0.9, sparks: 13, shards: 13, ring: 0.95, quake: 1.4, crack: true, shake: 0.0025 },
  { gold: true, halo: 1.32, aura: 1, motif: 4, sparks: 15, shards: 16, ring: 1.05, quake: 1.6, pillar: 0.75, shake: 0.003 },
  { trail: 5, halo: 1.5, outer: 1.2, aura: 1.4, motif: 5, sparks: 18, shards: 20, ring: 1.3, quake: 2, pillar: 1.3, runes: true, shake: 0.0038 },
];
const GOLD = 0xffb52e;
/** 무공마다의 색. 5단계까지는 본래의 색이 짙어지고, 6~8단계는 단계마다 바뀌며, 9단계부터 금빛이다 */
const COLORS: Record<BowArt, readonly (readonly [tints: readonly number[], inner: number])[]> = {
  // 불꽃 같은 한 발: 주황 → 푸른 불 → 남보라 → 붉은 혜성 → 금
  heavyShot: [
    [[0xff9a5a], 0xffffff], [[0xff9048], 0xffd890], [[0xff8438], 0xffd890], [[0xff7428], 0xffe0a8], [[0xff5c1a], 0xffe4b0],
    [[0x2a98ff], 0xb8e4ff], [[0x7a4cff], 0xd4c4ff], [[0xff2c48], 0xffc0b0], [[GOLD], 0xffeab0], [[0xffa51e], 0xfff4cc],
  ],
  // 이어지는 화살의 고리: 노랑 → 옥빛 → 하늘빛 → 자홍, 대성에서는 세 빛이 번갈아 난다
  volley: [
    [[0xffd070], 0xffffff], [[0xffc858], 0xfff0c0], [[0xffc040], 0xfff0c0], [[0xffb42c], 0xffecb8], [[0xffb020, 0xff7c2c], 0xffecb8],
    [[0x18c890, 0x3adcb8], 0xb0ffe0], [[0x2088ff, 0x28c0f0], 0xb0e4ff], [[0xb040ff, 0xff50b8], 0xf4c4ff], [[GOLD, 0xff8a20], 0xffe8a8], [[GOLD, 0x2a9cff, 0xff5a30], 0xfff0c0],
  ],
  // 달: 옅은 달빛 → 푸른 달 → 보랏빛 달 → 붉은 달 → 금빛 보름
  fullMoon: [
    [[0xfff0b8], 0xffffff], [[0xffeca8], 0xfff6d8], [[0xffe698], 0xfff6d8], [[0xffe088], 0xfff4d0], [[0xffd870], 0xfff4d0],
    [[0x4aa8ff], 0xc8e8ff], [[0x8c5cff], 0xdccaff], [[0xff3448], 0xffc0b0], [[GOLD], 0xffeab0], [[0xffb838], 0xd8ecff],
  ],
  // 물: 맑은 물 → 옥빛 여울 → 깊은 물 → 자줏빛 노을 → 금빛 물결
  waterGuard: [
    [[0x7fd4ff], 0xffffff], [[0x6cccff], 0xd0f0ff], [[0x58c4ff], 0xd0f0ff], [[0x46b8ff], 0xc8ecff], [[0x34a8ff], 0xc8ecff],
    [[0x10c8bc], 0xb0fff0], [[0x4064ff], 0xc0ccff], [[0x9a4cff], 0xe0c8ff], [[GOLD, 0x34a8ff], 0xffeab0], [[GOLD, 0x28c8f0], 0xfff4cc],
  ],
  // 연꽃: 새잎 → 옥빛 → 푸른 연꽃 → 붉은 연꽃 → 금련
  calmMind: [
    [[0xb8f29a], 0xffffff], [[0xa4ec84], 0xe4ffd4], [[0x90e870], 0xe4ffd4], [[0x78e05c], 0xdcffc8], [[0x5cd848], 0xdcffc8],
    [[0x14cc9c], 0xb8ffe4], [[0x4898ff], 0xc4e0ff], [[0xff5ca0], 0xffd0e4], [[GOLD], 0xffeab0], [[GOLD, 0x60e080], 0xfff4cc],
  ],
  // 바람: 옅은 바람 → 하늘빛 → 남보라 → 노을 → 금빛 바람
  skyStep: [
    [[0xa8f0d8], 0xffffff], [[0x90ecd0], 0xe0fff4], [[0x78e8c4], 0xe0fff4], [[0x5ce0b8], 0xd4fff0], [[0x3cd8ac], 0xd4fff0],
    [[0x28b0ff], 0xc0e8ff], [[0x7060ff], 0xd0c8ff], [[0xff60a8], 0xffd0e4], [[GOLD], 0xffeab0], [[GOLD, 0x50d8ff], 0xfff4cc],
  ],
};
/** 때리지 않는 무공은 땅을 가르거나 화면을 흔들지 않는다. 연환격은 여러 발이므로 한 발의 양을 줄인다 */
const CALM = { crack: false, shake: 0, outer: 0 };
const OWN: Record<BowArt, (look: BowLook) => Partial<BowLook>> = {
  heavyShot: () => ({ outer: 0 }),
  volley: (l) => ({ outer: 0, crack: false, shake: 0, trail: Math.min(3, l.trail), motif: Math.min(3, l.motif), sparks: Math.ceil(l.sparks / 2), shards: Math.ceil(l.shards / 3), ring: l.ring * 0.6, halo: l.halo * 0.72 }),
  fullMoon: (l) => ({ shards: Math.ceil(l.shards / 2), ring: l.ring * 0.8 }),
  waterGuard: () => CALM,
  calmMind: () => CALM,
  skyStep: () => CALM,
};
const build = (id: BowArt): readonly BowLook[] => {
  let look = FIRST;
  return STEPS.map((step, i) => {
    look = { ...look, ...step };
    const [tints, inner] = COLORS[id][i];
    return { ...look, ...OWN[id](look), tints, inner };
  });
};
/** [단계 - 1] */
export const BOW_LOOKS: Record<BowArt, readonly BowLook[]> = {
  heavyShot: build('heavyShot'), volley: build('volley'), fullMoon: build('fullMoon'), waterGuard: build('waterGuard'), calmMind: build('calmMind'), skyStep: build('skyStep'),
};
export const isBowArt = (id: SkillId | null | undefined): id is BowArt => !!id && Object.hasOwn(BOW_LOOKS, id);
