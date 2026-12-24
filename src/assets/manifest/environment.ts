import type { DecorType, GroundType, PropType } from '../../data/forestMap';
import { TILE_H, TILE_W } from '../../systems/iso';
import { draw } from '../placeholder/images';
import type { ImageAsset, SheetAsset } from './types';

type Draw = SheetAsset['draw'];
const env = (name: string, width: number, height: number, footY: number, fn: Draw): ImageAsset => ({
  url: `assets/environment/${name}.webp`, width, height, originY: footY / height, draw: fn,
});
/** 임시 그래픽을 원래 크기(폭 w, 밑동 foot)에서 새 크기에 맞춰 그린다 */
const fit = (fn: Draw, w: number, foot: number, W: number, FOOT: number): Draw => (c) => {
  const k = Math.min(W / w, FOOT / foot);
  c.translate(W / 2 - (w * k) / 2, FOOT - foot * k);
  c.scale(k, k);
  fn(c);
};
const tree = (name: string, w: number, h: number, foot: number, fn = draw.pine) =>
  env(name, w, h, foot, fn === draw.maple ? fit(fn, 128, 146, w, foot) : fit(fn, 128, 160, w, foot));
const stone = (name: string, w: number, h: number, foot: number) => env(name, w, h, foot, fit(draw.rock, 96, 52, w, foot));
const small = (name: string, w: number, h: number, color: string) => env(name, w, h, h - 12, draw.tuft(w, h, color));
const tile = (fn: Draw): ImageAsset => ({ width: TILE_W, height: TILE_H, originY: 0, draw: fn });

/** 한 장으로 그린 지면을 나눈 조각. 하나라도 없으면 아래 GROUND_TILES로 대신 깐다 */
export const GROUND_CHUNK = { x: -2304, y: -192, width: 768, height: 832, columns: 6, rows: 3 };
export const groundChunkKey = (col: number, row: number): string => `ground_${col}_${row}`;
export const groundChunkUrl = (col: number, row: number): string => `assets/environment/${groundChunkKey(col, row)}.webp`;

export const GROUND_TILES: Record<GroundType, ImageAsset> = {
  grass0: tile(draw.grass0), grass1: tile(draw.grass1), grass2: tile(draw.grass2),
  path: tile(draw.path), water: tile(draw.water), bridge: tile(draw.bridge),
};

export const ENVIRONMENT = {
  pine0: tree('pine0', 176, 240, 222), pine1: tree('pine1', 160, 280, 262), pine2: tree('pine2', 150, 190, 172),
  maple0: tree('maple0', 184, 206, 188, draw.maple), maple1: tree('maple1', 150, 168, 152, draw.maple),
  oak0: tree('oak0', 204, 226, 208), oak1: tree('oak1', 164, 184, 168),
  deadtree0: tree('deadtree0', 140, 186, 170),
  rock0: stone('rock0', 104, 84, 60), rock1: stone('rock1', 92, 104, 82), rock2: stone('rock2', 116, 70, 48),
  stump0: stone('stump0', 78, 66, 46), cairn0: stone('cairn0', 72, 96, 80), lantern0: stone('lantern0', 60, 112, 98),
  jangseung0: env('jangseung0', 70, 160, 146, fit(draw.jangseung, 64, 132, 70, 146)),
  jangseung1: env('jangseung1', 70, 150, 136, fit(draw.jangseung, 64, 132, 70, 136)),
  cliff0: stone('cliff0', 224, 250, 200), cliff1: stone('cliff1', 224, 230, 180),
  pavilion0: env('pavilion0', 400, 350, 252, draw.building(400, 350, 252)),
  ruin0: env('ruin0', 400, 310, 214, draw.building(400, 310, 214)),
  rail0: env('rail0', 64, 74, 50, draw.rail),
  tuft0: small('tuft0', 46, 42, '#7d9a4c'), tuft1: small('tuft1', 40, 38, '#94a556'), tuft2: small('tuft2', 52, 48, '#66823f'),
  flower0: small('flower0', 42, 44, '#c86f9a'), flower1: small('flower1', 42, 44, '#e6dcb4'), flower2: small('flower2', 40, 48, '#8d78c9'),
  reed0: small('reed0', 48, 84, '#a59a5c'), reed1: small('reed1', 44, 72, '#8d9a55'),
  bush0: small('bush0', 88, 70, '#4d6e39'), bush1: small('bush1', 74, 60, '#63803d'),
} satisfies Record<string, ImageAsset>;

export type EnvironmentKey = keyof typeof ENVIRONMENT;

/** 종류별로 돌려 쓰는 모양 */
export const VARIANTS: Record<PropType | DecorType, EnvironmentKey[]> = {
  pine: ['pine0', 'pine1', 'pine2'], maple: ['maple0', 'maple1'], oak: ['oak0', 'oak1'], deadtree: ['deadtree0'],
  rock: ['rock0', 'rock1', 'rock2'], stump: ['stump0'], cairn: ['cairn0'], lantern: ['lantern0'],
  jangseung: ['jangseung0', 'jangseung1'], cliff: ['cliff0', 'cliff1'], pavilion: ['pavilion0'], ruin: ['ruin0'], rail: ['rail0'],
  tuft: ['tuft0', 'tuft1', 'tuft2'], flower: ['flower0', 'flower1', 'flower2'], reed: ['reed0', 'reed1'], bush: ['bush0', 'bush1'],
};
