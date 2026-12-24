import type { MonsterType } from '../../data/monsters';
import { drawDholeSheet, drawDokkaebiSheet, drawWraithSheet } from '../placeholder/actors';
import type { ActorAsset } from './characters';

export const MONSTER_SHEETS: Record<MonsterType, ActorAsset> = {
  dhole: { url: 'assets/monsters/dhole.webp', scale: 0.92, headY: 72, draw: drawDholeSheet },
  wraith: { url: 'assets/monsters/wraith.webp', scale: 0.9, headY: 112, draw: drawWraithSheet },
  dokkaebi: { url: 'assets/monsters/dokkaebi.webp', scale: 1.3, headY: 128, draw: drawDokkaebiSheet },
};
