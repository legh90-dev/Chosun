import type { MonsterType } from '../../data/monsters';
import { drawDholeSheet, drawDokkaebiSheet, drawWraithSheet } from '../placeholder/actors';
import type { ActorAsset } from './characters';

export interface MonsterAsset extends ActorAsset {
  /** 쓰러질 때 흩어지는 기운의 색 */
  soul: number;
  /** 준보스와 보스의 몸 뒤에서 일렁이는 빛 */
  glow?: number;
}

/** 임시 그래픽은 체형이 가장 비슷한 것으로 대신한다 */
const beast = (scale: number, headY: number, soul: number, glow?: number): MonsterAsset => ({ scale, headY, soul, glow, draw: drawDholeSheet });
const brute = (scale: number, headY: number, soul: number, glow?: number): MonsterAsset => ({ scale, headY, soul, glow, draw: drawDokkaebiSheet });
const ghost = (scale: number, headY: number, soul: number, glow?: number): MonsterAsset => ({ scale, headY, soul, glow, draw: drawWraithSheet });

export const MONSTER_SHEETS: Record<MonsterType, MonsterAsset> = {
  boar: beast(0.92, 75, 0xe0b890), dhole: beast(0.92, 72, 0xffb47a), bandit: brute(0.98, 104, 0xe8c8a0),
  wraith: ghost(0.9, 112, 0x8cc8ff), dokkaebi: brute(1.3, 128, 0x8ff0d0), banditChief: brute(1.16, 117, 0xffb890),
  centipede: beast(1, 61, 0xa8e860), mountainGhost: brute(1.2, 118, 0x9fd8b0), shade: ghost(0.92, 117, 0xb8a8ff),
  fiend: beast(1.12, 93, 0xc090ff), demon: brute(1.22, 131, 0xff8a7a), tigerling: beast(1.16, 88, 0xffc070),
  specter: ghost(0.94, 111, 0xff9a8a), rakshasa: brute(1.24, 133, 0xff7a5a), guardian: brute(1.3, 134, 0xf0d890),
  madBeast: beast(1.6, 120, 0xff8a4a, 0xff6a2a), wraithElder: ghost(1.35, 151, 0x9ad0ff, 0x5aa8ff), miasmaGhost: brute(1.6, 162, 0xa8f060, 0x7ad83a),
  sangun: beast(1.75, 122, 0xffd890, 0xffa83a), rakshasaKing: brute(1.65, 161, 0xff7a4a, 0xff4a2a), wraithLord: ghost(1.55, 177, 0xc8a0ff, 0xa06aff), ruinGuardian: brute(1.8, 161, 0xffe0a0, 0xffc84a),
};
