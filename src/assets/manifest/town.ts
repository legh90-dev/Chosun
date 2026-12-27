import type { NpcId, WalkerLook } from '../../data/town';
import type { CityBuilding, TownBuilding } from '../../data/zones';
import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const house = (width: number, height: number, footY: number): ImageAsset => ({ width, height, originY: footY / height, draw: draw.building(width, height, footY) });
const thing = (width: number, height: number, footY: number): ImageAsset => ({ width, height, originY: footY / height, draw: draw.rock });

/** 집은 town, 작은 물건과 주민은 townsfolk 묶음에 들어 있다. 마을에 있을 때만 메모리에 둔다 */
export const TOWN_HOUSES = {
  dojang0: house(560, 430, 290), smithy0: house(560, 410, 270), store0: house(560, 410, 270), warehouse0: house(560, 400, 260),
  inn0: house(560, 460, 320), station0: house(560, 410, 270), stall0: house(340, 270, 186), thatch0: house(360, 300, 206),
} satisfies Record<`${Exclude<TownBuilding, CityBuilding>}0`, ImageAsset>;
const hang = house(360, 330, 226);
/** 한양의 집은 hanyang 묶음에 들어 있다. 행랑 한 토막은 세 칸이고, 이어 놓으면 지붕이 맞물린다 */
export const CITY_HOUSES = {
  bellTower0: house(800, 680, 450), giwa0: house(560, 400, 260), choga0: house(360, 300, 206), booth0: house(340, 270, 186),
  hangFish0: hang, hangGoods0: hang, hangCloth0: hang, hangArms0: hang, hangPaper0: hang, hangGrain0: hang, hangShut0: hang, hangBack0: hang, sideOpen0: hang, sideShut0: hang,
} satisfies Record<`${CityBuilding}0`, ImageAsset>;
export const TOWN_THINGS = {
  board0: thing(190, 170, 140), lamp0: thing(70, 170, 156), jars0: thing(110, 90, 64), hay0: thing(110, 120, 94),
  cart0: thing(190, 130, 94), rack0: thing(130, 120, 100), cherry0: thing(204, 226, 208), cherry1: thing(164, 184, 168),
} satisfies Record<string, ImageAsset>;

/** 한양의 좌판과 짐. 주민과 함께 hanyangfolk 묶음에 들어 있다 */
export const CITY_THINGS = { matGreens0: thing(120, 90, 56), matFish0: thing(120, 90, 56), matPots0: thing(120, 100, 66), sacks0: thing(120, 100, 72) } satisfies Record<string, ImageAsset>;

/** 주민의 숨 쉬는 네 칸 */
export const NPC_FRAMES = 4;
export type NpcKey = `npc_${NpcId}_${number}`;
export const npcKey = (id: NpcId, frame: number): NpcKey => `npc_${id}_${frame}`;
export const VILLAGE_IDS: readonly NpcId[] = ['board', 'pedlar', 'smith', 'grocer', 'keeper', 'master', 'station', 'inn'];
export const CITY_IDS: readonly NpcId[] = ['clerk', 'herald', 'bellman', 'teller', 'groom', 'sundry', 'armorer', 'papers', 'porter', 'broker'];
const NPC_SIZE = 138;
export const NPC_IMAGES = Object.fromEntries([...VILLAGE_IDS, ...CITY_IDS].flatMap((id) => Array.from({ length: NPC_FRAMES }, (_, i) => [npcKey(id, i), { width: NPC_SIZE, height: NPC_SIZE, originY: 134 / 160, draw: draw.jangseung } satisfies ImageAsset]))) as Record<NpcKey, ImageAsset>;

/** 길을 오가는 사람의 걷는 여섯 칸. 화면 오른쪽 아래(front)와 오른쪽 위(back)만 그리고, 왼쪽은 뒤집어 쓴다 */
export const WALK_FRAMES = 6;
export type WalkSide = 'front' | 'back';
export type WalkKey = `walk_${WalkerLook}_${WalkSide}_${number}`;
export const walkKey = (look: WalkerLook, side: WalkSide, frame: number): WalkKey => `walk_${look}_${side}_${frame}`;
export const WALKERS: readonly WalkerLook[] = ['scholar', 'woman', 'carrier'];
export const WALK_IMAGES = Object.fromEntries(WALKERS.flatMap((look) => (['front', 'back'] as const).flatMap((side) => Array.from({ length: WALK_FRAMES }, (_, i) =>
  [walkKey(look, side, i), { width: NPC_SIZE, height: NPC_SIZE, originY: 134 / 160, draw: draw.jangseung } satisfies ImageAsset])))) as Record<WalkKey, ImageAsset>;
