import type { CollisionMap } from './CollisionMap';
import type { Vec2 } from './math';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** 주인공 위치를 기준으로 한 거리장. 몬스터가 나무와 개울을 돌아서 추격할 때 쓴다. */
export class FlowField {
  private readonly cost: Float64Array;
  private readonly queue: Int32Array;
  private targetTile = -1;

  constructor(private readonly map: CollisionMap) {
    this.cost = new Float64Array(map.width * map.height).fill(Infinity);
    this.queue = new Int32Array(map.width * map.height);
  }

  /** 목표가 다른 타일로 옮겨졌을 때만 다시 계산한다. */
  update(target: Vec2): void {
    const { width } = this.map;
    const start = Math.floor(target.y) * width + Math.floor(target.x);
    if (start === this.targetTile) return;
    this.targetTile = start;
    this.cost.fill(Infinity);
    this.cost[start] = 0;
    const { queue } = this;
    queue[0] = start;
    for (let head = 0, tail = 1; head < tail; head++) {
      const i = queue[head];
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of SIDES) {
        if (!this.map.isOpen(x + dx, y + dy)) continue;
        const n = i + dx + dy * width;
        if (this.cost[n] !== Infinity) continue;
        this.cost[n] = this.cost[i] + 1;
        queue[tail++] = n;
      }
    }
  }

  distanceAt(tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return Infinity;
    return this.cost[ty * this.map.width + tx];
  }

  /** from에서 목표 쪽으로 가기 위해 향해야 할 다음 타일의 중심. 길이 없으면 null. */
  next(from: Vec2): Vec2 | null {
    const cx = Math.floor(from.x);
    const cy = Math.floor(from.y);
    let best = this.distanceAt(cx, cy);
    let result: Vec2 | null = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        // 대각선은 양옆이 모두 열려 있을 때만 허용해 모서리에 끼지 않게 한다.
        if (dx !== 0 && dy !== 0 && !(this.map.isOpen(cx + dx, cy) && this.map.isOpen(cx, cy + dy))) continue;
        const c = this.distanceAt(cx + dx, cy + dy);
        if (c < best) {
          best = c;
          result = { x: cx + dx + 0.5, y: cy + dy + 0.5 };
        }
      }
    }
    return result;
  }
}
