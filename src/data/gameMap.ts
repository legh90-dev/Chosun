import { CollisionMap } from '../systems/CollisionMap';
import { FlowField } from '../systems/FlowField';
import { dist, pickWeighted, seededRandom, type Vec2 } from '../systems/math';
import type { MonsterType } from './monsters';
import { TOWN_OPEN } from './features';
import { TOWN_ID, isTown, townDef, type Place, type PlaceId, type TownDef, type TownId } from './town';
import { MAP_SIZE, ZONES, neighborZone, zoneDef, type BuildingType, type Lane, type Terrain, type ZoneDef, type ZoneId } from './zones';

export type GroundType = 'grass0' | 'grass1' | 'grass2' | 'path' | 'water' | 'bridge' | 'ford';
export type PropType = SmallProp | BuildingType | 'cliff' | 'rail';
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

/** 몬스터 무리가 머무는 곳. 다시 나타날 때마다 자리와 종류를 새로 고른다 */
export interface SpawnArea {
  center: Vec2;
  spots: Vec2[];
  pool: { type: MonsterType; weight: number }[];
}
export interface SpawnPlacement {
  type: MonsterType;
  pos: Vec2;
  /** 없으면 늘 같은 자리에 같은 몬스터가 나온다 */
  area?: SpawnArea;
}

/** 이웃 사냥터나 마을로 넘어가는 자리 */
export interface Portal {
  pos: Vec2;
  to: PlaceId;
}

export interface GameMap {
  /** 이 맵의 사냥터. 마을이면 떠나온 사냥터이며, 저장과 서버의 기록은 언제나 이것을 따른다 */
  zone?: ZoneDef;
  /** 마을이면 있다. 몬스터가 없고 싸울 수 없다 */
  town?: TownDef;
  size: number;
  /** [ty * size + tx] */
  ground: GroundType[];
  props: PropPlacement[];
  decor: DecorPlacement[];
  spawns: SpawnPlacement[];
  portals?: Portal[];
  /** 입구 쪽 시작 지점 */
  playerStart: Vec2;
  /** 출구에서 들어올 때 서는 자리 */
  exitStart?: Vec2;
  collision: CollisionMap;
}

/** 한 타일을 차지하는 물체의 충돌 반지름 */
const PROP_RADIUS = {
  pine: 0.3, maple: 0.3, oak: 0.32, deadtree: 0.26, rock: 0.42, stump: 0.34, cairn: 0.32, lantern: 0.28, jangseung: 0.25,
  well: 0.45, tomb: 0.45, pillar: 0.3, pagoda: 0.46,
  palisade: 0.5, brazier: 0.3, crate: 0.42, invaderFlag: 0.18, boat: 0.48, stele: 0.32, bones: 0.3, spiritTree: 0.34,
  board: 0.5, lamp: 0.2, jars: 0.45, hay: 0.46, cart: 0.5, rack: 0.4, cherry: 0.3,
  matGreens: 0.45, matFish: 0.45, matPots: 0.45, sacks: 0.45,
  lotus: 0.4, horse: 0.45, gwanyeok: 0.45, heosu: 0.3, mokin: 0.3, gungi: 0.2,
};
export type SmallProp = keyof typeof PROP_RADIUS;

/** 입구, 출구와 무리 사이에 비워 두는 거리 */
const SAFE_DISTANCE = 8;
const AREA_RADIUS = 4.2;
/** 무리가 20개일 때 무리 중심 사이의 최소 거리. 무리가 많을수록 좁아지고, 자리가 모자라면 조금씩 줄인다 */
/** 입구 가까이에 두는 무리의 수와 거리(칸) */
const GATE_AREAS = 3;
const GATE_REACH = 17;
const AREA_SPACING = 11;
const BUILDINGS: ReadonlySet<PropType> = new Set(['pavilion', 'ruin', 'hut', 'tent', 'watchtower', 'hellGate', 'dojang', 'smithy', 'store', 'warehouse', 'inn', 'station', 'stall', 'thatch',
  'bellTower', 'giwa', 'choga', 'booth', 'hangFish', 'hangGoods', 'hangCloth', 'hangArms', 'hangPaper', 'hangGrain', 'hangShut', 'hangBack', 'sideOpen', 'sideShut',
  'sungnyemun', 'seong', 'yeokgwan', 'gotgan', 'naruboat', 'dotbae', 'gwanghwamun', 'gungdam', 'jeongak', 'cheong', 'gwanmun', 'damx', 'damy', 'sacheong', 'dajang'] satisfies BuildingType[]);
/** 가운데에서 양옆으로 두 칸씩, 다섯 칸 너비를 차지하는 큰 집 */
const WIDE: ReadonlySet<PropType> = new Set(['dojang', 'smithy', 'store', 'warehouse', 'inn', 'station', 'giwa', 'yeokgwan', 'gotgan', 'cheong', 'sacheong', 'dajang'] satisfies BuildingType[]);
/** 가로와 세로의 길이가 다른 집이 가운데에서 동서로, 남북으로 차지하는 칸 */
const LONG: Partial<Record<PropType, readonly [x: number, y: number]>> = {
  sungnyemun: [4, 2], gwanghwamun: [4, 2], jeongak: [3, 2], gungdam: [1, 0], damx: [1, 0], damy: [0, 1], naruboat: [2, 1], dotbae: [2, 1],
};
/** 집이 가운데에서 동서로, 남북으로 차지하는 칸 */
export const footprint = (type: PropType): readonly [x: number, y: number] => {
  const half = type === 'bellTower' ? 3 : WIDE.has(type) ? 2 : 1;
  return LONG[type] ?? [half, half];
};
/** 앞면이 길어 화면에서 한 줄로 앞뒤를 가릴 수 없는 집인지 */
export const isLong = (type: PropType): boolean => LONG[type] !== undefined;
/**
 * 집의 가운데에서 dx, dy칸 떨어진 자리가 막혀 있는지. 종루는 네 귀퉁이만 막히고 아래로 열십자 길이 지난다.
 * 숭례문은 가운데 무지개문으로 남북을 오간다.
 */
const solid = (type: BuildingType, dx: number, dy: number): boolean =>
  type === 'bellTower' ? Math.abs(dx) > 1 && Math.abs(dy) > 1 : type !== 'sungnyemun' || Math.abs(dx) > 1;
/** 여러 칸을 차지하는 건물인지 */
export const isBuilding = (type: PropType): boolean => BUILDINGS.has(type);

const inLane = ({ axis, at, amp, period, phase = 0, half, from, to }: Lane, x: number, y: number): boolean => {
  const [along, across] = axis === 'x' ? [x, y] : [y, x];
  return along > from && along < to && Math.abs(across - (at + amp * Math.sin((along + phase) / period))) < half;
};
const entries = <K extends string>(table: Partial<Record<K, number>>) => (Object.entries(table) as [K, number][]).map(([type, weight]) => ({ type, weight }));

/** 사냥터 데이터로 지형, 장애물, 장식, 몬스터 자리를 만든다. 같은 사냥터는 언제나 같은 모양이다. */
export function createZoneMap(id: ZoneId): GameMap {
  const zone = zoneDef(id);
  const rand = seededRandom(zone.terrain.seed);
  const land = createLand(zone.terrain, MAP_SIZE, rand);
  const { entrance, exit } = zone.terrain;
  const portals: Portal[] = ([[entrance, -1], [exit, 1]] as const).flatMap(([pos, step]) => {
    const to = neighborZone(id, step);
    return to ? [{ pos: { ...pos }, to: to.id }] : [];
  });
  // 첫 사냥터의 입구는 마을로 이어진다.
  if (TOWN_OPEN && id === ZONES[0].id) portals.push({ pos: { ...entrance }, to: TOWN_ID });
  return { zone, ...land, spawns: placeMonsters(zone, land.collision, land.playerStart, land.exitStart, rand), portals };
}

/** 마을. from은 떠나온 사냥터이고, 청운마을의 문을 나서면 그곳으로 돌아간다 */
export function createTownMap(from: ZoneId, id: TownId = TOWN_ID): GameMap {
  const town = townDef(id);
  const { terrain, size } = town;
  const land = createLand(terrain, size, seededRandom(terrain.seed));
  // 주민은 한 칸의 가운데에 서 있고, 밀고 지나갈 수 없다.
  for (const { pos } of town.npcs) land.collision.set(Math.floor(pos.x), Math.floor(pos.y), { shape: 'circle', r: 0.3, blocksShots: false });
  return { zone: zoneDef(from), town, ...land, spawns: [], portals: town.gates.map(({ pos, to }) => ({ pos: { ...pos }, to: to ?? from })) };
}
export const createPlaceMap = (id: PlaceId, from: ZoneId): GameMap => (isTown(id) ? createTownMap(from, id) : createZoneMap(id));
/** 지금 있는 곳의 이름과 분위기 */
export const placeOf = (map: GameMap): Place => map.town ?? map.zone!;

/** 지형, 장애물, 장식을 만든다. */
function createLand(terrain: Terrain, size: number, rand: () => number) {
  // 장식용 난수는 따로 두어 장식을 바꿔도 지형 배치가 달라지지 않게 한다.
  const decorRand = seededRandom(terrain.seed + 7);
  const collision = new CollisionMap(size, size);
  const ground: GroundType[] = [];
  const props: PropPlacement[] = [];
  const decor: DecorPlacement[] = [];
  const { entrance, exit } = terrain;
  const inward = Math.sign(exit.y - entrance.y) * 4;
  const playerStart = { x: entrance.x, y: entrance.y + inward };
  const exitStart = { x: exit.x, y: exit.y - inward };

  const streamAt = (x: number, y: number) => terrain.streams.find((s) => inLane({ ...s, axis: s.axis ?? 'x' }, x, y));
  const inYard = (x: number, y: number) => terrain.yards.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  const nearBuilding = (x: number, y: number, r: number) => terrain.buildings.some((b) => { const [hx, hy] = footprint(b.type); return Math.max(Math.abs(x - b.tx) - hx, Math.abs(y - b.ty) - hy) <= r - 1; });
  const nearCrossing = (x: number, y: number) =>
    terrain.streams.some((s) => s.crossings.some((c) => x >= c.from - 1 && x <= c.to + 1) && Math.abs(y - s.at) < s.amp + s.half + 3);
  /** 절벽은 두 줄, 목책은 한 줄을 차지한다 */
  const ridgeAt = (x: number, y: number) =>
    terrain.ridges.find((r) => { const [along, across] = r.axis === 'x' ? [x, y] : [y, x]; return along >= r.from && along <= r.to && (across === r.at || (r.kind !== 'palisade' && across === r.at + 1)); });
  const onRidge = (x: number, y: number) => ridgeAt(x, y) !== undefined;
  const gates = [entrance, exit, playerStart, exitStart];
  const nearGate = (x: number, y: number) => gates.some((g) => dist({ x: x + 0.5, y: y + 0.5 }, g) < 4.5);
  const isLandmark = new Set(terrain.landmarks.map(([, x, y]) => y * size + x));

  const addProp = (type: SmallProp, tx: number, ty: number) => {
    props.push({ type, tx, ty });
    collision.set(tx, ty, { shape: 'circle', r: PROP_RADIUS[type], blocksShots: true });
  };
  const wall = { shape: 'box', r: 0.5, blocksShots: true } as const;
  const [scattered, edgeTrees, decorKinds] = [entries(terrain.props), entries(terrain.edge), entries(terrain.decor)];

  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      const stream = streamAt(tx, ty);
      const crossing = stream?.crossings.find((c) => tx >= c.from && tx <= c.to);
      const path = !stream && (inYard(tx, ty) || terrain.lanes.some((l) => inLane(l, tx, ty)));
      const grass = (['grass0', 'grass0', 'grass1', 'grass2'] as const)[Math.floor(rand() * 4)];
      ground.push(stream ? (crossing?.kind ?? 'water') : path ? 'path' : grass);

      const edge = Math.min(tx, ty, size - 1 - tx, size - 1 - ty);
      const roll = rand();
      const pick = rand();
      if (edge < 2) {
        // 맵 가장자리는 빈틈없이 막는다. 화면 위쪽 두 면은 절벽, 아래쪽 두 면은 나무다.
        const back = !terrain.backTrees && Math.min(tx, ty) < 2;
        if (stream) { /* 바다는 맵 끝까지 이어진다 */ } else if (!back) props.push({ type: pickWeighted(edgeTrees, pick).type, tx, ty });
        else if ((ty === 1 && tx >= 1 && tx % 2 === 1) || (tx === 1 && ty > 1 && ty % 2 === 1)) props.push({ type: 'cliff', tx, ty });
        collision.set(tx, ty, wall);
        if (edge < 1) continue;
      } else if (stream) {
        if (!crossing) collision.set(tx, ty, { shape: 'box', r: 0.5, blocksShots: false });
      } else if (ridgeAt(tx, ty)?.kind === 'palisade' && !path) {
        if (!nearBuilding(tx, ty, 1)) addProp('palisade', tx, ty);
        collision.set(tx, ty, wall);
      } else if (onRidge(tx, ty) && !path) {
        const along = terrain.ridges.some((r) => (r.axis === 'x' ? ty === r.at + 1 && (tx - r.from) % 2 === 0 : tx === r.at + 1 && (ty - r.from) % 2 === 0));
        if (along) props.push({ type: 'cliff', tx, ty });
        collision.set(tx, ty, wall);
      } else if (!path && !nearCrossing(tx, ty) && !nearGate(tx, ty)) {
        const thick = Math.max(0, Math.sin(tx * 0.45 + terrain.seed) * Math.cos(ty * 0.4));
        if (roll < terrain.density[0] + terrain.density[1] * thick && !nearBuilding(tx, ty, 2) && !isLandmark.has(ty * size + tx)) {
          addProp(pickWeighted(scattered, pick).type, tx, ty);
        }
      }

      // 풀, 꽃, 갈대, 덤불
      if (stream || path || onRidge(tx, ty) || nearBuilding(tx, ty, 1)) continue;
      const bank = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => streamAt(tx + dx, ty + dy));
      const amount = bank ? 2 : decorRand() < terrain.decorRate ? 1 : 0;
      for (let i = 0; i < amount; i++) {
        const type = bank && decorRand() < 0.6 ? 'reed' : pickWeighted(decorKinds, decorRand()).type;
        decor.push({ type, pos: { x: tx + 0.15 + decorRand() * 0.7, y: ty + 0.15 + decorRand() * 0.7 } });
      }
    }
  }

  for (const [type, tx, ty] of terrain.landmarks) addProp(type, tx, ty);
  for (const b of terrain.buildings) {
    props.push({ ...b });
    const [hx, hy] = footprint(b.type);
    for (let y = Math.max(0, b.ty - hy); y <= Math.min(size - 1, b.ty + hy); y++) for (let x = Math.max(0, b.tx - hx); x <= Math.min(size - 1, b.tx + hx); x++) if (solid(b.type, x - b.tx, y - b.ty)) collision.set(x, y, wall);
  }

  // 물과 맞닿은 다리 가장자리에 난간을 세운다(충돌은 물이 맡는다).
  const groundAt = (x: number, y: number) => ground[y * size + x];
  for (const { from, to } of terrain.streams.flatMap((s) => s.crossings.filter((c) => c.kind === 'bridge'))) {
    for (let ty = 0; ty < size; ty++) {
      for (const [tx, side] of [[from, -1], [to, 1]]) {
        if (!terrain.stoneBridge && groundAt(tx, ty) === 'bridge' && groundAt(tx + side, ty) === 'water') props.push({ type: 'rail', tx, ty, offsetX: side * 0.5 });
      }
    }
  }

  return { size, ground, props, decor, playerStart, exitStart, collision };
}

/** 입구에서 실제로 걸어갈 수 있는 곳에 무리를 고르게 흩어 놓는다. 깊이 들어갈수록 강한 몬스터가 나온다. */
function placeMonsters(zone: ZoneDef, collision: CollisionMap, start: Vec2, exit: Vec2, rand: () => number): SpawnPlacement[] {
  const size = collision.width;
  const reach = new FlowField(collision);
  reach.update(start);
  const open: Vec2[] = [];
  for (let ty = 3; ty < size - 3; ty++) for (let tx = 3; tx < size - 3; tx++) if (reach.distanceAt(tx, ty) < Infinity) open.push({ x: tx + 0.5, y: ty + 0.5 });

  const centers: Vec2[] = [];
  const base = AREA_SPACING * Math.sqrt(20 / zone.spawn.areas);
  for (let tries = 0; centers.length < zone.spawn.areas && tries < 6000; tries++) {
    const p = open[Math.floor(rand() * open.length)];
    // 입구에서 좁은 범위로 자동사냥을 켜도 잡을 것이 있도록, 처음 몇 무리는 입구 가까이에 둔다.
    if (tries < 3000 && centers.length < GATE_AREAS && dist(p, start) > GATE_REACH) continue;
    const spacing = base - tries / 1200;
    if (dist(p, start) < SAFE_DISTANCE + AREA_RADIUS || dist(p, exit) < SAFE_DISTANCE || centers.some((c) => dist(c, p) < spacing)) continue;
    centers.push(p);
  }
  return centers.flatMap((center) => {
    const depth = Math.min(1, Math.max(0, (start.y - center.y) / (start.y - exit.y)));
    const spots = open.filter((p) => dist(p, center) <= AREA_RADIUS);
    const area: SpawnArea = { center, spots, pool: zone.monsters.filter((m) => depth >= m.depth[0] && depth <= m.depth[1]).map(({ type, weight }) => ({ type, weight })) };
    const placed: SpawnPlacement[] = [];
    // 입구 근처의 무리는 조금 작게 둔다.
    const pack = depth < 0.2 ? zone.spawn.pack - 1 : zone.spawn.pack + (rand() < 0.5 ? 1 : 0);
    for (let tries = 0; placed.length < pack && tries < 60; tries++) {
      const pos = spots[Math.floor(rand() * spots.length)];
      if (placed.some((s) => dist(s.pos, pos) < 1.8)) continue;
      placed.push({ type: pickWeighted(area.pool, rand()).type, pos, area });
    }
    return placed;
  });
}
