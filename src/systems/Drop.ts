import type { MonsterType } from '../data/monsters';
import { dirTo, dist, type Vec2 } from './math';

export type DropKind = 'exp' | 'gold' | 'item';

const POP_TIME = 0.55;
const PICKUP_RADIUS = 0.45;

/** 몬스터가 떨어뜨린 경험치/골드. 잠시 튀어 올랐다가 주인공에게 빨려 들어간다. */
export class Drop {
  readonly pos: Vec2;
  age = 0;
  collected = false;
  private speed = 3;

  constructor(
    readonly kind: DropKind,
    readonly amount: number,
    from: Vec2,
    private readonly scatter: Vec2,
    /** kind가 item일 때의 아이템 */
    readonly itemId = '',
    /** 떨어뜨린 몬스터 */
    readonly source: MonsterType | null = null,
    /** 온라인에서 어느 처치의 몇 번째 전리품인지 */
    readonly ref: readonly [no: number, index: number] | null = null,
  ) {
    this.pos = { ...from };
  }

  /** 튀어 오르는 연출용 높이(0~1) */
  get height(): number {
    return this.age < POP_TIME ? Math.sin((this.age / POP_TIME) * Math.PI) : 0;
  }

  /** collector가 null이면(사망 중, 가방이 가득 참) 제자리에서 기다린다. */
  update(dt: number, collector: Vec2 | null): void {
    this.age += dt;
    if (this.age < POP_TIME) {
      this.pos.x += (this.scatter.x * dt) / POP_TIME;
      this.pos.y += (this.scatter.y * dt) / POP_TIME;
      return;
    }
    if (!collector) return;
    this.speed += 22 * dt;
    const step = this.speed * dt;
    if (dist(this.pos, collector) <= PICKUP_RADIUS + step) {
      this.collected = true;
      return;
    }
    const d = dirTo(this.pos, collector);
    this.pos.x += d.x * step;
    this.pos.y += d.y * step;
  }
}
