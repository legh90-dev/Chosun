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
const bird = beast;
const serpent = beast;

export const MONSTER_SHEETS: Record<MonsterType, MonsterAsset> = {
  rabbit: beast(0.78, 56, 0xf0dcc0), rat: beast(0.74, 53, 0xc8b8a8), pig: beast(0.92, 66, 0xffc8b8), goat: beast(0.92, 66, 0xf4ecd8),
  blackGoat: beast(1.75, 126, 0xb8a8ff, 0xffa03a), dhole: beast(0.92, 66, 0xffb47a), boar: beast(0.98, 71, 0xe0b890), ram: beast(1, 72, 0xe8c89a),
  horse: beast(1.24, 89, 0xe8a070), bull: beast(1.24, 89, 0xf0b870), madBeast: beast(1.6, 115, 0xff8a4a, 0xff6a2a), bullKing: beast(2.1, 151, 0xffb080, 0xff6a1a),
  fox: beast(0.9, 65, 0xffb070), wildcat: beast(0.9, 65, 0xd8c090), lynx: beast(1.02, 73, 0xece0c8), leopard: beast(1.1, 79, 0xffd080),
  leopardLord: beast(1.95, 140, 0xc0f4f0, 0x4ae0d0), wolf: beast(1.06, 76, 0xb8c8e0), panther: beast(1.12, 81, 0xa0b0e0), bear: beast(1.36, 98, 0xd0a070),
  tigerling: beast(1.2, 86, 0xffc070), whiteTiger: beast(1.24, 89, 0xe4f0ff), alphaWolf: beast(1.7, 122, 0xa8b8f0, 0x6a80ff),
  sangun: beast(1.95, 140, 0xffd890, 0xffa83a), centipede: beast(1.06, 76, 0xa8e860), gumiho: beast(1.08, 78, 0xffc0dc), elderFox: beast(1.7, 122, 0xffd880, 0xff8a3a),
  fiend: beast(1.12, 81, 0xc090ff),
  hen: bird(0.84, 57, 0xf0c090), fightingCock: bird(1.5, 102, 0xffb060, 0xff7a2a), eagle: bird(1.1, 75, 0xe8d0a8), eagleKing: bird(1.75, 119, 0xffd880, 0xffb83a),
  bandit: brute(0.98, 102, 0xe8c8a0), thief: brute(0.96, 100, 0xc8d8b8), banditArcher: brute(0.96, 100, 0xe8d0a0), thiefAssassin: brute(0.96, 100, 0xd8a0c0),
  campGuard: brute(1.04, 108, 0xf0c090), banditChief: brute(1.3, 135, 0xffb890, 0xff8a4a), banditKing: brute(1.7, 177, 0xffe0a0, 0xffc03a),
  wakoSoldier: brute(0.98, 102, 0xc8d0f0), wakoArcher: brute(0.96, 100, 0xf0b0a8), ninja: brute(0.95, 99, 0xa8c0ff), armedAssassin: brute(0.97, 101, 0xffb0c0),
  wakoMonk: brute(1, 104, 0xffd8a0), samurai: brute(1.06, 110, 0xffb0a0), wakoCaptain: brute(1.45, 151, 0xb0c8ff, 0x5a86ff),
  wakoWarlord: brute(1.8, 187, 0xffa890, 0xff3a2a), nightThief: brute(0.98, 102, 0xb0f0ff), tombGuard: brute(1.18, 123, 0xa8f0d0),
  ruinGuardian: brute(1.85, 192, 0xffe0a0, 0xffc84a), mountainGhost: brute(1.2, 125, 0x9fd8b0), miasmaGhost: brute(1.6, 166, 0xa8f060, 0x7ad83a),
  dokkaebi: brute(1.3, 135, 0x8ff0d0), demon: brute(1.22, 127, 0xff8a7a), dueoksini: brute(1.5, 156, 0xffa880), dokkaebiKing: brute(2, 208, 0x90f0ff, 0x3ad0ff),
  rakshasa: brute(1.24, 129, 0xff7a5a), guardian: brute(1.3, 135, 0xf0d890), rakshasaKing: brute(1.65, 172, 0xff7a4a, 0xff4a2a),
  wraith: ghost(0.9, 106, 0x8cc8ff), eggGhost: ghost(0.95, 112, 0xfff0d8), maidenGhost: ghost(0.92, 109, 0xffa8c8), wraithElder: ghost(1.35, 159, 0x9ad0ff, 0x5aa8ff),
  shade: ghost(0.92, 109, 0xa0e8f0), tigerSlave: ghost(0.96, 113, 0xffd080), geuseundae: ghost(1.2, 142, 0xb080ff), darkling: ghost(0.98, 116, 0xd8a0ff),
  specter: ghost(0.94, 111, 0xff9a8a), reaper: ghost(1, 118, 0xb0ccff), wraithLord: ghost(1.75, 206, 0xc8a0ff, 0xa06aff),
  imugi: serpent(1.9, 198, 0xa0ffd0, 0x3ae0a0),
};
