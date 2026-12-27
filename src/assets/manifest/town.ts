import type { NpcId } from '../../data/town';
import type { TownBuilding } from '../../data/zones';
import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const house = (width: number, height: number, footY: number): ImageAsset => ({ width, height, originY: footY / height, draw: draw.building(width, height, footY) });
const thing = (width: number, height: number, footY: number): ImageAsset => ({ width, height, originY: footY / height, draw: draw.rock });

/** 집은 town, 작은 물건과 주민은 townsfolk 묶음에 들어 있다. 마을에 있을 때만 메모리에 둔다 */
export const TOWN_HOUSES = {
  dojang0: house(560, 430, 290), smithy0: house(560, 410, 270), store0: house(560, 410, 270), warehouse0: house(560, 400, 260),
  inn0: house(560, 460, 320), station0: house(560, 410, 270), stall0: house(340, 270, 186), thatch0: house(360, 300, 206),
} satisfies Record<`${TownBuilding}0`, ImageAsset>;
export const TOWN_THINGS = {
  board0: thing(190, 170, 140), lamp0: thing(70, 170, 156), jars0: thing(110, 90, 64), hay0: thing(110, 120, 94),
  cart0: thing(190, 130, 94), rack0: thing(130, 120, 100), cherry0: thing(204, 226, 208), cherry1: thing(164, 184, 168),
} satisfies Record<string, ImageAsset>;

/** 주민의 숨 쉬는 네 칸 */
export const NPC_FRAMES = 4;
export type NpcKey = `npc_${NpcId}_${number}`;
export const npcKey = (id: NpcId, frame: number): NpcKey => `npc_${id}_${frame}`;
const IDS: readonly NpcId[] = ['board', 'pedlar', 'smith', 'grocer', 'keeper', 'master', 'station', 'inn'];
const NPC_SIZE = 138;
export const NPC_IMAGES = Object.fromEntries(IDS.flatMap((id) => Array.from({ length: NPC_FRAMES }, (_, i) => [npcKey(id, i), { width: NPC_SIZE, height: NPC_SIZE, originY: 134 / 160, draw: draw.jangseung } satisfies ImageAsset]))) as Record<NpcKey, ImageAsset>;
