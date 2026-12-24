import { CollisionMap } from '../systems/CollisionMap';
import { FlowField } from '../systems/FlowField';
import { dist, seededRandom, type Vec2 } from '../systems/math';
import type { MonsterType } from './monsters';

export type GroundType = 'grass0' | 'grass1' | 'grass2' | 'path' | 'water' | 'bridge';
export type PropType = 'pine' | 'maple' | 'rock' | 'jangseung';

export interface PropPlacement {
  type: PropType;
  tx: number;
  ty: number;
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
  spawns: SpawnPlacement[];
  playerStart: Vec2;
  collision: CollisionMap;
}

const SIZE = 44;
const SEED = 1920;
const START: Vec2 = { x: 22.5, y: 20.5 };

const PROP_RADIUS: Record<PropType, number> = { pine: 0.3, maple: 0.3, rock: 0.42, jangseung: 0.25 };

/** 시작 지점에서의 거리대별로 몬스터를 배치한다(가까울수록 쉬움). */
const SPAWN_BANDS: { type: MonsterType; count: number; min: number; max: number }[] = [
  { type: 'dhole', count: 11, min: 7, max: 15 },
  { type: 'wraith', count: 7, min: 10, max: 19 },
  { type: 'dokkaebi', count: 5, min: 13, max: 24 },
];

/** 숲 사냥터: 남북으로 난 오솔길, 동서로 흐르는 개울, 다리 하나와 얕은 여울 하나. */
export function createForestMap(): GameMap {
  const rand = seededRandom(SEED);
  const collision = new CollisionMap(SIZE, SIZE);
  const ground: GroundType[] = [];
  const props: PropPlacement[] = [];

  const onPath = (x: number, y: number) => Math.abs(x - (22 + 2 * Math.sin(y / 7))) < 1.3 && y > 3 && y < 41;
  const inStream = (x: number, y: number) => Math.abs(y - (29 + 3 * Math.sin(x / 6))) < 1.4;
  const isFord = (x: number) => x === 9 || x === 10;

  const addProp = (type: PropType, tx: number, ty: number) => {
    props.push({ type, tx, ty });
    collision.set(tx, ty, { shape: 'circle', r: PROP_RADIUS[type], blocksShots: true });
  };

  for (let ty = 0; ty < SIZE; ty++) {
    for (let tx = 0; tx < SIZE; tx++) {
      const path = onPath(tx, ty);
      const stream = inStream(tx, ty);
      const crossing = path || isFord(tx);
      const grass = (['grass0', 'grass0', 'grass1', 'grass2'] as const)[Math.floor(rand() * 4)];
      ground.push(stream ? (crossing ? 'bridge' : 'water') : path ? 'path' : grass);

      const edge = Math.min(tx, ty, SIZE - 1 - tx, SIZE - 1 - ty);
      const roll = rand();
      const pick = rand();
      if (edge < 2) {
        // 맵 가장자리는 빈틈없는 숲 벽으로 막는다.
        addProp(pick < 0.8 ? 'pine' : 'maple', tx, ty);
        collision.set(tx, ty, { shape: 'box', r: 0.5, blocksShots: true });
      } else if (stream && !crossing) {
        collision.set(tx, ty, { shape: 'box', r: 0.5, blocksShots: false });
      } else if (!stream && !path && !isFord(tx) && dist({ x: tx + 0.5, y: ty + 0.5 }, START) > 4.5) {
        const density = 0.075 + 0.07 * Math.max(0, Math.sin(tx * 0.45) * Math.cos(ty * 0.4));
        if (roll < density) addProp(pick < 0.55 ? 'pine' : pick < 0.8 ? 'maple' : 'rock', tx, ty);
      }
    }
  }

  // 마을 어귀를 지키는 장승 한 쌍
  addProp('jangseung', 20, 17);
  addProp('jangseung', 25, 17);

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

  return { size: SIZE, ground, props, spawns, playerStart: { ...START }, collision };
}
