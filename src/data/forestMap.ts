import { CollisionMap } from '../systems/CollisionMap';
import { FlowField } from '../systems/FlowField';
import { dist, seededRandom, type Vec2 } from '../systems/math';
import type { MonsterType } from './monsters';

export type GroundType = 'grass0' | 'grass1' | 'grass2' | 'path' | 'water' | 'bridge';
export type PropType =
  | 'pine' | 'maple' | 'oak' | 'deadtree' | 'rock' | 'stump' | 'cairn' | 'lantern' | 'jangseung'
  | 'cliff' | 'pavilion' | 'ruin' | 'rail';
export type DecorType = 'tuft' | 'flower' | 'reed' | 'bush';

export interface PropPlacement {
  type: PropType;
  /** 놓인 타일. 여러 칸을 차지하는 건물은 가운데 타일 */
  tx: number;
  ty: number;
  /** 난간처럼 타일 가장자리에 놓이는 물체의 타일 중심 기준 x 이동량 */
  offsetX?: number;
}

/** 충돌이 없는 장식. 지면 좌표에 놓인다 */
export interface DecorPlacement {
  type: DecorType;
  pos: Vec2;
}

export interface SpawnPlacement {
  type: MonsterType;
  pos: Vec2;
}

export interface GameMap {
  size: number;
  /** [ty * size + tx] */
  ground: GroundType[];
  props: PropPlacement[];
  decor: DecorPlacement[];
  spawns: SpawnPlacement[];
  playerStart: Vec2;
  collision: CollisionMap;
}

const SIZE = 44;
const SEED = 1920;
export const START: Vec2 = { x: 22.5, y: 20.5 };

/** 한 타일을 차지하는 물체의 충돌 반지름 */
const PROP_RADIUS = {
  pine: 0.3, maple: 0.3, oak: 0.32, deadtree: 0.26, rock: 0.42, stump: 0.34, cairn: 0.32, lantern: 0.28, jangseung: 0.25,
};
type SmallProp = keyof typeof PROP_RADIUS;

/** 3x3 타일을 통째로 막는 건물 */
const BUILDINGS: { type: 'pavilion' | 'ruin'; tx: number; ty: number }[] = [
  { type: 'pavilion', tx: 15, ty: 23 },
  { type: 'ruin', tx: 30, ty: 13 },
];
/** 나무다리가 놓이는 열 */
const BRIDGE = { from: 19, to: 21 };

/** 시작 지점에서의 거리대별로 몬스터를 배치한다(가까울수록 쉬움). */
const SPAWN_BANDS: { type: MonsterType; count: number; min: number; max: number }[] = [
  { type: 'dhole', count: 11, min: 7, max: 15 },
  { type: 'wraith', count: 7, min: 10, max: 19 },
  { type: 'dokkaebi', count: 5, min: 13, max: 24 },
];

function pickProp(roll: number): SmallProp {
  if (roll < 0.4) return 'pine';
  if (roll < 0.56) return 'maple';
  if (roll < 0.7) return 'oak';
  if (roll < 0.76) return 'deadtree';
  return roll < 0.94 ? 'rock' : 'stump';
}

/** 숲 사냥터: 절벽 아래 남북으로 난 오솔길, 동서로 흐르는 개울, 나무다리와 징검다리, 정자와 폐가. */
export function createForestMap(): GameMap {
  const rand = seededRandom(SEED);
  const collision = new CollisionMap(SIZE, SIZE);
  const ground: GroundType[] = [];
  const props: PropPlacement[] = [];
  const decor: DecorPlacement[] = [];
  // 장식용 난수는 따로 두어 장식을 바꿔도 지형 배치가 달라지지 않게 한다.
  const decorRand = seededRandom(SEED + 7);

  const onPath = (x: number, y: number) => Math.abs(x - (22 + 2 * Math.sin(y / 7))) < 1.3 && y > 3 && y < 41;
  const inStream = (x: number, y: number) => Math.abs(y - (29 + 3 * Math.sin(x / 6))) < 1.4;
  const isFord = (x: number) => x === 9 || x === 10;

  const onBridge = (x: number) => x >= BRIDGE.from && x <= BRIDGE.to;
  const nearBuilding = (x: number, y: number, r: number) =>
    BUILDINGS.some((b) => Math.abs(x - b.tx) <= r && Math.abs(y - b.ty) <= r);

  const addProp = (type: SmallProp, tx: number, ty: number) => {
    props.push({ type, tx, ty });
    collision.set(tx, ty, { shape: 'circle', r: PROP_RADIUS[type], blocksShots: true });
  };

  for (let ty = 0; ty < SIZE; ty++) {
    for (let tx = 0; tx < SIZE; tx++) {
      const path = onPath(tx, ty);
      const stream = inStream(tx, ty);
      const crossing = onBridge(tx) || isFord(tx);
      const grass = (['grass0', 'grass0', 'grass1', 'grass2'] as const)[Math.floor(rand() * 4)];
      ground.push(stream ? (crossing ? 'bridge' : 'water') : path ? 'path' : grass);

      const edge = Math.min(tx, ty, SIZE - 1 - tx, SIZE - 1 - ty);
      const roll = rand();
      const pick = rand();
      if (edge < 2) {
        // 맵 가장자리는 빈틈없는 숲 벽으로 막는다.
        // 화면 위쪽 두 면은 절벽, 아래쪽 두 면은 나무다.
        const back = Math.min(tx, ty) < 2;
        if (!back) props.push({ type: pick < 0.7 ? 'pine' : pick < 0.88 ? 'oak' : 'maple', tx, ty });
        else if ((ty === 1 && tx >= 1 && tx % 2 === 1) || (tx === 1 && ty > 1 && ty % 2 === 1)) props.push({ type: 'cliff', tx, ty });
        collision.set(tx, ty, { shape: 'box', r: 0.5, blocksShots: true });
      } else if (stream && !crossing) {
        collision.set(tx, ty, { shape: 'box', r: 0.5, blocksShots: false });
      } else if (!stream && !path && !isFord(tx) && dist({ x: tx + 0.5, y: ty + 0.5 }, START) > 4.5) {
        const density = 0.075 + 0.07 * Math.max(0, Math.sin(tx * 0.45) * Math.cos(ty * 0.4));
        if (roll < density && !nearBuilding(tx, ty, 2)) addProp(pickProp(pick), tx, ty);
      }

      // 풀, 꽃, 갈대, 덤불
      if (edge < 1 || stream || path || nearBuilding(tx, ty, 1)) continue;
      const bank = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inStream(tx + dx, ty + dy));
      const amount = bank ? 2 : decorRand() < 0.5 ? 1 : 0;
      for (let i = 0; i < amount; i++) {
        const d = decorRand();
        const type = bank && d < 0.6 ? 'reed' : d < 0.55 ? 'tuft' : d < 0.86 ? 'flower' : 'bush';
        decor.push({ type, pos: { x: tx + 0.15 + decorRand() * 0.7, y: ty + 0.15 + decorRand() * 0.7 } });
      }
    }
  }

  // 마을 어귀를 지키는 장승 한 쌍
  addProp('jangseung', 20, 17);
  addProp('jangseung', 25, 17);
  addProp('cairn', 26, 23);
  addProp('lantern', 18, 24);

  for (const b of BUILDINGS) {
    props.push({ ...b });
    for (let y = b.ty - 1; y <= b.ty + 1; y++) {
      for (let x = b.tx - 1; x <= b.tx + 1; x++) collision.set(x, y, { shape: 'box', r: 0.5, blocksShots: true });
    }
  }

  // 물과 맞닿은 다리 가장자리에 난간을 세운다(충돌은 물이 맡는다).
  const groundAt = (x: number, y: number) => ground[y * SIZE + x];
  for (let ty = 0; ty < SIZE; ty++) {
    for (const [tx, side] of [[BRIDGE.from, -1], [BRIDGE.to, 1]]) {
      if (groundAt(tx, ty) === 'bridge' && groundAt(tx + side, ty) === 'water') props.push({ type: 'rail', tx, ty, offsetX: side * 0.5 });
    }
  }

  // 시작 지점에서 실제로 걸어갈 수 있는 타일에만 몬스터를 놓는다.
  const reach = new FlowField(collision);
  reach.update(START);
  const spawns: SpawnPlacement[] = [];
  for (const band of SPAWN_BANDS) {
    let placed = 0;
    for (let tries = 0; placed < band.count && tries < 3000; tries++) {
      const tx = 2 + Math.floor(rand() * (SIZE - 4));
      const ty = 2 + Math.floor(rand() * (SIZE - 4));
      const pos = { x: tx + 0.5, y: ty + 0.5 };
      const d = dist(pos, START);
      if (d < band.min || d > band.max || reach.distanceAt(tx, ty) === Infinity) continue;
      if (spawns.some((s) => dist(s.pos, pos) < 2.2)) continue;
      spawns.push({ type: band.type, pos });
      placed++;
    }
  }

  return { size: SIZE, ground, props, decor, spawns, playerStart: { ...START }, collision };
}
