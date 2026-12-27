import type { NpcId, WalkerLook } from '../../data/town';
import type { CityBuilding, DosungBuilding, GwanaBuilding, TownBuilding } from '../../data/zones';
import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const house = (width: number, height: number, footY: number): ImageAsset => ({ width, height, originY: footY / height, draw: draw.building(width, height, footY) });
const thing = (width: number, height: number, footY: number): ImageAsset => ({ width, height, originY: footY / height, draw: draw.rock });

/** 집은 town, 작은 물건과 주민은 townsfolk 묶음에 들어 있다. 마을에 있을 때만 메모리에 둔다 */
export const TOWN_HOUSES = {
  dojang0: house(560, 430, 290), smithy0: house(560, 410, 270), store0: house(560, 410, 270), warehouse0: house(560, 400, 260),
  inn0: house(560, 460, 320), station0: house(560, 410, 270), stall0: house(340, 270, 186), thatch0: house(360, 300, 206),
} satisfies Record<`${Exclude<TownBuilding, CityBuilding | DosungBuilding | GwanaBuilding>}0`, ImageAsset>;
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
export const CITY_THINGS = {
  horse0: thing(230, 210, 176), horse1: thing(230, 210, 176), matGreens0: thing(120, 90, 56), matFish0: thing(120, 90, 56), matPots0: thing(120, 100, 66), sacks0: thing(120, 100, 72) } satisfies Record<string, ImageAsset>;

/** 숭례문과 한강 나루의 집과 물건은 dosung 묶음에, 육조거리와 훈련원의 것은 gwana 묶음에 들어 있다. 그 구역에 있을 때만 메모리에 둔다 */
export const DOSUNG_ART = {
  sungnyemun0: house(900, 700, 470), seong0: house(340, 300, 196), seong1: house(340, 300, 196), yeokgwan0: house(560, 410, 270), gotgan0: house(560, 400, 260),
  naruboat0: house(420, 230, 126), dotbae0: house(420, 400, 296),
  lotus0: thing(120, 80, 50),
} satisfies Record<`${Exclude<DosungBuilding, 'seong'>}0` | 'seong0' | 'seong1', ImageAsset> & Record<string, ImageAsset>;
export const GWANA_ART = {
  gwanghwamun0: house(900, 700, 470), jeongak0: house(760, 600, 410), cheong0: house(560, 420, 280), sacheong0: house(560, 440, 300), dajang0: house(560, 410, 270), gwanmun0: house(360, 330, 226),
  gungdam0: house(260, 220, 150), damx0: house(260, 190, 120), damy0: house(260, 190, 120),
  gwanyeok0: thing(110, 150, 120), heosu0: thing(100, 120, 102), mokin0: thing(90, 110, 94), gungi0: thing(140, 206, 192), gungi1: thing(140, 206, 192),
} satisfies Record<`${GwanaBuilding}0`, ImageAsset> & Record<string, ImageAsset>;

/** 주민의 숨 쉬는 네 칸 */
export const NPC_FRAMES = 4;
export type NpcKey = `npc_${NpcId}_${number}`;
export const npcKey = (id: NpcId, frame: number): NpcKey => `npc_${id}_${frame}`;
export const VILLAGE_IDS: readonly NpcId[] = ['board', 'pedlar', 'smith', 'grocer', 'keeper', 'master', 'station', 'inn'];
export const CITY_IDS: readonly NpcId[] = ['clerk', 'herald', 'bellman', 'teller', 'groom', 'sundry', 'armorer', 'papers', 'porter', 'broker',
  'gatecaptain', 'sentry', 'coffer', 'ricecake', 'goodwife', 'elder', 'postmaster', 'ferryman', 'ferrymaster', 'angler', 'hostess',
  'palaceguard', 'registrar', 'armyclerk', 'censor', 'candidate', 'recorder', 'drillmaster', 'bowmaster', 'swordmaster', 'cadet', 'armsmith'];
const NPC_SIZE = 138;
export const NPC_IMAGES = Object.fromEntries([...VILLAGE_IDS, ...CITY_IDS].flatMap((id) => Array.from({ length: NPC_FRAMES }, (_, i) => [npcKey(id, i), { width: NPC_SIZE, height: NPC_SIZE, originY: 134 / 160, draw: draw.jangseung } satisfies ImageAsset]))) as Record<NpcKey, ImageAsset>;

/** 길을 오가는 사람의 걷는 여섯 칸. 화면 오른쪽 아래(front)와 오른쪽 위(back)만 그리고, 왼쪽은 뒤집어 쓴다 */
export const WALK_FRAMES = 6;
export type WalkSide = 'front' | 'back';
export type WalkKey = `walk_${WalkerLook}_${WalkSide}_${number}`;
export const walkKey = (look: WalkerLook, side: WalkSide, frame: number): WalkKey => `walk_${look}_${side}_${frame}`;
export const WALKERS: readonly WalkerLook[] = ['scholar', 'woman', 'carrier', 'soldier'];
export const WALK_IMAGES = Object.fromEntries(WALKERS.flatMap((look) => (['front', 'back'] as const).flatMap((side) => Array.from({ length: WALK_FRAMES }, (_, i) =>
  [walkKey(look, side, i), { width: NPC_SIZE, height: NPC_SIZE, originY: 134 / 160, draw: draw.jangseung } satisfies ImageAsset])))) as Record<WalkKey, ImageAsset>;
