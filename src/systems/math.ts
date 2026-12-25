export interface Vec2 {
  x: number;
  y: number;
}

export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** a에서 b를 향하는 단위 벡터. 같은 위치면 (0, 0). */
export function dirTo(a: Vec2, b: Vec2): Vec2 {
  return normalize({ x: b.x - a.x, y: b.y - a.y });
}

export function normalize(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  return len < 1e-6 ? { x: 0, y: 0 } : { x: v.x / len, y: v.y / len };
}

/** 선분 ab와 점 p 사이의 최단 거리와, 선분 위 위치(0~1). */
export function segmentDistance(a: Vec2, b: Vec2, p: Vec2): { d: number; t: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  const raw = lenSq < 1e-9 ? 0 : ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq;
  const t = Math.min(1, Math.max(0, raw));
  return { d: Math.hypot(a.x + abx * t - p.x, a.y + aby * t - p.y), t };
}

/** 시드 고정 난수(mulberry32). 맵 생성과 테스트가 항상 같은 결과를 내게 한다. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** roll(0~1)이 가리키는 항목을 비중대로 고른다. list는 비어 있지 않아야 한다. */
export function pickWeighted<T extends { weight: number }>(list: readonly T[], roll: number): T {
  let left = roll * list.reduce((n, i) => n + i.weight, 0);
  return list.find((i) => (left -= i.weight) < 0) ?? list[list.length - 1];
}
