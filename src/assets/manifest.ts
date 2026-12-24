import type { GroundType, PropType } from '../data/forestMap';
import type { MonsterType } from '../data/monsters';
import type { ProjectileKind } from '../combat/Projectile';
import { TILE_H, TILE_W } from '../systems/iso';
import { drawArcherSheet, drawDholeSheet, drawDokkaebiSheet, drawWraithSheet } from './drawActors';
import { draw } from './drawImages';

/**
 * 그래픽 목록. 실제 이미지로 바꾸려면 public/assets/에 파일을 넣고
 * 해당 항목에 url을 적는다. 예) archer: { url: 'assets/archer.png', draw: ... }
 * url이 없거나 불러오지 못하면 draw로 그린 임시 그래픽을 쓴다.
 */
export interface SheetAsset {
  url?: string;
  draw: (c: CanvasRenderingContext2D) => void;
}

export interface ImageAsset extends SheetAsset {
  width: number;
  height: number;
  /** 지면에 닿는 기준점(0~1) */
  originX?: number;
  originY?: number;
}

export type ActorSheetKey = 'archer' | MonsterType;

/** 규격은 sheetLayout.ts 참고 */
export const ACTOR_SHEETS: Record<ActorSheetKey, SheetAsset> = {
  archer: { draw: drawArcherSheet },
  dhole: { draw: drawDholeSheet },
  wraith: { draw: drawWraithSheet },
  dokkaebi: { draw: drawDokkaebiSheet },
};

export type ImageKey = GroundType | PropType | ProjectileKind | 'coin' | 'expOrb' | 'actorShadow';

const tile = (fn: SheetAsset['draw']): ImageAsset => ({ width: TILE_W, height: TILE_H, originY: 0, draw: fn });

export const IMAGES: Record<ImageKey, ImageAsset> = {
  grass0: tile(draw.grass0),
  grass1: tile(draw.grass1),
  grass2: tile(draw.grass2),
  path: tile(draw.path),
  water: tile(draw.water),
  bridge: tile(draw.bridge),
  pine: { width: 128, height: 176, originY: 160 / 176, draw: draw.pine },
  maple: { width: 128, height: 160, originY: 146 / 160, draw: draw.maple },
  rock: { width: 96, height: 72, originY: 52 / 72, draw: draw.rock },
  jangseung: { width: 64, height: 144, originY: 132 / 144, draw: draw.jangseung },
  arrow: { width: 64, height: 16, draw: draw.arrow },
  piercingArrow: { width: 64, height: 16, draw: draw.piercingArrow },
  ghostFire: { width: 40, height: 40, draw: draw.ghostFire },
  coin: { width: 24, height: 24, draw: draw.coin },
  expOrb: { width: 24, height: 24, draw: draw.expOrb },
  actorShadow: { width: 56, height: 26, draw: draw.actorShadow },
};
