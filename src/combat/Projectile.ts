import type { CollisionMap } from '../systems/CollisionMap';
import { segmentDistance, type Vec2 } from '../systems/math';

export type ProjectileKind = 'arrow' | 'piercingArrow' | 'ghostFire';

export interface ProjectileInit {
  kind: ProjectileKind;
  pos: Vec2;
  dir: Vec2;
  speed: number;
  range: number;
  radius: number;
  attack: number;
  pierce: boolean;
}

interface Target {
  pos: Vec2;
  radius: number;
  alive: boolean;
}

export class Projectile {
  readonly kind: ProjectileKind;
  readonly pos: Vec2;
  readonly dir: Vec2;
  readonly attack: number;
  readonly pierce: boolean;
  alive = true;
  private readonly speed: number;
  private readonly radius: number;
  private remaining: number;
  /** 관통 화살이 같은 적을 두 번 때리지 않게 기록한다 */
  private readonly alreadyHit = new Set<Target>();

  constructor(init: ProjectileInit) {
    this.kind = init.kind;
    this.pos = { ...init.pos };
    this.dir = { ...init.dir };
    this.speed = init.speed;
    this.remaining = init.range;
    this.radius = init.radius;
    this.attack = init.attack;
    this.pierce = init.pierce;
  }

  /**
   * 이동 구간 전체를 선분으로 검사하므로 프레임이 낮아도 적을 건너뛰지 않는다.
   * 이번 스텝에 맞은 대상을 가까운 순서로 돌려준다.
   */
  update<T extends Target>(dt: number, map: CollisionMap, targets: readonly T[]): T[] {
    const from = { ...this.pos };
    let step = Math.min(this.speed * dt, this.remaining);
    let stopped = step >= this.remaining;
    this.remaining -= step;

    for (let d = 0.1; d < step + 0.1; d += 0.1) {
      const along = Math.min(d, step);
      if (map.pointBlocked({ x: from.x + this.dir.x * along, y: from.y + this.dir.y * along }, 'shot')) {
        step = along;
        stopped = true;
        break;
      }
    }
    const to = { x: from.x + this.dir.x * step, y: from.y + this.dir.y * step };

    let hits = targets
      .filter((t) => t.alive && !this.alreadyHit.has(t))
      .map((target) => ({ target, ...segmentDistance(from, to, target.pos) }))
      .filter((h) => h.d <= h.target.radius + this.radius)
      .sort((a, b) => a.t - b.t);

    if (hits.length > 0 && !this.pierce) {
      hits = hits.slice(0, 1);
      stopped = true;
    }
    for (const h of hits) this.alreadyHit.add(h.target);

    this.pos.x = to.x;
    this.pos.y = to.y;
    if (stopped) this.alive = false;
    return hits.map((h) => h.target);
  }
}
