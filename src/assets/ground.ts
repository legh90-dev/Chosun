import { toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';
import atlas from './atlas.json';
import { GROUND_CHUNK, groundChunkKey, groundChunkUrl } from './manifest/environment';

export interface GroundChunk {
  key: string;
  url: string;
  x: number;
  y: number;
  /** 게임을 시작할 때 화면에 걸리는 조각인지 */
  essential: boolean;
}

/** 시작 화면에 보일 수 있는 범위(주인공에서 가로세로 거리, 가장 넓은 화면 비율 기준) */
const VIEW = { x: 900, y: 520 };

/** 지면 조각 전체를 주인공에게 가까운 순서로 돌려준다. */
export function groundChunks(start: Vec2): GroundChunk[] {
  const { x: left, y: top, width, height, columns, rows } = GROUND_CHUNK;
  const p = toScreen(start);
  const list: (GroundChunk & { distance: number })[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      if (!atlas.ground.includes(`${col}_${row}`)) continue; // 배경색뿐인 조각
      const x = left + col * width;
      const y = top + row * height;
      const dx = Math.max(x - p.x, 0, p.x - x - width);
      const dy = Math.max(y - p.y, 0, p.y - y - height);
      list.push({ key: groundChunkKey(col, row), url: groundChunkUrl(col, row), x, y, essential: dx < VIEW.x && dy < VIEW.y, distance: Math.hypot(dx, dy) });
    }
  }
  return list.sort((a, b) => a.distance - b.distance);
}
