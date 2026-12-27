import type { DecorType, GroundType, PropType } from '../../data/gameMap';
import type { PlaceId } from '../../data/town';
import { TILE_H, TILE_W } from '../../systems/iso';
import { draw } from '../placeholder/images';
import { CITY_HOUSES, CITY_THINGS, DOSUNG_ART, GWANA_ART, TOWN_HOUSES, TOWN_THINGS } from './town';
import type { ImageAsset, SheetAsset } from './types';

type Draw = SheetAsset['draw'];
const env = (width: number, height: number, footY: number, fn: Draw): ImageAsset => ({
  width, height, originY: footY / height, draw: fn,
});
/** 임시 그래픽을 원래 크기(폭 w, 밑동 foot)에서 새 크기에 맞춰 그린다 */
const fit = (fn: Draw, w: number, foot: number, W: number, FOOT: number): Draw => (c) => {
  const k = Math.min(W / w, FOOT / foot);
  c.translate(W / 2 - (w * k) / 2, FOOT - foot * k);
  c.scale(k, k);
  fn(c);
};
const tree = (w: number, h: number, foot: number, fn = draw.pine) =>
  env(w, h, foot, fn === draw.maple ? fit(fn, 128, 146, w, foot) : fit(fn, 128, 160, w, foot));
const stone = (w: number, h: number, foot: number) => env(w, h, foot, fit(draw.rock, 96, 52, w, foot));
const small = (w: number, h: number, color: string) => env(w, h, h - 12, draw.tuft(w, h, color));
const tile = (fn: Draw): ImageAsset => ({ width: TILE_W, height: TILE_H, originY: 0, draw: fn });

/** 한 장으로 그린 지면을 나눈 조각. 하나라도 없으면 아래 GROUND_TILES로 대신 깐다 */
export const GROUND_CHUNK = { x: -4096, y: -128, width: 1024, height: 1024, columns: 8, rows: 4 };
export const groundChunkKey = (zone: PlaceId, chunk: string): string => `ground_${zone}_${chunk}`;
export const groundChunkUrl = (zone: PlaceId, chunk: string): string => `assets/ground/${zone}/${chunk}.webp`;

export const GROUND_TILES: Record<GroundType, ImageAsset> = {
  grass0: tile(draw.grass0), grass1: tile(draw.grass1), grass2: tile(draw.grass2),
  path: tile(draw.path), water: tile(draw.water), bridge: tile(draw.bridge), ford: tile(draw.bridge),
};

export const ENVIRONMENT = {
  pine0: tree(176, 240, 222), pine1: tree(160, 280, 262), pine2: tree(150, 190, 172),
  maple0: tree(184, 206, 188, draw.maple), maple1: tree(150, 168, 152, draw.maple),
  oak0: tree(204, 226, 208), oak1: tree(164, 184, 168),
  deadtree0: tree(140, 186, 170),
  rock0: stone(104, 84, 60), rock1: stone(92, 104, 82), rock2: stone(116, 70, 48),
  stump0: stone(78, 66, 46), cairn0: stone(72, 96, 80), lantern0: stone(60, 112, 98),
  jangseung0: env(70, 160, 146, fit(draw.jangseung, 64, 132, 70, 146)),
  jangseung1: env(70, 150, 136, fit(draw.jangseung, 64, 132, 70, 136)),
  cliff0: stone(224, 250, 200), cliff1: stone(224, 230, 180),
  pavilion0: env(400, 350, 252, draw.building(400, 350, 252)),
  ruin0: env(400, 310, 214, draw.building(400, 310, 214)),
  well0: env(120, 130, 100, fit(draw.rock, 96, 52, 120, 100)), tomb0: stone(116, 74, 52), tomb1: stone(96, 82, 62),
  pillar0: env(62, 170, 150, fit(draw.rock, 96, 52, 62, 150)), pillar1: env(80, 96, 78, fit(draw.rock, 96, 52, 80, 78)), pagoda0: env(120, 210, 184, fit(draw.rock, 96, 52, 120, 184)),
  rail0: env(64, 74, 50, draw.rail),
  hut0: env(360, 300, 206, draw.building(360, 300, 206)), tent0: env(300, 230, 160, draw.building(300, 230, 160)),
  watchtower0: env(250, 370, 296, draw.building(250, 370, 296)), hellGate0: env(400, 400, 316, draw.building(400, 400, 316)),
  palisade0: env(120, 140, 104, fit(draw.rock, 96, 52, 120, 104)), brazier0: env(76, 120, 100, fit(draw.rock, 96, 52, 76, 100)),
  crate0: env(100, 92, 68, fit(draw.rock, 96, 52, 100, 68)), invaderFlag0: env(84, 210, 196, fit(draw.jangseung, 64, 132, 84, 196)),
  boat0: env(220, 150, 100, fit(draw.rock, 96, 52, 220, 100)), stele0: env(70, 120, 102, fit(draw.rock, 96, 52, 70, 102)),
  bones0: env(100, 66, 44, fit(draw.rock, 96, 52, 100, 44)), spiritTree0: tree(210, 236, 214),
  tuft0: small(46, 42, '#7d9a4c'), tuft1: small(40, 38, '#94a556'), tuft2: small(52, 48, '#66823f'),
  flower0: small(42, 44, '#c86f9a'), flower1: small(42, 44, '#e6dcb4'), flower2: small(40, 48, '#8d78c9'),
  reed0: small(48, 84, '#a59a5c'), reed1: small(44, 72, '#8d9a55'),
  bush0: small(88, 70, '#4d6e39'), bush1: small(74, 60, '#63803d'),
} satisfies Record<string, ImageAsset>;

export type EnvironmentKey = keyof typeof ENVIRONMENT | keyof typeof TOWN_HOUSES | keyof typeof TOWN_THINGS | keyof typeof CITY_HOUSES | keyof typeof CITY_THINGS | keyof typeof DOSUNG_ART | keyof typeof GWANA_ART;

/** 종류별로 돌려 쓰는 모양 */
export const VARIANTS: Record<PropType | DecorType, EnvironmentKey[]> = {
  pine: ['pine0', 'pine1', 'pine2'], maple: ['maple0', 'maple1'], oak: ['oak0', 'oak1'], deadtree: ['deadtree0'],
  rock: ['rock0', 'rock1', 'rock2'], stump: ['stump0'], cairn: ['cairn0'], lantern: ['lantern0'],
  jangseung: ['jangseung0', 'jangseung1'], cliff: ['cliff0', 'cliff1'], pavilion: ['pavilion0'], ruin: ['ruin0'], rail: ['rail0'],
  hut: ['hut0'], tent: ['tent0'], watchtower: ['watchtower0'], hellGate: ['hellGate0'], palisade: ['palisade0'], brazier: ['brazier0'], crate: ['crate0'],
  invaderFlag: ['invaderFlag0'], boat: ['boat0'], stele: ['stele0'], bones: ['bones0'], spiritTree: ['spiritTree0'],
  well: ['well0'], tomb: ['tomb0', 'tomb1'], pillar: ['pillar0', 'pillar1'], pagoda: ['pagoda0'],
  dojang: ['dojang0'], smithy: ['smithy0'], store: ['store0'], warehouse: ['warehouse0'], inn: ['inn0'], station: ['station0'], stall: ['stall0'], thatch: ['thatch0'],
  board: ['board0'], lamp: ['lamp0'], jars: ['jars0'], hay: ['hay0'], cart: ['cart0'], rack: ['rack0'], cherry: ['cherry0', 'cherry1'],
  bellTower: ['bellTower0'], giwa: ['giwa0'], choga: ['choga0'], booth: ['booth0'], hangFish: ['hangFish0'], hangGoods: ['hangGoods0'], hangCloth: ['hangCloth0'], hangArms: ['hangArms0'], hangPaper: ['hangPaper0'], hangGrain: ['hangGrain0'],
  hangShut: ['hangShut0'], hangBack: ['hangBack0'], sideOpen: ['sideOpen0'], sideShut: ['sideShut0'], matGreens: ['matGreens0'], matFish: ['matFish0'], matPots: ['matPots0'], sacks: ['sacks0'],
  sungnyemun: ['sungnyemun0'], seong: ['seong0', 'seong1'], yeokgwan: ['yeokgwan0'], gotgan: ['gotgan0'], naruboat: ['naruboat0'], dotbae: ['dotbae0'], lotus: ['lotus0'], horse: ['horse0', 'horse1'],
  gwanghwamun: ['gwanghwamun0'], gungdam: ['gungdam0'], jeongak: ['jeongak0'], cheong: ['cheong0'], sacheong: ['sacheong0'], dajang: ['dajang0'], gwanmun: ['gwanmun0'], damx: ['damx0'], damy: ['damy0'],
  gwanyeok: ['gwanyeok0'], heosu: ['heosu0'], mokin: ['mokin0'], gungi: ['gungi0', 'gungi1'],
  tuft: ['tuft0', 'tuft1', 'tuft2'], flower: ['flower0', 'flower1', 'flower2'], reed: ['reed0', 'reed1'], bush: ['bush0', 'bush1'],
};
