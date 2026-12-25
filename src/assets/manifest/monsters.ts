import type { MonsterType } from '../../data/monsters';
import { drawDholeSheet, drawDokkaebiSheet, drawWraithSheet } from '../placeholder/actors';
import type { ActorAsset } from './characters';

export const MONSTER_SHEETS: Record<MonsterType, ActorAsset> = {
  dhole: { scale: 0.92, headY: 72, draw: drawDholeSheet },
  wraith: { scale: 0.9, headY: 112, draw: drawWraithSheet },
  dokkaebi: { scale: 1.3, headY: 128, draw: drawDokkaebiSheet },
};
