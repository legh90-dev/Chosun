/** 그래픽 목록. 분야별 파일에서 따로 관리한다 */
import type { MonsterType } from '../../data/monsters';
import { CHARACTER_SHEETS, GEAR_SHEETS, PART_SHEETS, type ActorAsset } from './characters';
import { EFFECTS } from './effects';
import { ENVIRONMENT, GROUND_TILES } from './environment';
import { MONSTER_SHEETS } from './monsters';
import { CITY_HOUSES, CITY_THINGS, DOSUNG_ART, GWANA_ART, NPC_IMAGES, TOWN_HOUSES, TOWN_THINGS, WALK_IMAGES, type NpcKey, type WalkKey } from './town';
import type { ImageAsset, SheetAsset } from './types';
import { UI_IMAGES } from './ui';

export type ActorSheetKey = keyof typeof CHARACTER_SHEETS | MonsterType;
export type GearKey = keyof typeof GEAR_SHEETS;
/** 온몸 그림을 나눈 조각 */
export type PartKey = keyof typeof PART_SHEETS;
export type ImageKey = keyof typeof ENVIRONMENT | keyof typeof GROUND_TILES | keyof typeof EFFECTS | keyof typeof UI_IMAGES | keyof typeof TOWN_HOUSES | keyof typeof TOWN_THINGS | keyof typeof CITY_HOUSES | keyof typeof CITY_THINGS | keyof typeof DOSUNG_ART | keyof typeof GWANA_ART | NpcKey | WalkKey;

export const ACTOR_SHEETS: Record<ActorSheetKey, ActorAsset> = { ...CHARACTER_SHEETS, ...MONSTER_SHEETS };
export const SHEETS: Record<string, SheetAsset> = { ...ACTOR_SHEETS, ...GEAR_SHEETS, ...PART_SHEETS };
export const IMAGES: Record<ImageKey, ImageAsset> = { ...ENVIRONMENT, ...GROUND_TILES, ...EFFECTS, ...UI_IMAGES, ...TOWN_HOUSES, ...TOWN_THINGS, ...CITY_HOUSES, ...CITY_THINGS, ...DOSUNG_ART, ...GWANA_ART, ...NPC_IMAGES, ...WALK_IMAGES };
