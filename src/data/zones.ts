import type { DecorType, SmallProp } from './gameMap';
import { MONSTERS, levelFactor, type MonsterType } from './monsters';

export type ZoneId = 'forest' | 'field' | 'valley' | 'blackwood' | 'stronghold' | 'coast' | 'graves' | 'wraithvale' | 'ghostwood' | 'hellgate';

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
/** 개울은 x를 따라 흐르고, crossings의 열에서만 건널 수 있다. 바다는 axis를 y로 두어 한쪽을 물로 채운다 */
export interface Stream extends Omit<Lane, 'axis'> {
  axis?: 'x' | 'y';
  crossings: { from: number; to: number; kind: 'bridge' | 'ford' }[];
}

export type BuildingType = 'pavilion' | 'ruin' | 'hut' | 'tent' | 'watchtower' | 'hellGate' | TownBuilding;
/** 청운마을의 집. 그림은 마을에 들어갈 때만 불러온다 */
export type TownBuilding = 'dojang' | 'smithy' | 'store' | 'warehouse' | 'inn' | 'station' | 'stall' | 'thatch' | CityBuilding | DosungBuilding | GwanaBuilding;
/** 한양의 집. hang은 길 북쪽에서 남쪽을 보는 행랑, side는 길 서쪽에서 동쪽을 보는 행랑의 한 토막이다. 토막을 이어 놓아 긴 행랑을 만든다 */
/**
 * 도성의 다른 구역에 서는 집. sungnyemun 숭례문, seong 성벽 한 토막, gwanghwamun 광화문, gungdam 궁담 한 토막, jeongak 궁 안의 전각,
 * cheong 관청 본채, gwanmun 관청 대문, damx/damy 동서/남북으로 뻗은 담 한 토막, sacheong 활터의 대청, yeokgwan 역관, gotgan 곳간, dajang 대장간,
 * naruboat 나룻배, dotbae 돛배
 */
export type DosungBuilding = 'sungnyemun' | 'seong' | 'yeokgwan' | 'gotgan' | 'naruboat' | 'dotbae';
export type GwanaBuilding = 'gwanghwamun' | 'gungdam' | 'jeongak' | 'cheong' | 'gwanmun' | 'damx' | 'damy' | 'sacheong' | 'dajang';
export type CityBuilding = 'bellTower' | 'giwa' | 'choga' | 'booth' | 'hangFish' | 'hangGoods' | 'hangCloth' | 'hangArms' | 'hangPaper' | 'hangGrain' | 'hangShut' | 'hangBack' | 'sideOpen' | 'sideShut';

export interface Terrain {
  seed: number;
  entrance: { x: number; y: number };
  exit: { x: number; y: number };
  lanes: Lane[];
  streams: Stream[];
  /** 흙마당이나 돌마당 [x0, y0, x1, y1] */
  yards: [number, number, number, number][];
  /** 길과 마당 가운데 돌을 깐 곳. 그림에만 쓴다 */
  paved?: [number, number, number, number][];
  /** 길을 가르는 절벽이나 목책. 끝과 끝 사이의 빈 곳으로 돌아가야 한다. 길과 만나는 곳은 열려 있다 */
  ridges: { axis: 'x' | 'y'; at: number; from: number; to: number; kind?: 'cliff' | 'palisade' }[];
  buildings: { type: BuildingType; tx: number; ty: number }[];
  landmarks: [type: SmallProp, tx: number, ty: number][];
  /** 흩어 놓는 물체의 비중 */
  props: Partial<Record<SmallProp, number>>;
  /** 물체 밀도: 어디나 [0], 우거진 곳에서 더해지는 양 [1] */
  density: [number, number];
  /** 다리를 돌로 놓는다. 나무 난간을 세우지 않고 지면 그림에 돌난간을 그린다 */
  stoneBridge?: boolean;
  /** 화면 위쪽 두 면도 절벽 대신 나무로 막는다. 도성 안에는 절벽이 없다 */
  backTrees?: boolean;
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
  monsters: ZoneMonster[];
  /**
   * 무리의 수와 무리 하나의 마릿수, 다시 나타나는 시간(초).
   * near는 주인공 둘레에 유지하려는 마릿수다. 이보다 적으면 가까운 자리부터 더 빨리 채운다.
   */
  spawn: { areas: number; pack: number; respawnSec: number; near: number };
  midBoss: BossRule;
  lord: LordRule;
  /** 준보스가 보스소환주문서를 떨어뜨릴 확률. 없으면 SCROLL_CHANCE */
  scrollChance?: number;
  terrain: Terrain;
  look: {
    /** 나무, 바위, 건물에 곱하는 색 */
    tint: number;
    /** 화면에 흩날리는 것 */
    ambient: 'leaves' | 'ash' | 'mist' | 'embers' | 'fireflies' | 'souls';
    /** 배경에 깔리는 소리 */
    sound: 'birds' | 'plain' | 'gorge' | 'night' | 'camp' | 'sea' | 'grave' | 'whisper' | 'hell';
    /** 화면 전체에 옅게 덮는 색 */
    veil?: { color: number; alpha: number };
    /** 하늘에 뜬 붉은 달 */
    redMoon?: boolean;
    /** 미니맵 색: 땅, 길, 물, 나무 */
    map: [ground: string, path: string, water: string, tree: string];
  };
}

/** 보스소환주문서의 기본 드롭 확률 */
export const SCROLL_CHANCE = 0.05;
export const MAP_SIZE = 80;
const FLOWERS = { tuft: 55, flower: 31, bush: 14 };

/**
 * 사냥터 목록. 순서대로 입구와 출구가 이어진다.
 * 새 사냥터는 여기에 항목을 더하고 tools/art/ground.js에 지면 색을 정하면 된다.
 */
export const ZONES: readonly ZoneDef[] = [
  {
    id: 'forest', name: '작은 동물의 숲', level: [1, 100],
    description: '햇살이 드는 숲과 풀밭. 토끼와 닭, 염소 같은 작은 짐승이 논밭을 망친다.',
    monsters: [
      { type: 'rabbit', weight: 6, depth: [0, 0.45] },
      { type: 'hen', weight: 5, depth: [0, 0.65] },
      { type: 'rat', weight: 5, depth: [0.2, 0.85] },
      { type: 'pig', weight: 5, depth: [0.4, 1] },
      { type: 'goat', weight: 5, depth: [0.55, 1] },
    ],
    spawn: { areas: 30, pack: 4, respawnSec: 11, near: 12 },
    midBoss: { type: 'fightingCock', chance: 0.05, minKills: 20, cooldownSec: 120, omen: '숲 속에서 날카로운 홰치는 소리가 들립니다.' },
    lord: { type: 'blackGoat', midBossKills: 3, omen: '검은 뿔이 나무를 부러뜨리며 다가옵니다.' },
    terrain: {
      // 개울, 다리, 정자, 폐가는 0.4까지의 44칸 숲을 그대로 가운데에 두고 바깥으로 넓혔다.
      seed: 1920, entrance: { x: 40.5, y: 75.5 }, exit: { x: 40.5, y: 4.5 },
      lanes: [{ axis: 'y', at: 40, amp: 2, period: 7, phase: -18, half: 1.3, from: 3, to: 77 }, { axis: 'x', at: 24, amp: 3, period: 8, half: 1, from: 8, to: 72 }],
      streams: [{ at: 47, amp: 3, period: 6, phase: -18, half: 1.4, from: 0, to: 80, crossings: [{ from: 37, to: 39, kind: 'bridge' }, { from: 27, to: 28, kind: 'ford' }, { from: 58, to: 59, kind: 'ford' }] }],
      yards: [], ridges: [{ axis: 'x', at: 34, from: 6, to: 20 }],
      buildings: [{ type: 'pavilion', tx: 33, ty: 41 }, { type: 'hut', tx: 48, ty: 31 }, { type: 'pavilion', tx: 60, ty: 63 }],
      landmarks: [['jangseung', 38, 35], ['jangseung', 43, 35], ['cairn', 44, 41], ['lantern', 36, 42], ['jangseung', 38, 71], ['jangseung', 43, 71], ['cairn', 18, 22], ['cairn', 62, 24]],
      props: { oak: 40, maple: 14, pine: 20, rock: 12, stump: 10 }, density: [0.045, 0.06],
      edge: { oak: 50, pine: 38, maple: 12 }, decor: FLOWERS, decorRate: 0.5,
    },    look: { tint: 0xffffff, ambient: 'leaves', sound: 'birds', map: ['#8fb35c', '#dcc08a', '#4fb0d4', '#567a3c'] },
  },
  {
    id: 'field', name: '산짐승의 들판', level: [101, 200],
    description: '산자락까지 트인 넓은 초원. 멧돼지와 황소가 땅을 울리며 돌진한다.',
    monsters: [
      { type: 'dhole', weight: 6, depth: [0, 0.45] },
      { type: 'boar', weight: 6, depth: [0, 0.65] },
      { type: 'ram', weight: 5, depth: [0.2, 0.85] },
      { type: 'horse', weight: 5, depth: [0.4, 1] },
      { type: 'bull', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 27, pack: 4, respawnSec: 11, near: 12 },
    midBoss: { type: 'madBeast', chance: 0.045, minKills: 25, cooldownSec: 150, omen: '들판의 짐승들이 한쪽으로 달아납니다.' },
    lord: { type: 'bullKing', midBossKills: 3, omen: '땅이 울리고 흙먼지가 하늘을 가립니다.' },
    terrain: {
      seed: 2711, entrance: { x: 40.5, y: 75.5 }, exit: { x: 52.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 42, amp: 6, period: 13, half: 1.5, from: 36, to: 77 }, { axis: 'y', at: 50, amp: 4, period: 11, half: 1.5, from: 3, to: 42 },
        { axis: 'x', at: 40, amp: 4, period: 12, half: 1.2, from: 8, to: 72 }, { axis: 'x', at: 17, amp: 3, period: 11, half: 1.1, from: 10, to: 70 },
      ],
      streams: [{ at: 58, amp: 3, period: 10, half: 1.2, from: 0, to: 34, crossings: [{ from: 10, to: 11, kind: 'ford' }, { from: 26, to: 27, kind: 'ford' }] }],
      yards: [[60, 46, 66, 52]], ridges: [{ axis: 'x', at: 28, from: 8, to: 24 }, { axis: 'x', at: 66, from: 54, to: 70 }, { axis: 'y', at: 66, from: 22, to: 34 }],
      buildings: [{ type: 'hut', tx: 63, ty: 49 }, { type: 'pavilion', tx: 18, ty: 47 }],
      landmarks: [['jangseung', 37, 70], ['jangseung', 46, 70], ['cairn', 22, 14], ['cairn', 58, 14], ['cairn', 30, 44], ['well', 59, 45]],
      props: { rock: 34, oak: 22, stump: 12, maple: 10, pine: 14 }, density: [0.014, 0.035],
      edge: { oak: 60, pine: 40 }, decor: { tuft: 66, flower: 18, reed: 10, bush: 6 }, decorRate: 0.72,
    },
    look: { tint: 0xfff4dc, ambient: 'leaves', sound: 'plain', map: ['#a8ad5c', '#d8bd86', '#5fb0c4', '#6b7a3c'] },
  },
  {
    id: 'valley', name: '중소형 맹수의 계곡', level: [201, 300],
    description: '바위산 사이로 안개가 고인 계곡. 날랜 맹수가 바위 뒤에 숨어 기습한다.',
    monsters: [
      { type: 'fox', weight: 6, depth: [0, 0.45] },
      { type: 'wildcat', weight: 5, depth: [0, 0.65] },
      { type: 'lynx', weight: 5, depth: [0.2, 0.85] },
      { type: 'leopard', weight: 5, depth: [0.4, 1] },
      { type: 'eagle', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 26, pack: 4, respawnSec: 12, near: 11 },
    midBoss: { type: 'eagleKing', chance: 0.045, minKills: 25, cooldownSec: 150, omen: '절벽 위에서 거대한 그림자가 내려옵니다.' },
    lord: { type: 'leopardLord', midBossKills: 3, omen: '안개 속에서 두 눈이 번뜩입니다.' },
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
    },    look: { tint: 0xc4dcd8, ambient: 'mist', sound: 'gorge', map: ['#6f9a80', '#b9b48c', '#4a9db4', '#3f6652'], veil: { color: 0xbfd8d8, alpha: 0.07 } },
  },
  {
    id: 'blackwood', name: '대형 맹수의 검은 숲', level: [301, 400],
    description: '한낮에도 빛이 들지 않는 험한 산. 포효 소리에 발이 굳는다.',
    monsters: [
      { type: 'wolf', weight: 6, depth: [0, 0.45] },
      { type: 'panther', weight: 5, depth: [0, 0.65] },
      { type: 'bear', weight: 4, depth: [0.2, 0.85] },
      { type: 'tigerling', weight: 5, depth: [0.4, 1] },
      { type: 'whiteTiger', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 26, pack: 4, respawnSec: 12, near: 11 },
    midBoss: { type: 'alphaWolf', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '늑대 떼의 울음이 사방에서 겹쳐 들립니다.' },
    lord: { type: 'sangun', midBossKills: 3, omen: '검은 숲 깊은 곳에서 산군이 몸을 일으킵니다.' },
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
    },    look: { tint: 0x8d93b4, ambient: 'fireflies', sound: 'night', map: ['#4a5a4c', '#8d7f66', '#3d6a7c', '#2c3a30'] },
  },
  {
    id: 'stronghold', name: '산적과 도적의 산채', level: [401, 500],
    description: '목책과 감시탑을 두른 산속 소굴. 칼과 화살이 함께 날아든다.',
    monsters: [
      { type: 'bandit', weight: 6, depth: [0, 0.6] },
      { type: 'thief', weight: 5, depth: [0, 0.8] },
      { type: 'banditArcher', weight: 4, depth: [0.15, 1] },
      { type: 'thiefAssassin', weight: 4, depth: [0.4, 1] },
      { type: 'campGuard', weight: 4, depth: [0.5, 1] },
    ],
    spawn: { areas: 27, pack: 4, respawnSec: 12, near: 11 },
    midBoss: { type: 'banditChief', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '산채의 북이 울리고 두목이 칼을 빼 듭니다.' },
    lord: { type: 'banditKing', midBossKills: 3, omen: '목책 너머에서 총두령의 호령이 터집니다.' },
    terrain: {
      seed: 5003, entrance: { x: 40.5, y: 75.5 }, exit: { x: 40.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 40, amp: 2, period: 11, half: 1.7, from: 3, to: 77 }, { axis: 'x', at: 40, amp: 1.5, period: 10, half: 1.5, from: 8, to: 72 }, { axis: 'x', at: 60, amp: 2, period: 9, half: 1.1, from: 12, to: 68 },
        { axis: 'x', at: 19, amp: 1.5, period: 9, half: 1.2, from: 12, to: 68 }, { axis: 'y', at: 18, amp: 1.5, period: 9, half: 1.1, from: 18, to: 62 }, { axis: 'y', at: 62, amp: 1.5, period: 9, half: 1.1, from: 18, to: 62 },
      ],
      streams: [],
      ridges: [
        { axis: 'x', at: 52, from: 20, to: 58, kind: 'palisade' }, { axis: 'x', at: 28, from: 24, to: 56, kind: 'palisade' }, { axis: 'y', at: 26, from: 30, to: 50, kind: 'palisade' }, { axis: 'y', at: 54, from: 30, to: 50, kind: 'palisade' },
        { axis: 'x', at: 11, from: 14, to: 34, kind: 'palisade' }, { axis: 'x', at: 11, from: 46, to: 66, kind: 'palisade' }, { axis: 'y', at: 9, from: 24, to: 38 }, { axis: 'y', at: 71, from: 44, to: 58 },
      ],
      yards: [[30, 32, 50, 48], [14, 14, 24, 23], [56, 14, 66, 23], [13, 55, 23, 64], [57, 55, 67, 64]],
      buildings: [
        { type: 'watchtower', tx: 29, ty: 49 }, { type: 'watchtower', tx: 51, ty: 49 }, { type: 'watchtower', tx: 29, ty: 31 }, { type: 'watchtower', tx: 51, ty: 31 }, { type: 'hut', tx: 34, ty: 35 }, { type: 'hut', tx: 46, ty: 35 },
        { type: 'tent', tx: 34, ty: 45 }, { type: 'tent', tx: 47, ty: 45 }, { type: 'tent', tx: 16, ty: 16 }, { type: 'hut', tx: 60, ty: 16 }, { type: 'ruin', tx: 16, ty: 57 }, { type: 'tent', tx: 64, ty: 57 }, { type: 'watchtower', tx: 35, ty: 66 }, { type: 'watchtower', tx: 46, ty: 14 },
      ],
      landmarks: [
        ['brazier', 37, 50], ['brazier', 44, 50], ['brazier', 37, 31], ['brazier', 44, 31], ['brazier', 21, 20], ['brazier', 59, 21], ['brazier', 20, 60], ['brazier', 60, 61],
        ['crate', 37, 37], ['crate', 43, 44], ['crate', 31, 40], ['crate', 22, 17], ['crate', 64, 20], ['crate', 58, 57], ['crate', 21, 62], ['well', 49, 40],
      ],
      props: { pine: 34, rock: 24, stump: 20, deadtree: 12, crate: 4 }, density: [0.05, 0.05],
      edge: { pine: 82, deadtree: 18 }, decor: { tuft: 64, bush: 28, flower: 8 }, decorRate: 0.42,
    },
    look: { tint: 0xe8d2b8, ambient: 'ash', sound: 'camp', map: ['#857a52', '#c9a878', '#5c8f9c', '#4f5a36'] },
  },
  {
    id: 'coast', name: '왜구와 해안의 침략자', level: [501, 600],
    description: '불탄 어촌과 폐항구. 바다를 건너온 왜구가 마을을 짓밟고 침략 거점을 세웠다.',
    monsters: [
      { type: 'wakoSoldier', weight: 6, depth: [0, 0.7] },
      { type: 'wakoArcher', weight: 5, depth: [0, 0.85] },
      { type: 'ninja', weight: 4, depth: [0.2, 1] },
      { type: 'armedAssassin', weight: 4, depth: [0.35, 1] },
      { type: 'wakoMonk', weight: 3, depth: [0.45, 1] },
      { type: 'samurai', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 26, pack: 4, respawnSec: 12, near: 11 },
    midBoss: { type: 'wakoCaptain', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '왜선에서 내린 대장이 마을로 다가옵니다.' },
    lord: { type: 'wakoWarlord', midBossKills: 3, omen: '침략군의 적장이 직접 칼을 들었습니다. 물리치십시오.' },
    terrain: {
      seed: 6121, entrance: { x: 30.5, y: 75.5 }, exit: { x: 34.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 32, amp: 4, period: 11, half: 1.4, from: 3, to: 77 }, { axis: 'x', at: 60, amp: 2, period: 9, half: 1.2, from: 8, to: 60 }, { axis: 'x', at: 40, amp: 2, period: 9, half: 1.3, from: 8, to: 61 },
        { axis: 'x', at: 20, amp: 2, period: 9, half: 1.2, from: 8, to: 58 }, { axis: 'y', at: 54, amp: 2, period: 8, half: 1.8, from: 10, to: 70 },
      ],
      // 오른쪽은 바다다. 부두 세 곳이 물 위로 뻗어 있다.
      streams: [{ axis: 'y', at: 76, amp: 3, period: 9, half: 14, from: 0, to: 80, crossings: [] }],
      ridges: [{ axis: 'x', at: 30, from: 40, to: 52, kind: 'palisade' }, { axis: 'x', at: 50, from: 40, to: 52, kind: 'palisade' }, { axis: 'y', at: 12, from: 28, to: 36 }, { axis: 'x', at: 68, from: 8, to: 22 }],
      yards: [[40, 33, 50, 47], [14, 44, 26, 54], [14, 10, 26, 18], [40, 62, 50, 69]],
      buildings: [
        { type: 'hut', tx: 17, ty: 47 }, { type: 'hut', tx: 23, ty: 52 }, { type: 'ruin', tx: 17, ty: 13 }, { type: 'hut', tx: 24, ty: 15 }, { type: 'tent', tx: 43, ty: 35 }, { type: 'tent', tx: 48, ty: 45 }, { type: 'watchtower', tx: 41, ty: 45 },
        { type: 'watchtower', tx: 49, ty: 34 }, { type: 'hut', tx: 43, ty: 65 }, { type: 'ruin', tx: 48, ty: 15 }, { type: 'ruin', tx: 16, ty: 28 }, { type: 'tent', tx: 20, ty: 63 },
      ],
      landmarks: [
        ['invaderFlag', 46, 32], ['invaderFlag', 46, 48], ['invaderFlag', 51, 41], ['invaderFlag', 28, 66], ['invaderFlag', 38, 12], ['invaderFlag', 56, 24], ['boat', 67, 20], ['boat', 68, 38], ['boat', 66, 56], ['boat', 70, 66], ['boat', 58, 62], ['boat', 59, 30],
        ['brazier', 45, 38], ['brazier', 42, 41], ['brazier', 57, 40], ['crate', 47, 38], ['crate', 44, 47], ['crate', 57, 47], ['crate', 56, 17], ['crate', 20, 50], ['well', 20, 45], ['jangseung', 27, 70],
      ],
      props: { pine: 40, rock: 34, stump: 10, crate: 6, deadtree: 12 }, density: [0.035, 0.045],
      edge: { pine: 100 }, decor: { tuft: 52, reed: 34, bush: 14 }, decorRate: 0.4,
    },
    look: { tint: 0xe4e6ea, ambient: 'ash', sound: 'sea', map: ['#b0a678', '#dcc79a', '#3f87ac', '#55704a'] },
  },
  {
    id: 'graves', name: '원혼의 묘역', level: [601, 700],
    description: '돌보는 이 없는 무덤이 끝없이 이어진 묘역. 이름 잃은 원혼이 밤마다 운다.',
    monsters: [
      { type: 'wraith', weight: 6, depth: [0, 0.45] },
      { type: 'eggGhost', weight: 5, depth: [0, 0.65] },
      { type: 'maidenGhost', weight: 5, depth: [0.2, 0.85] },
      { type: 'nightThief', weight: 4, depth: [0.4, 1] },
      { type: 'tombGuard', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 25, pack: 4, respawnSec: 12, near: 10 },
    midBoss: { type: 'wraithElder', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '무덤마다 울음소리가 새어 나옵니다.' },
    lord: { type: 'ruinGuardian', midBossKills: 3, omen: '묘역 전체가 울리며 잠든 수호령이 눈을 뜹니다.' },
    terrain: {
      seed: 7207, entrance: { x: 40.5, y: 75.5 }, exit: { x: 44.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 42, amp: 3, period: 12, half: 1.4, from: 3, to: 77 }, { axis: 'x', at: 58, amp: 3, period: 10, half: 1.1, from: 10, to: 70 }, { axis: 'x', at: 38, amp: 3, period: 10, half: 1.1, from: 10, to: 70 }, { axis: 'x', at: 18, amp: 2, period: 9, half: 1.1, from: 12, to: 68 },
      ],
      streams: [], ridges: [{ axis: 'x', at: 47, from: 10, to: 24 }, { axis: 'x', at: 28, from: 54, to: 70 }],
      yards: [[52, 44, 62, 52], [16, 24, 26, 32]],
      buildings: [{ type: 'pavilion', tx: 57, ty: 46 }, { type: 'ruin', tx: 20, ty: 26 }, { type: 'ruin', tx: 60, ty: 13 }],
      landmarks: [
        ...([[14, 64], [18, 64], [22, 64], [14, 68], [18, 68], [22, 68], [56, 62], [60, 62], [64, 62], [56, 66], [60, 66], [64, 66], [54, 34], [58, 34], [62, 34], [14, 42], [18, 42], [22, 42], [26, 10], [30, 10], [26, 14], [30, 14], [14, 12], [18, 12], [66, 20], [66, 24]] as const).map(([x, y]): [SmallProp, number, number] => ['tomb', x, y]),
        ...([[16, 66], [20, 66], [58, 64], [62, 64], [56, 36], [60, 36], [16, 44], [20, 44], [28, 12], [16, 14]] as const).map(([x, y]): [SmallProp, number, number] => ['stele', x, y]),
        ['lantern', 38, 66], ['lantern', 45, 62], ['lantern', 39, 44], ['lantern', 47, 34], ['lantern', 54, 50], ['lantern', 38, 22], ['lantern', 47, 12], ['jangseung', 37, 71], ['jangseung', 44, 71],
      ],
      props: { deadtree: 34, pine: 14, rock: 16, stump: 12, tomb: 14, stele: 10 }, density: [0.045, 0.045],
      edge: { deadtree: 45, pine: 55 }, decor: { tuft: 70, bush: 16, reed: 14 }, decorRate: 0.46,
    },
    look: { tint: 0xa9adc8, ambient: 'souls', sound: 'grave', map: ['#5f6652', '#9b8f78', '#3d6a7c', '#3d4438'], veil: { color: 0x1c2450, alpha: 0.16 } },
  },
  {
    id: 'wraithvale', name: '망령의 계곡', level: [701, 800],
    description: '독기 서린 물이 흐르는 깊은 골짜기. 범에게 먹힌 창귀와 망령이 길을 잃게 만든다.',
    monsters: [
      { type: 'shade', weight: 6, depth: [0, 0.45] },
      { type: 'centipede', weight: 5, depth: [0, 0.65] },
      { type: 'tigerSlave', weight: 5, depth: [0.2, 0.85] },
      { type: 'mountainGhost', weight: 4, depth: [0.4, 1] },
      { type: 'geuseundae', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 25, pack: 4, respawnSec: 12, near: 10 },
    midBoss: { type: 'miasmaGhost', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '계곡 아래에서 푸른 독기가 피어오릅니다.' },
    lord: { type: 'imugi', midBossKills: 3, omen: '물이 뒤집히며 승천하지 못한 이무기가 솟아오릅니다.' },
    terrain: {
      seed: 8311, entrance: { x: 46.5, y: 75.5 }, exit: { x: 34.5, y: 4.5 },
      lanes: [{ axis: 'y', at: 42, amp: 8, period: 12, phase: 4, half: 1.2, from: 3, to: 77 }, { axis: 'x', at: 40, amp: 2, period: 9, half: 1, from: 12, to: 68 }],
      streams: [
        { at: 58, amp: 4, period: 11, half: 2.6, from: 0, to: 80, crossings: [{ from: 37, to: 39, kind: 'bridge' }, { from: 14, to: 15, kind: 'ford' }, { from: 60, to: 61, kind: 'ford' }] },
        { at: 24, amp: 4, period: 9, phase: 3, half: 2.4, from: 0, to: 80, crossings: [{ from: 43, to: 45, kind: 'bridge' }, { from: 20, to: 21, kind: 'ford' }, { from: 64, to: 65, kind: 'ford' }] },
      ],
      yards: [], ridges: [{ axis: 'y', at: 26, from: 32, to: 48 }, { axis: 'y', at: 58, from: 32, to: 46 }, { axis: 'x', at: 70, from: 10, to: 30 }, { axis: 'x', at: 12, from: 48, to: 68 }, { axis: 'y', at: 14, from: 8, to: 18 }],
      buildings: [{ type: 'ruin', tx: 63, ty: 38 }, { type: 'ruin', tx: 17, ty: 36 }],
      landmarks: [['bones', 36, 46], ['bones', 52, 34], ['bones', 20, 64], ['bones', 64, 50], ['spiritTree', 32, 40], ['spiritTree', 50, 46], ['spiritTree', 60, 68], ['spiritTree', 26, 14], ['stele', 38, 71], ['stele', 40, 9]],
      props: { rock: 36, deadtree: 34, bones: 8, stump: 10, pine: 8, spiritTree: 3 }, density: [0.07, 0.065],
      edge: { deadtree: 60, pine: 40 }, decor: { tuft: 46, reed: 38, bush: 16 }, decorRate: 0.5,
    },
    look: { tint: 0x9cc0ae, ambient: 'mist', sound: 'gorge', map: ['#4c6a56', '#8f9474', '#3f8f6a', '#2f4a3a'], veil: { color: 0x1a4038, alpha: 0.18 } },
  },
  {
    id: 'ghostwood', name: '귀곡의 숲', level: [801, 900],
    description: '붉은 부적이 나부끼는 귀신 숲. 도깨비가 장난을 걸고 구미호가 사람을 홀린다.',
    monsters: [
      { type: 'dokkaebi', weight: 6, depth: [0, 0.45] },
      { type: 'darkling', weight: 5, depth: [0, 0.65] },
      { type: 'gumiho', weight: 5, depth: [0.2, 0.85] },
      { type: 'demon', weight: 5, depth: [0.4, 1] },
      { type: 'dueoksini', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 25, pack: 4, respawnSec: 12, near: 10 },
    midBoss: { type: 'elderFox', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '어디선가 여인의 웃음소리가 들립니다.' },
    lord: { type: 'dokkaebiKing', midBossKills: 3, omen: '도깨비불이 줄지어 늘어서고 대왕이 행차합니다.' },
    terrain: {
      seed: 9413, entrance: { x: 36.5, y: 75.5 }, exit: { x: 48.5, y: 4.5 },
      lanes: [
        { axis: 'y', at: 36, amp: 5, period: 9, half: 1.1, from: 34, to: 77 }, { axis: 'y', at: 46, amp: 5, period: 9, phase: 5, half: 1.1, from: 3, to: 40 }, { axis: 'x', at: 37, amp: 3, period: 8, half: 1.1, from: 10, to: 70 },
        { axis: 'x', at: 57, amp: 4, period: 9, half: 1, from: 12, to: 68 }, { axis: 'x', at: 17, amp: 3, period: 8, half: 1, from: 12, to: 68 },
      ],
      streams: [], ridges: [{ axis: 'y', at: 58, from: 44, to: 54 }, { axis: 'x', at: 26, from: 14, to: 30 }], yards: [[52, 20, 62, 28], [16, 44, 26, 52]],
      buildings: [{ type: 'pavilion', tx: 57, ty: 22 }, { type: 'ruin', tx: 20, ty: 46 }],
      landmarks: [
        ...([[33, 70], [40, 70], [44, 44], [30, 40], [54, 30], [18, 54], [62, 62], [26, 20], [40, 14], [54, 10], [66, 42], [14, 34]] as const).map(([x, y]): [SmallProp, number, number] => ['spiritTree', x, y]),
        ['jangseung', 32, 66], ['jangseung', 39, 66], ['lantern', 52, 26], ['lantern', 62, 26], ['lantern', 24, 50], ['cairn', 48, 36], ['cairn', 34, 52], ['bones', 60, 50], ['bones', 24, 60],
      ],
      props: { deadtree: 30, pine: 34, maple: 14, spiritTree: 7, rock: 8, stump: 7 }, density: [0.105, 0.09],
      edge: { pine: 55, deadtree: 45 }, decor: { tuft: 52, bush: 40, flower: 8 }, decorRate: 0.42,
    },
    look: { tint: 0xb48aa8, ambient: 'souls', sound: 'whisper', map: ['#54465a', '#8f7768', '#3d6a7c', '#3a2c40'], veil: { color: 0x38103c, alpha: 0.18 }, redMoon: true },
  },
  {
    id: 'hellgate', name: '지옥문과 사령의 전당', level: [901, 1000],
    description: '무너진 사찰 너머로 지옥문이 열렸다. 저승의 군세가 붉은 달 아래 모여든다.',
    monsters: [
      { type: 'specter', weight: 6, depth: [0, 0.55] },
      { type: 'fiend', weight: 5, depth: [0, 0.75] },
      { type: 'reaper', weight: 4, depth: [0.2, 1] },
      { type: 'rakshasa', weight: 5, depth: [0.4, 1] },
      { type: 'guardian', weight: 4, depth: [0.55, 1] },
    ],
    spawn: { areas: 25, pack: 4, respawnSec: 12, near: 10 },
    midBoss: { type: 'rakshasaKing', chance: 0.04, minKills: 30, cooldownSec: 180, omen: '무너진 전각에서 붉은 불길이 솟구칩니다.' },
    lord: { type: 'wraithLord', midBossKills: 3, omen: '지옥문이 열리고 모든 원한이 한곳으로 모여듭니다.' },
    terrain: {
      seed: 10007, entrance: { x: 40.5, y: 75.5 }, exit: { x: 40.5, y: 4.5 },
      lanes: [{ axis: 'y', at: 40, amp: 0, period: 1, half: 2.1, from: 3, to: 77 }, { axis: 'x', at: 40, amp: 0, period: 1, half: 1.6, from: 10, to: 70 }],
      streams: [], ridges: [{ axis: 'y', at: 8, from: 20, to: 34 }, { axis: 'y', at: 71, from: 46, to: 58 }],
      yards: [[30, 50, 50, 62], [28, 28, 52, 46], [28, 9, 52, 21], [12, 34, 24, 48], [56, 34, 68, 48], [14, 12, 24, 22], [56, 14, 66, 24], [14, 56, 24, 66], [56, 56, 66, 66]],
      buildings: [
        { type: 'pavilion', tx: 32, ty: 31 }, { type: 'pavilion', tx: 48, ty: 31 }, { type: 'ruin', tx: 15, ty: 41 }, { type: 'ruin', tx: 65, ty: 41 }, { type: 'hellGate', tx: 33, ty: 13 }, { type: 'hellGate', tx: 47, ty: 13 },
        { type: 'ruin', tx: 19, ty: 17 }, { type: 'pavilion', tx: 61, ty: 19 }, { type: 'ruin', tx: 19, ty: 61 }, { type: 'ruin', tx: 61, ty: 61 },
      ],
      landmarks: [
        ['pagoda', 34, 40], ['pagoda', 46, 40], ['pagoda', 35, 56], ['pagoda', 45, 56], ['pagoda', 21, 45], ['pagoda', 59, 45],
        ...([[36, 66], [44, 66], [36, 60], [44, 60], [36, 48], [44, 48], [36, 24], [44, 24], [30, 44], [50, 44], [37, 10], [43, 10]] as const).map(([x, y]): [SmallProp, number, number] => ['brazier', x, y]),
        ...([[31, 51], [49, 51], [31, 61], [49, 61], [29, 36], [51, 36], [29, 20], [51, 20], [13, 47], [67, 35], [57, 47], [23, 35], [15, 21], [65, 57], [23, 57], [57, 23]] as const).map(([x, y]): [SmallProp, number, number] => ['pillar', x, y]),
        ['bones', 33, 53], ['bones', 47, 58], ['bones', 31, 38], ['bones', 49, 42], ['bones', 20, 38], ['bones', 57, 60],
      ],
      props: { deadtree: 30, rock: 26, pillar: 16, bones: 12, stump: 8, stele: 8 }, density: [0.05, 0.05],
      edge: { deadtree: 75, pine: 25 }, decor: { tuft: 78, bush: 22 }, decorRate: 0.26,
    },
    look: { tint: 0xd8948a, ambient: 'embers', sound: 'hell', map: ['#5c4040', '#a08478', '#7a2a20', '#3f2828'], veil: { color: 0x4a0c10, alpha: 0.2 }, redMoon: true },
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

/** 추천 레벨의 끝보다 이만큼 높으면(사냥터 하나를 통째로 건너뛰었으면) 그 사냥터는 너무 쉬운 곳으로 친다 */
export const TOO_EASY_GAP = 100;
/** 너무 쉬운 사냥터에서 받는 경험치의 비율 */
export const EASY_EXP = 0.5;
export const tooEasy = (zone: ZoneDef, level: number): boolean => levelGap(zone, level) >= TOO_EASY_GAP;
/**
 * 그 사냥터의 몬스터에게서 받는 경험치의 비율. 몬스터와의 레벨 차이로 줄어드는 비율(levelFactor)과 겹쳐 곱하지 않고 더 적은 쪽을 쓴다.
 * 레벨이 모자란 사냥터에서는 줄지 않는다.
 */
export const expShare = (zone: ZoneDef | null, level: number, type: MonsterType): number => Math.min(levelFactor(level, MONSTERS[type].level).exp, zone && tooEasy(zone, level) ? EASY_EXP : 1);
/** 한 마리의 경험치. 이벤트 배율을 곱하기 전이며, 혼자 하는 게임과 서버가 모두 이것을 쓴다 */
export const huntExp = (zone: ZoneDef | null, level: number, type: MonsterType): number => Math.max(1, Math.round(MONSTERS[type].exp * expShare(zone, level, type)));

/** 추천 레벨에 이른 사냥터 */
export const openZones = (level: number): ZoneDef[] => ZONES.filter((z) => level >= z.level[0]);

/** 이보다 많이 모자라면 한 번 더 강하게 알린다 */
const FAR_BELOW = 150;
/** 추천 레벨을 벗어난 사냥터에 대한 안내. 알맞으면 null. 안내만 할 뿐 입장은 막지 않는다 */
export function zoneAdvice(zone: ZoneDef, level: number): { text: string; danger: boolean } | null {
  const gap = levelGap(zone, level);
  if (gap === 0) return null;
  if (tooEasy(zone, level)) return { text: `캐릭터 레벨이 권장 레벨보다 크게 높은 사냥터입니다. 얻는 경험치가 ${EASY_EXP * 100}% 이하로 줄어듭니다.`, danger: false };
  if (gap > 0) return { text: '캐릭터 레벨이 권장 레벨보다 높은 사냥터입니다. 전투는 쉽지만 얻는 경험치가 줄어들 수 있습니다.', danger: false };
  if (gap <= -FAR_BELOW) return { text: '캐릭터 레벨이 권장 레벨보다 크게 낮은 사냥터입니다. 몇 번만 맞아도 쓰러질 수 있으니 각별히 주의하세요.', danger: true };
  return { text: '캐릭터 레벨이 권장 레벨보다 낮은 사냥터입니다. 높은 전투 난이도에 주의하세요.', danger: true };
}
