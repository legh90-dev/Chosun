import type { Player } from '../characters/Player';
import { AUTO_HUNT_DEFAULTS, type AutoHuntConfig } from '../data/autoHunt';
import { PLAYER } from '../data/player';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { FlowField } from '../systems/FlowField';
import { dirTo, dist, type Vec2 } from '../systems/math';

export type AutoHuntState = 'off' | 'search' | 'chase' | 'attack' | 'patrol' | 'return';

const STOP: Vec2 = { x: 0, y: 0 };
/** 기준점에 이만큼 가까워지면 복귀가 끝난 것으로 본다 */
const ARRIVE = 0.5;
/** 새 후보가 이만큼 더 가까울 때만 대상을 바꿔, 두 적 사이에서 갈팡질팡하지 않게 한다 */
const SWITCH_MARGIN = 1;
/** 이 시간 동안 STUCK_MOVE도 못 움직이면 막힌 것으로 본다 */
const STUCK_TIME = 1.2;
const STUCK_MOVE = 0.4;
const SKIP_TIME = 4;
/** 이 시간 동안 쏴도 한 발도 맞지 않으면 다른 대상을 찾는다 */
const MISS_TIME = 5;
/** 사격선 양옆의 여유. 모서리를 스치는 자리에서 막히는 화살을 계속 쏘지 않게 한다 */
const SHOT_MARGIN = 0.12;

/** 자동사냥. 상태를 정하고 이동 방향과 쏠 대상을 내놓는다. 실제 이동과 공격은 World가 처리한다. */
export class AutoHunt {
  readonly config: AutoHuntConfig = { ...AUTO_HUNT_DEFAULTS };
  state: AutoHuntState = 'off';
  /** 자동사냥을 켠 자리(월드 좌표) */
  anchor: Vec2 | null = null;
  target: Monster | null = null;

  private patrolGoal: Vec2 | null = null;
  private readonly path: FlowField;
  private stuckTime = 0;
  private stuckFrom: Vec2 = { ...STOP };
  /** 대상을 쏘기 시작했거나 마지막으로 맞힌 뒤 지난 시간 */
  private missTime = 0;
  private lastHit = -1;
  /** 길이 막혀 잠시 제외한 몬스터와 남은 시간 */
  private readonly skipped = new Map<Monster, number>();

  constructor(
    private readonly map: CollisionMap,
    /** 주인공에게서 잰 거리장. 걸어갈 수 있는 곳인지 판단한다 */
    private readonly reach: FlowField,
    private readonly rand: () => number,
  ) {
    this.path = new FlowField(map);
  }

  get enabled(): boolean {
    return this.state !== 'off';
  }

  start(at: Vec2): void {
    this.anchor = { ...at };
    this.enter('search', at);
  }

  stop(): void {
    this.anchor = null;
    this.target = null;
    this.state = 'off';
    this.skipped.clear();
  }

  /** manualMove: 플레이어가 직접 움직이는 중이면 이동은 맡기고 대상 선택과 공격만 한다. */
  update(dt: number, player: Player, monsters: readonly Monster[], manualMove: boolean): Vec2 {
    if (!this.anchor) return STOP;
    const { pos } = player;
    for (const [m, left] of this.skipped) {
      if (left > dt) this.skipped.set(m, left - dt);
      else this.skipped.delete(m);
    }

    if (this.config.returnToAnchor && dist(pos, this.anchor) > this.config.huntingRadius) {
      if (this.state !== 'return') this.enter('return', pos);
    } else if (this.state === 'return' && (!this.config.returnToAnchor || dist(pos, this.anchor) <= ARRIVE)) {
      this.enter('search', pos);
    }
    if (this.state === 'return') {
      this.target = null;
      return manualMove ? STOP : this.walkTo(this.anchor, pos);
    }

    this.target = this.pickTarget(pos, monsters);
    if (this.target) {
      if (this.canShoot(pos, this.target)) {
        if (this.state !== 'attack' || this.target.hitSerial !== this.lastHit) {
          this.missTime = 0;
          this.lastHit = this.target.hitSerial;
        }
        this.enter('attack', pos);
        this.missTime += dt;
        if (this.missTime > MISS_TIME) this.skipTarget(pos);
        return STOP;
      }
      if (this.state !== 'chase') this.enter('chase', pos);
      if (manualMove) return STOP;
      if (this.isStuck(dt, pos)) {
        this.skipTarget(pos);
        return STOP;
      }
      return this.walkTo(this.target.pos, pos);
    }

    if (this.state !== 'patrol') this.enter('patrol', pos);
    if (manualMove) return STOP;
    if (!this.patrolGoal || !this.inRange(this.patrolGoal) || dist(pos, this.patrolGoal) <= ARRIVE || this.isStuck(dt, pos)) {
      this.patrolGoal = this.pickPatrolGoal();
      this.resetStuck(pos);
    }
    return this.patrolGoal ? this.walkTo(this.patrolGoal, pos) : STOP;
  }

  canShoot(from: Vec2, m: Monster): boolean {
    return dist(from, m.pos) <= PLAYER.attackRange && this.corridorClear(from, m.pos, SHOT_MARGIN, 'shot');
  }

  private inRange(p: Vec2): boolean {
    return dist(p, this.anchor!) <= this.config.huntingRadius;
  }

  private isCandidate(from: Vec2, m: Monster): boolean {
    return m.alive && this.inRange(m.pos) && !this.skipped.has(m) && (this.canShoot(from, m) || this.reachable(m.pos));
  }

  private pickTarget(from: Vec2, monsters: readonly Monster[]): Monster | null {
    let best: Monster | null = null;
    let bestDist = Infinity;
    for (const m of monsters) {
      const d = dist(from, m.pos);
      if (d < bestDist && this.isCandidate(from, m)) {
        best = m;
        bestDist = d;
      }
    }
    const current = this.target;
    if (best && current && this.isCandidate(from, current) && dist(from, current.pos) - bestDist < SWITCH_MARGIN) return current;
    return best;
  }

  /** 나무에 바짝 붙은 몬스터는 막힌 타일 위에 있을 수 있어 옆 타일까지 본다. */
  private reachable(p: Vec2): boolean {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.reach.distanceAt(x + dx, y + dy) < Infinity);
  }

  /** 범위 안에서 걸어갈 수 있는 빈 타일을 무작위로 고른다. */
  private pickPatrolGoal(): Vec2 | null {
    const { x, y } = this.anchor!;
    const r = this.config.huntingRadius;
    const between = (lo: number, hi: number) => Math.floor(lo + this.rand() * (hi - lo));
    for (let tries = 0; tries < 60; tries++) {
      const tx = between(Math.max(0, x - r), Math.min(this.map.width, x + r));
      const ty = between(Math.max(0, y - r), Math.min(this.map.height, y + r));
      const goal = { x: tx + 0.5, y: ty + 0.5 };
      if (this.map.isOpen(tx, ty) && this.reach.distanceAt(tx, ty) < Infinity && this.inRange(goal)) return goal;
    }
    return null;
  }

  /** 몸이 지나갈 폭이 비어 있으면 곧장, 아니면 장애물을 돌아가는 길을 따른다. */
  private walkTo(goal: Vec2, from: Vec2): Vec2 {
    if (this.corridorClear(from, goal, PLAYER.radius, 'walk')) return dirTo(from, goal);
    this.path.update(goal);
    return dirTo(from, this.path.next(from) ?? goal);
  }

  /** a에서 b까지, 양옆으로 half만큼의 폭이 비어 있는지 */
  private corridorClear(a: Vec2, b: Vec2, half: number, mode: 'walk' | 'shot'): boolean {
    const d = dirTo(a, b);
    return [0, -half, half].every((s) =>
      this.map.lineClear({ x: a.x - d.y * s, y: a.y + d.x * s }, { x: b.x - d.y * s, y: b.y + d.x * s }, mode),
    );
  }

  private skipTarget(pos: Vec2): void {
    if (this.target) this.skipped.set(this.target, SKIP_TIME);
    this.target = null;
    this.enter('search', pos);
  }

  private enter(state: AutoHuntState, pos: Vec2): void {
    if (state === this.state) return;
    this.state = state;
    this.patrolGoal = null;
    this.resetStuck(pos);
  }

  private isStuck(dt: number, pos: Vec2): boolean {
    this.stuckTime += dt;
    if (dist(pos, this.stuckFrom) > STUCK_MOVE) this.resetStuck(pos);
    return this.stuckTime > STUCK_TIME;
  }

  private resetStuck(pos: Vec2): void {
    this.stuckTime = 0;
    this.stuckFrom = { ...pos };
  }
}
