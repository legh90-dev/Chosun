import type { DecorType, SmallProp } from './gameMap';
import type { MonsterType } from './monsters';

export type ZoneId = 'forest' | 'village' | 'valley' | 'blackwood' | 'temple';

/** 한 방향으로 구불구불 이어지는 길이나 개울. axis가 y면 y를 따라 뻗고 at은 그 x좌표다 */
export interface Lane {
  axis: 'x' | 'y';
  at: number;
  amp: number;
  period: number;
  phase?: number;
  /** 폭의 절반 */
  half: number;
  from: number;
  to: number;
}
/** 개울은 x를 따라 흐르고, crossings의 열에서만 건널 수 있다 */
export interface Stream extends Omit<Lane, 'axis'> {
  crossings: { from: number; to: number; kind: 'bridge' | 'ford' }[];
}

export interface Terrain {
  seed: number;
  entrance: { x: number; y: number };
  exit: { x: number; y: number };
  lanes: Lane[];
  streams: Stream[];
  /** 흙마당이나 돌마당 [x0, y0, x1, y1] */
  yards: [number, number, number, number][];
  /** 길을 가르는 절벽. 끝과 끝 사이의 빈 곳으로 돌아가야 한다 */
  ridges: { axis: 'x' | 'y'; at: number; from: number; to: number }[];
  buildings: { type: 'pavilion' | 'ruin'; tx: number; ty: number }[];
  landmarks: [type: SmallProp, tx: number, ty: number][];
  /** 흩어 놓는 물체의 비중 */
  props: Partial<Record<SmallProp, number>>;
  /** 물체 밀도: 어디나 [0], 우거진 곳에서 더해지는 양 [1] */
  density: [number, number];
  /** 아래쪽 가장자리를 막는 나무 */
  edge: Partial<Record<SmallProp, number>>;
  decor: Partial<Record<DecorType, number>>;
  decorRate: number;
}

export interface ZoneMonster {
  type: MonsterType;
  weight: number;
  /** 나타나는 깊이. 0은 입구, 1은 출구 */
  depth: [from: number, to: number];
}
export interface BossRule {
  type: MonsterType;
  /** 조건을 채운 뒤 몬스터를 하나 잡을 때마다 나타날 확률 */
  chance: number;
  /** 마지막으로 나타난 뒤 이만큼은 잡아야 다시 굴린다 */
  minKills: number;
  /** 처치하거나 사라진 뒤 다시 나타날 수 있을 때까지의 시간(초) */
  cooldownSec: number;
  /** 나타날 때의 알림 둘째 줄 */
  omen: string;
}
/** 준보스를 정해진 횟수만큼 잡으면 다음 준보스 대신 나타나는 사냥터의 주인 */
export interface LordRule extends Omit<BossRule, 'chance' | 'minKills' | 'cooldownSec'> {
  midBossKills: number;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  description: string;
  /** 추천 레벨. 넘거나 모자라도 들어갈 수 있다 */
  level: [min: number, max: number];
  /** 실제 입장 조건 */
  entryLevel: number;
  monsters: ZoneMonster[];
  /** 무리의 수와 무리 하나의 마릿수, 다시 나타나는 시간(초) */
  spawn: { areas: number; pack: number; respawnSec: number };
  midBoss: BossRule;
  lord?: LordRule;
  terrain: Terrain;
  look: {
    /** 나무, 바위, 건물에 곱하는 색 */
    tint: number;
    /** 화면에 흩날리는 것 */
    ambient: 'leaves' | 'ash' | 'mist' | 'embers' | 'fireflies';
    /** 미니맵 색: 땅, 길, 물, 나무 */
    map: [ground: string, path: string, water: string, tree: string];
  };
}

export const MAP_SIZE = 80;
const FLOWERS = { tuft: 55, flower: 31, bush: 14 };

/**
 * 사냥터 목록. 순서대로 입구와 출구가 이어진다.
 * 새 사냥터는 여기에 항목을 더하고 tools/art/ground.js에 지면 색을 정하면 된다.
 */
export const ZONES: readonly ZoneDef[] = [
  {
    id: 'forest', name: '초보자의 숲', level: [1, 10], entryLevel: 1,
    description: '개울이 흐르고 정자가 남아 있는 숲. 산짐승과 들개, 산적이 길목을 노린다.',
    monsters: [
      { type: 'boar', weight: 6, depth: [0, 0.75] }, { type: 'dhole', weight: 5, depth: [0.15, 1] }, { type: 'bandit', weight: 4, depth: [0.48, 1] },
    ],
    spawn: { areas: 20, pack: 4, respawnSec: 14 },
    midBoss: { type: 'madBeast', chance: 0.05, minKills: 20, cooldownSec: 120, omen: '숲이 술렁이고 새들이 날아오릅니다.' },
    terrain: {
      // 개울, 다리, 정자, 폐가는 0.4까지의 44칸 숲을 그대로 가운데에 두고 바깥으로 넓혔다.
      seed: 1920, entrance: { x: 40.5, y: 75.5 }, exit: { x: 40.5, y: 4.5 },
      lanes: [{ axis: 'y', at: 40, amp: 2, period: 7, phase: -18, half: 1.3, from: 3, to: 77 }, { axis: 'x', at: 24, amp: 3, period: 8, half: 1, from: 8, to: 72 }],
      streams: [{ at: 47, amp: 3, period: 6, phase: -18, half: 1.4, from: 0, to: 80, crossings: [{ from: 37, to: 39, kind: 'bridge' }, { from: 27, to: 28, kind: 'ford' }, { from: 58, to: 59, kind: 'ford' }] }],
      yards: [], ridges: [{ axis: 'x', at: 34, from: 6, to: 20 }],
      buildings: [{ type: 'pavilion', tx: 33, ty: 41 }, { type: 'ruin', tx: 48, ty: 31 }, { type: 'pavilion', tx: 60, ty: 63 }],
      landmarks: [['jangseung', 38, 35], ['jangseung', 43, 35], ['cairn', 44, 41], ['lantern', 36, 42], ['jangseung', 38, 71], ['jangseung', 43, 71], ['cairn', 18, 22], ['cairn', 62, 24]],
      props: { pine: 40, maple: 16, oak: 14, deadtree: 6, rock: 18, stump: 6 }, density: [0.06, 0.07],
      edge: { pine: 70, oak: 18, maple: 12 }, decor: FLOWERS, decorRate: 0.5,
    },
    look: { tint: 0xffffff, ambient: 'leaves', map: ['#86a15a', '#dcc08a', '#4fb0d4', '#4d6b38'] },
  },
  {
    id: 'village', name: '버려진 마을', level: [11, 20], entryLevel: 8,
    description: '사람이 떠난 폐가 사이로 원혼이 떠돌고 도깨비와 산적 두목이 자리를 잡았다.',
    monsters: [
      { type: 'wraith', weight: 6, depth: [0, 1] }, { type: 'dokkaebi', weight: 5, depth: [0.2, 1] }, { type: 'banditChief', weight: 3, depth: [0.5, 1] },
    ],
    spawn: { areas: 19, pack: 4, respawnSec: 14 },
    midBoss: { type: 'wraithElder', chance: 0.045, minKills: 25, cooldownSec: 150, omen: '빈집마다 울음소리가 새어 나옵니다.' },
    lord: { type: 'wraithLord', midBossKills: 3, omen: '마을을 뒤덮은 원한이 한곳으로 모여듭니다.' },
    terrain: {
      seed: 2711, entrance: { x: 40.5, y: 75.5 }, exit: { x: 52.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 40, amp: 1.2, period: 9, half: 1.6, from: 40, to: 77 }, { axis: 'y', at: 52, amp: 1.4, period: 8, half: 1.6, from: 3, to: 42 },
        { axis: 'x', at: 41, amp: 1, period: 10, half: 1.6, from: 8, to: 72 }, { axis: 'x', at: 21, amp: 1.2, period: 9, half: 1.3, from: 12, to: 70 }, { axis: 'y', at: 20, amp: 1, period: 9, half: 1.2, from: 20, to: 62 },
        { axis: 'x', at: 60, amp: 1, period: 9, half: 1.2, from: 18, to: 66 },
      ],
      streams: [], ridges: [],
      yards: [[25, 33, 35, 39], [44, 33, 50, 39], [12, 26, 18, 34], [56, 24, 66, 31], [24, 24, 32, 30], [46, 52, 56, 58], [24, 50, 34, 57], [58, 43, 66, 50]],
      buildings: [
        { type: 'ruin', tx: 29, ty: 35 }, { type: 'ruin', tx: 47, ty: 35 }, { type: 'ruin', tx: 14, ty: 29 }, { type: 'ruin', tx: 60, ty: 27 }, { type: 'ruin', tx: 27, ty: 26 },
        { type: 'ruin', tx: 50, ty: 54 }, { type: 'ruin', tx: 28, ty: 53 }, { type: 'pavilion', tx: 62, ty: 46 }, { type: 'ruin', tx: 38, ty: 14 }, { type: 'ruin', tx: 65, ty: 14 }, { type: 'ruin', tx: 14, ty: 48 },
      ],
      landmarks: [['jangseung', 37, 70], ['jangseung', 44, 70], ['well', 42, 38], ['well', 24, 60], ['lantern', 38, 44], ['lantern', 54, 38], ['cairn', 36, 58], ['tomb', 68, 58], ['tomb', 70, 60], ['tomb', 68, 62], ['tomb', 71, 63], ['tomb', 12, 14], ['tomb', 15, 12], ['tomb', 17, 15]],
      props: { deadtree: 30, pine: 14, oak: 10, rock: 18, stump: 16, tomb: 6 }, density: [0.045, 0.045],
      edge: { deadtree: 30, pine: 50, oak: 20 }, decor: { tuft: 62, bush: 26, reed: 12 }, decorRate: 0.42,
    },
    look: { tint: 0xd9cbbd, ambient: 'ash', map: ['#8f8b62', '#cdb088', '#5c8f9c', '#5d5a3c'] },
  },
  {
    id: 'valley', name: '안개 계곡', level: [21, 30], entryLevel: 17,
    description: '절벽 사이로 안개가 고인 계곡. 독을 품은 벌레와 산귀가 물가에 도사린다.',
    monsters: [
      { type: 'centipede', weight: 6, depth: [0, 1] }, { type: 'mountainGhost', weight: 5, depth: [0.2, 1] }, { type: 'shade', weight: 4, depth: [0.45, 1] },
    ],
    spawn: { areas: 19, pack: 4, respawnSec: 14 },
    midBoss: { type: 'miasmaGhost', chance: 0.045, minKills: 25, cooldownSec: 150, omen: '계곡 아래에서 푸른 독기가 피어오릅니다.' },
    terrain: {
      seed: 3307, entrance: { x: 34.5, y: 75.5 }, exit: { x: 46.5, y: 4.5 },
      lanes: [{ axis: 'y', at: 38, amp: 7, period: 11, half: 1.2, from: 3, to: 77 }],
      streams: [
        { at: 56, amp: 4, period: 9, half: 2.2, from: 0, to: 80, crossings: [{ from: 34, to: 36, kind: 'bridge' }, { from: 14, to: 15, kind: 'ford' }, { from: 62, to: 63, kind: 'ford' }] },
        { at: 27, amp: 4.5, period: 10, phase: 6, half: 2.2, from: 0, to: 80, crossings: [{ from: 44, to: 46, kind: 'bridge' }, { from: 18, to: 19, kind: 'ford' }, { from: 66, to: 67, kind: 'ford' }] },
      ],
      yards: [], ridges: [{ axis: 'y', at: 24, from: 34, to: 46 }, { axis: 'y', at: 58, from: 34, to: 48 }, { axis: 'x', at: 68, from: 46, to: 66 }, { axis: 'x', at: 14, from: 12, to: 32 }, { axis: 'y', at: 62, from: 8, to: 18 }],
      buildings: [{ type: 'pavilion', tx: 48, ty: 41 }],
      landmarks: [['cairn', 31, 71], ['cairn', 38, 71], ['cairn', 50, 8], ['lantern', 45, 44], ['jangseung', 42, 8]],
      props: { rock: 42, pine: 32, stump: 6, deadtree: 10, oak: 10 }, density: [0.075, 0.07],
      edge: { pine: 80, oak: 20 }, decor: { tuft: 40, reed: 34, bush: 18, flower: 8 }, decorRate: 0.6,
    },
    look: { tint: 0xc4dcd8, ambient: 'mist', map: ['#6f9a80', '#b9b48c', '#4a9db4', '#3f6652'] },
  },
  {
    id: 'blackwood', name: '검은 숲', level: [31, 40], entryLevel: 26,
    description: '한낮에도 빛이 들지 않는 숲. 산군이 다스리고 흉수와 악귀가 그 뒤를 따른다.',
    monsters: [
      { type: 'fiend', weight: 6, depth: [0, 1] }, { type: 'demon', weight: 5, depth: [0.2, 1] }, { type: 'tigerling', weight: 4, depth: [0.45, 1] },
    ],
    spawn: { areas: 20, pack: 4, respawnSec: 14 },
    midBoss: { type: 'sangun', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '검은 숲 깊은 곳에서 강력한 기운이 느껴집니다.' },
    terrain: {
      seed: 4159, entrance: { x: 30.5, y: 75.5 }, exit: { x: 50.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 32, amp: 4, period: 8, half: 1.1, from: 38, to: 77 }, { axis: 'y', at: 49, amp: 4, period: 9, half: 1.1, from: 3, to: 44 },
        { axis: 'x', at: 41, amp: 3, period: 7, half: 1.1, from: 10, to: 70 }, { axis: 'x', at: 18, amp: 3, period: 8, half: 1, from: 14, to: 66 }, { axis: 'x', at: 62, amp: 3, period: 8, half: 1, from: 14, to: 66 },
      ],
      streams: [], yards: [[36, 12, 44, 18]], ridges: [{ axis: 'y', at: 60, from: 48, to: 58 }, { axis: 'x', at: 30, from: 12, to: 28 }],
      buildings: [{ type: 'ruin', tx: 40, ty: 14 }],
      landmarks: [['jangseung', 27, 70], ['jangseung', 34, 70], ['cairn', 36, 20], ['cairn', 45, 20], ['cairn', 60, 38], ['tomb', 16, 58], ['tomb', 18, 60], ['lantern', 42, 38]],
      props: { pine: 46, deadtree: 22, oak: 14, rock: 10, stump: 8 }, density: [0.12, 0.1],
      edge: { pine: 78, deadtree: 22 }, decor: { tuft: 60, bush: 36, flower: 4 }, decorRate: 0.4,
    },
    look: { tint: 0x8d93b4, ambient: 'fireflies', map: ['#4a5a4c', '#8d7f66', '#3d6a7c', '#2c3a30'] },
  },
  {
    id: 'temple', name: '폐허가 된 사찰', level: [41, 50], entryLevel: 36,
    description: '불길이 휩쓸고 간 큰 절터. 원귀와 나찰이 무너진 전각을 차지하고 수호령마저 타락했다.',
    monsters: [
      { type: 'specter', weight: 6, depth: [0, 1] }, { type: 'rakshasa', weight: 5, depth: [0.2, 1] }, { type: 'guardian', weight: 4, depth: [0.45, 1] },
    ],
    spawn: { areas: 20, pack: 4, respawnSec: 14 },
    midBoss: { type: 'rakshasaKing', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '무너진 전각에서 붉은 불길이 솟구칩니다.' },
    lord: { type: 'ruinGuardian', midBossKills: 3, omen: '절터 전체가 울리며 잠든 수호령이 눈을 뜹니다.' },
    terrain: {
      seed: 5003, entrance: { x: 40.5, y: 75.5 }, exit: { x: 40.5, y: 4.5 },
      lanes: [{ axis: 'y', at: 40, amp: 0, period: 1, half: 2.1, from: 3, to: 77 }, { axis: 'x', at: 40, amp: 0, period: 1, half: 1.6, from: 10, to: 70 }],
      streams: [], ridges: [{ axis: 'y', at: 8, from: 20, to: 34 }, { axis: 'y', at: 71, from: 46, to: 58 }],
      yards: [[30, 50, 50, 62], [28, 28, 52, 46], [30, 10, 50, 20], [12, 34, 24, 48], [56, 34, 68, 48], [14, 12, 24, 22], [56, 14, 66, 24], [14, 56, 24, 66], [56, 56, 66, 66]],
      buildings: [
        { type: 'pavilion', tx: 32, ty: 31 }, { type: 'pavilion', tx: 48, ty: 31 }, { type: 'ruin', tx: 15, ty: 41 }, { type: 'ruin', tx: 65, ty: 41 }, { type: 'pavilion', tx: 34, ty: 13 }, { type: 'ruin', tx: 47, ty: 13 },
        { type: 'ruin', tx: 19, ty: 17 }, { type: 'pavilion', tx: 61, ty: 19 }, { type: 'ruin', tx: 19, ty: 61 }, { type: 'ruin', tx: 61, ty: 61 },
      ],
      landmarks: [
        ['pagoda', 34, 40], ['pagoda', 46, 40], ['pagoda', 35, 56], ['pagoda', 45, 56], ['pagoda', 21, 45], ['pagoda', 59, 45],
        ...([[36, 66], [44, 66], [36, 60], [44, 60], [36, 48], [44, 48], [36, 24], [44, 24], [30, 44], [50, 44]] as const).map(([x, y]): [SmallProp, number, number] => ['lantern', x, y]),
        ...([[31, 51], [49, 51], [31, 61], [49, 61], [29, 36], [51, 36], [31, 19], [49, 19], [13, 47], [67, 35], [57, 47], [23, 35], [15, 21], [65, 57], [23, 57], [57, 23]] as const).map(([x, y]): [SmallProp, number, number] => ['pillar', x, y]),
      ],
      props: { deadtree: 24, rock: 24, pillar: 14, pine: 20, stump: 10, cairn: 8 }, density: [0.05, 0.05],
      edge: { pine: 60, deadtree: 40 }, decor: { tuft: 66, bush: 26, flower: 8 }, decorRate: 0.4,
    },
    look: { tint: 0xe6c3ae, ambient: 'embers', map: ['#80785a', '#b7aa96', '#5c8f9c', '#5a5238'] },
  },
];

const BY_ID = new Map(ZONES.map((z) => [z.id, z]));
export const isZoneId = (v: unknown): v is ZoneId => BY_ID.has(v as ZoneId);
export const zoneDef = (id: ZoneId): ZoneDef => BY_ID.get(id)!;
/** 입구나 출구로 이어진 이웃 사냥터 */
export const neighborZone = (id: ZoneId, step: -1 | 1): ZoneDef | null => ZONES[ZONES.findIndex((z) => z.id === id) + step] ?? null;
/** 레벨에 가장 알맞은 사냥터 */
export const recommendedZone = (level: number): ZoneDef => ZONES.filter((z) => level >= z.level[0]).at(-1) ?? ZONES[0];
/** 추천 레벨에서 벗어난 만큼. 모자라면 음수, 범위 안이면 0 */
export const levelGap = ({ level: [min, max] }: ZoneDef, level: number): number => (level < min ? level - min : level > max ? level - max : 0);
