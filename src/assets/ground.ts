import type { PlaceId } from '../data/town';
import atlas from './atlas.json';
import { GROUND_CHUNK, groundChunkKey, groundChunkUrl } from './manifest/environment';

export interface GroundChunk {
  key: string;
  url: string;
  x: number;
  y: number;
}
const CHUNKS = atlas.ground as Partial<Record<PlaceId, string[]>>;

/** 사냥터의 지면 조각. 배경색뿐인 조각은 파일이 없으므로 빠져 있다. 새 사냥터에 그림이 없으면 비어 있다. */
export function groundChunks(zone: PlaceId): GroundChunk[] {
  const { x, y, width, height } = GROUND_CHUNK;
  return (CHUNKS[zone] ?? []).map((name) => {
    const [col, row] = name.split('_').map(Number);
    return { key: groundChunkKey(zone, name), url: groundChunkUrl(zone, name), x: x + col * width, y: y + row * height };
  });
}

/** 가장 넓은 화면에서 주인공으로부터 화면 끝까지의 거리 */
export const VIEW_REACH = { x: 960, y: 560 };

/** 중심에서 가로세로로 reach 안에 걸치는 조각인지 */
export function chunkNear(c: GroundChunk, at: { x: number; y: number }, reach: { x: number; y: number }): boolean {
  const { width, height } = GROUND_CHUNK;
  return Math.max(c.x - at.x, at.x - c.x - width) < reach.x && Math.max(c.y - at.y, at.y - c.y - height) < reach.y;
}
