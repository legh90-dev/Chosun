import type { SkillId } from '../data/skills';

/**
 * 베는 무공이 열 단계마다 어떻게 보이는지. 모습만 정하며, 닿는 거리와 각도, 맞는 수는 data/skills.ts가 정한 그대로다.
 * 1단계는 전부터 있던 모습이다. 그 위에 한 겹씩 더하므로 어느 단계도 전보다 초라해지지 않는다.
 */
export interface SlashLook {
  /** 검기의 색. 이어 벨 때는 차례로 돌려 쓴다 */
  tints: readonly number[];
  /** 겹치는 칼날과 잔상의 색 */
  inner: number;
  /** 뒤따르는 잔상의 수 */
  ghosts: number;
  /** 검기의 가장자리에 겹치는 얇은 칼날의 진하기. 0이면 없다 */
  edge: number;
  /** 엇갈려 지나가는 안쪽의 두 번째 검기 */
  twin: number;
  /** 실제로 닿는 곳보다 넓게 번지는 옅은 잔상의 크기. 0이면 없다. 닿는 곳으로 보이지 않게 늘 옅다 */
  outer: number;
  /** 무공마다의 무늬(일섬의 섬광, 연환검의 고리, 반월참의 반달)의 수 */
  motif: number;
  /** 칼이 지난 자리에 튀는 빛 */
  sparks: number;
  /** 맞은 적에게 남는 칼자국의 수와 크기, 파편 */
  cuts: number;
  cutSize: number;
  shards: number;
  /** 맞은 자리에 퍼지는 고리의 크기. 0이면 없다 */
  ring: number;
  /** 마지막 검격이 땅에 퍼뜨리는 고리와 금. 0이면 없다 */
  quake: number;
  crack: boolean;
  /** 쓰는 동안 몸에서 이는 기운 */
  aura: number;
  /** 뒤로 높이 솟는 기운의 크기. 0이면 없다 */
  pillar: number;
  /** 발밑의 팔괘 */
  runes: boolean;
  /** 마지막 검격이 맞을 때 화면이 흔들리는 세기 */
  shake: number;
  gold: boolean;
}
export type SlashArt = 'flash' | 'chainBlade' | 'crescent';
export const isSlashArt = (id: SkillId | null): id is SlashArt => id === 'flash' || id === 'chainBlade' || id === 'crescent';

const FIRST: SlashLook = {
  tints: [0xffffff], inner: 0xffffff, ghosts: 0, edge: 0, twin: 0, outer: 0, motif: 0, sparks: 0, cuts: 0, cutSize: 1, shards: 0, ring: 0, quake: 0, crack: false, aura: 0, pillar: 0, runes: false, shake: 0, gold: false,
};
/** 세 무공이 함께 따르는 차례. 앞 단계에서 달라지는 것만 적는다 */
const STEPS: readonly Partial<SlashLook>[] = [
  {},
  { ghosts: 1, sparks: 2 },
  { ghosts: 2, edge: 0.55, sparks: 3, cuts: 1, shards: 3 },
  { edge: 0.9, sparks: 6, cutSize: 1.35, shards: 5, ring: 0.5 },
  { ghosts: 3, edge: 1, twin: 0.9, motif: 2, aura: 0.55, sparks: 8, cuts: 2, cutSize: 1.4, shards: 8, ring: 0.7, quake: 1.05 },
  { outer: 1.1, aura: 0.65, shards: 9, ring: 0.75, quake: 1.15, shake: 0.0015 },
  { twin: 1, aura: 0.75, motif: 3, cutSize: 1.45, sparks: 9, shards: 11, ring: 0.85, quake: 1.25, shake: 0.002 },
  { ghosts: 4, outer: 1.15, aura: 0.9, sparks: 10, shards: 13, ring: 0.95, quake: 1.4, crack: true, shake: 0.0025 },
  { gold: true, aura: 1, motif: 4, cuts: 3, cutSize: 1.55, sparks: 11, shards: 16, ring: 1.05, quake: 1.6, pillar: 0.75, shake: 0.003 },
  { ghosts: 5, outer: 1.2, aura: 1.4, motif: 5, sparks: 14, cutSize: 1.85, shards: 20, ring: 1.3, quake: 2, pillar: 1.3, runes: true, shake: 0.0038 },
];
const GOLD = 0xffb52e;
/**
 * 무공마다의 색. 5단계까지는 본래의 색이 짙어지고, 6~8단계는 단계마다 바뀌며, 9단계부터 금빛이다.
 * 빛은 겹칠수록 희어지므로 색은 짙게 적는다. 밝은 것은 얇은 칼날(inner)뿐이다.
 */
const COLORS: Record<SlashArt, readonly (readonly [tints: readonly number[], inner: number])[]> = {
  // 뽑는 순간의 서늘한 한 줄기: 상아빛 → 청백 → 남보라 → 붉은 노을 → 금
  flash: [
    [[0xfff0d0], 0xffffff], [[0xfff0d0], 0xffd890], [[0xffe4b0], 0xffd890], [[0xffd48a], 0xffe8c0], [[0xffc060], 0xfff0d0],
    [[0x3aa0ff], 0xb8e4ff], [[0x6a5cff], 0xc8c0ff], [[0xff3a58], 0xffc0b0], [[GOLD], 0xffeab0], [[0xffa51e], 0xfff4cc],
  ],
  // 이어지는 고리: 구릿빛 → 옥빛 → 푸른빛 → 보라, 대성에서는 세 빛이 번갈아 돈다
  chainBlade: [
    [[0xffc890], 0xffffff], [[0xffc890], 0xff9c50], [[0xffb468], 0xffd8a8], [[0xff9440], 0xffd8a8], [[0xff7a2c, 0xffa83a], 0xffe0b0],
    [[0x18c890, 0x3adcb8], 0xb0ffe0], [[0x2088ff, 0x28c0f0], 0xb0e4ff], [[0x8a48ff, 0xd050f0], 0xe4c0ff], [[GOLD, 0xff8a20], 0xffe8a8], [[GOLD, 0x2a9cff, 0xff5a30], 0xfff0c0],
  ],
  // 달: 푸른 달빛 → 옥색 달 → 보랏빛 달 → 붉은 달 → 금빛 보름
  crescent: [
    [[0xa8d0ff], 0xffffff], [[0xa8d0ff], 0x5a98ff], [[0x8cbcff], 0xb8d8ff], [[0x6ca4ff], 0xc0dcff], [[0x4a8cff], 0xc8e0ff],
    [[0x14c4c0], 0xb0fff0], [[0x7050ff], 0xccc0ff], [[0xff2c48], 0xffb8a8], [[GOLD], 0xffeab0], [[0xffa820], 0xd0e8ff],
  ],
};
/** 무공의 결에 맞춘 것. 연환검은 짧게 여러 번 베므로 한 번에 내는 양을 줄인다 */
const OWN: Record<SlashArt, (look: SlashLook, stage: number) => Partial<SlashLook>> = {
  flash: (l) => ({ sparks: Math.ceil(l.sparks * 0.7) }),
  chainBlade: (l) => ({ ghosts: Math.min(2, l.ghosts), sparks: Math.ceil(l.sparks / 2), shards: Math.ceil(l.shards / 2), cutSize: l.cutSize * 0.8, ring: l.ring * 0.75, motif: Math.min(4, l.motif) }),
  crescent: (l) => ({ motif: Math.min(4, l.motif), ghosts: Math.min(3, l.ghosts), cuts: Math.min(2, l.cuts), shards: Math.ceil(l.shards * 0.7) }),
};
const build = (id: SlashArt): readonly SlashLook[] => {
  let look = FIRST;
  return STEPS.map((step, i) => {
    look = { ...look, ...step };
    const [tints, inner] = COLORS[id][i];
    return { ...look, ...OWN[id](look, i + 1), tints, inner };
  });
};
/** [단계 - 1] */
export const SLASH_LOOKS: Record<SlashArt, readonly SlashLook[]> = { flash: build('flash'), chainBlade: build('chainBlade'), crescent: build('crescent') };
