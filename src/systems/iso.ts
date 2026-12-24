import { normalize, type Vec2 } from './math';

/**
 * 좌표계
 * - 지면 좌표(ground): 타일 단위의 평면 좌표. 이동, 충돌, 사거리 등 모든 게임 로직이 사용한다.
 * - 화면 좌표(screen): 2:1 쿼터뷰로 투영한 픽셀 좌표. 렌더링에서만 사용한다.
 */
export const TILE_W = 96;
export const TILE_H = 48;

export function toScreen(g: Vec2): Vec2 {
  return { x: (g.x - g.y) * (TILE_W / 2), y: (g.x + g.y) * (TILE_H / 2) };
}

export function toGround(s: Vec2): Vec2 {
  const a = s.x / (TILE_W / 2);
  const b = s.y / (TILE_H / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** 0=동, 1=남동, 2=남, 3=남서, 4=서, 5=북서, 6=북, 7=북동 (화면 기준) */
export type Dir8 = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

function vecToDir8(x: number, y: number): Dir8 {
  return ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8) as Dir8;
}

/** 화면 기준 입력(조이스틱/키보드)을 8방향으로 스냅해 지면 방향 단위 벡터로 바꾼다. */
export function screenInputToGround8(input: Vec2): Vec2 {
  if (Math.hypot(input.x, input.y) < 1e-6) return { x: 0, y: 0 };
  const angle = vecToDir8(input.x, input.y) * (Math.PI / 4);
  const sx = Math.cos(angle);
  const sy = Math.sin(angle);
  return normalize({ x: sx + sy, y: sy - sx });
}

/** 지면 방향 벡터가 화면에서 어느 8방향으로 보이는지. */
export function groundToDir8(g: Vec2): Dir8 {
  return vecToDir8(g.x - g.y, g.x + g.y);
}
