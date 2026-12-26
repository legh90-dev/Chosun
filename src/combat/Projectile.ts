import type { Cast } from './SkillSystem';
import type { Ailments, ShotLook } from '../data/monsters';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { segmentDistance, type Vec2 } from '../systems/math';

export type ProjectileKind = 'arrow' | 'piercingArrow' | 'swordOrb' | ShotLook;

export interface ProjectileInit {
  kind: ProjectileKind;
  pos: Vec2;
  dir: Vec2;
  speed: number;
  range: number;
  radius: number;
  attack: number;
  pierce: boolean;
  /** 관통할 수 있는 대상 수. 없으면 제한이 없다 */
  maxTargets?: number;
  /** 있으면 speed의 0.3배로 나가 초마다 이만큼 빨라지며 speed에 이른다 */
  accel?: number;
  /** 무공의 숙련도 단계(0~5). 그림에만 쓴다 */
  tier?: number;
  /** 무공으로 쏜 화살이면 그 기록 */
  cast?: Cast;
  /** 몬스터가 쏘았으면 그 몬스터와, 맞으면 걸리는 상태 */
  source?: Monster;
  ailments?: Ailments;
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
  readonly cast?: Cast;
  readonly source?: Monster;
  readonly ailments?: Ailments;
  alive = true;
  private readonly maxTargets: number;
  readonly tier: number;
  private speed: number;
  private readonly topSpeed: number;
  private readonly accel: number;
  private readonly radius: number;
  private remaining: number;
  /** 관통 화살이 같은 적을 두 번 때리지 않게 기록한다 */
  private readonly alreadyHit = new Set<Target>();

  constructor(init: ProjectileInit) {
    this.kind = init.kind;
    this.pos = { ...init.pos };
    this.dir = { ...init.dir };
    this.topSpeed = init.speed;
    this.accel = init.accel ?? 0;
    this.speed = this.accel > 0 ? init.speed * 0.3 : init.speed;
    this.tier = init.tier ?? 0;
    this.remaining = init.range;
    this.radius = init.radius;
    this.attack = init.attack;
    this.pierce = init.pierce;
    this.maxTargets = init.pierce ? (init.maxTargets ?? Infinity) : 1;
    this.cast = init.cast;
    this.source = init.source;
    this.ailments = init.ailments;
  }

  /**
   * 이동 구간 전체를 선분으로 검사하므로 프레임이 낮아도 적을 건너뛰지 않는다.
   * 이번 스텝에 맞은 대상을 가까운 순서로 돌려준다.
   */
  update<T extends Target>(dt: number, map: CollisionMap, targets: readonly T[]): T[] {
    if (this.accel > 0) this.speed = Math.min(this.topSpeed, this.speed + this.accel * dt);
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

    const left = this.maxTargets - this.alreadyHit.size;
    if (hits.length >= left) {
      hits = hits.slice(0, left);
      stopped = true;
    }
    for (const h of hits) this.alreadyHit.add(h.target);

    this.pos.x = to.x;
    this.pos.y = to.y;
    if (stopped) this.alive = false;
    return hits.map((h) => h.target);
  }
}
