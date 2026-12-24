import type { Vec2 } from './math';

/** 타일 하나를 차지하는 장애물. 물은 box, 나무/바위는 타일 중앙의 circle. */
export interface Solid {
  shape: 'box' | 'circle';
  /** circle일 때의 반지름(타일 단위) */
  r: number;
  blocksShots: boolean;
}

const OUT_OF_BOUNDS: Solid = { shape: 'box', r: 0.5, blocksShots: true };

export class CollisionMap {
  private readonly solids: (Solid | null)[];

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.solids = new Array<Solid | null>(width * height).fill(null);
  }

  set(tx: number, ty: number, solid: Solid | null): void {
    this.solids[ty * this.width + tx] = solid;
  }

  get(tx: number, ty: number): Solid | null {
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return OUT_OF_BOUNDS;
    return this.solids[ty * this.width + tx];
  }

  /** 장애물이 없는 타일인지 */
  isOpen(tx: number, ty: number): boolean {
    return this.get(tx, ty) === null;
  }

  /** 원형 몸체를 장애물 밖으로 밀어낸다. 벽을 따라 자연스럽게 미끄러진다. */
  resolve(pos: Vec2, radius: number): void {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      const cx = Math.floor(pos.x);
      const cy = Math.floor(pos.y);
      for (let ty = cy - 1; ty <= cy + 1; ty++) {
        for (let tx = cx - 1; tx <= cx + 1; tx++) {
          const solid = this.get(tx, ty);
          if (solid && pushOut(pos, radius, tx, ty, solid)) moved = true;
        }
      }
      if (!moved) return;
    }
  }

  pointBlocked(p: Vec2, mode: 'walk' | 'shot'): boolean {
    const tx = Math.floor(p.x);
    const ty = Math.floor(p.y);
    const solid = this.get(tx, ty);
    if (!solid || (mode === 'shot' && !solid.blocksShots)) return false;
    return solid.shape === 'box' || Math.hypot(p.x - tx - 0.5, p.y - ty - 0.5) < solid.r;
  }

  /** a에서 b까지 직선이 막히지 않았는지 */
  lineClear(a: Vec2, b: Vec2, mode: 'walk' | 'shot'): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.15);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.pointBlocked({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, mode)) return false;
    }
    return true;
  }
}

function pushOut(pos: Vec2, radius: number, tx: number, ty: number, solid: Solid): boolean {
  const cx = tx + 0.5;
  const cy = ty + 0.5;
  const isBox = solid.shape === 'box';
  const nearX = isBox ? Math.min(tx + 1, Math.max(tx, pos.x)) : cx;
  const nearY = isBox ? Math.min(ty + 1, Math.max(ty, pos.y)) : cy;
  const minDist = isBox ? radius : radius + solid.r;
  const dx = pos.x - nearX;
  const dy = pos.y - nearY;
  const d = Math.hypot(dx, dy);
  if (d >= minDist - 1e-6) return false;
  if (d > 1e-6) {
    pos.x = nearX + (dx / d) * minDist;
    pos.y = nearY + (dy / d) * minDist;
    return true;
  }
  // 중심이 장애물 안에 완전히 들어간 경우: 가장 가까운 변으로 내보낸다.
  const ox = pos.x - cx;
  const oy = pos.y - cy;
  const half = (isBox ? 0.5 : solid.r) + radius;
  if (Math.abs(ox) >= Math.abs(oy)) pos.x = cx + (ox < 0 ? -half : half);
  else pos.y = cy + (oy < 0 ? -half : half);
  return true;
}
