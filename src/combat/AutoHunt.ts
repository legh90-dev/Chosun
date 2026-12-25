import type { Player } from '../characters/Player';
import { AUTO_HUNT_DEFAULTS, RETREAT, type AutoHuntConfig } from '../data/autoHunt';
import { PLAYER } from '../data/player';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { FlowField } from '../systems/FlowField';
import { dirTo, dist, type Vec2 } from '../systems/math';

export type AutoHuntState = 'off' | 'search' | 'chase' | 'attack' | 'patrol' | 'return' | 'retreat';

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
/** 포기한 보스라도 이만큼 다가오면 상대한다 */
const GIVEN_UP_RANGE = 2.5;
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
  private path: FlowField;
  /** 물러나고 있는 보스 */
  private danger: Monster | null = null;
  private dangerTime = 0;
  /** 보스마다 물러난 횟수. 자동사냥을 껐다 켜도 기억한다 */
  private readonly retreats = new WeakMap<Monster, number>();
  private stuckTime = 0;
  private stuckFrom: Vec2 = { ...STOP };
  /** 대상을 쏘기 시작했거나 마지막으로 맞힌 뒤 지난 시간 */
  private missTime = 0;
  private lastHit = -1;
  /** 길이 막혀 잠시 제외한 몬스터와 남은 시간 */
  private readonly skipped = new Map<Monster, number>();

  /** 지금 사냥하러 가는 자리인지. 꺼져 있거나 범위를 지키지 않으면 어디든 해당한다 */
  covers(p: Vec2): boolean {
    return !this.anchor || !this.config.returnToAnchor || dist(p, this.anchor) <= this.config.huntingRadius - 1;
  }

  constructor(
    private map: CollisionMap,
    /** 주인공에게서 잰 거리장. 걸어갈 수 있는 곳인지 판단한다 */
    private reach: FlowField,
    private readonly rand: () => number,
    /** 기본 공격이 그 적에게 닿는 거리. 직업마다 다르다 */
    private readonly reachOf: (m: Monster) => number = () => PLAYER.attackRange,
  ) {
    this.path = new FlowField(map);
  }

  /** 사냥터를 옮긴다. 켜져 있었다면 도착한 자리를 새 기준점으로 삼아 이어 간다. */
  changeField(map: CollisionMap, reach: FlowField, at: Vec2): void {
    const wasOn = this.enabled;
    this.stop();
    this.map = map;
    this.reach = reach;
    this.path = new FlowField(map);
    if (wasOn) this.start(at);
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
    this.danger = null;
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

    if (this.checkDanger(dt, player, monsters)) {
      this.target = null;
      return manualMove ? STOP : this.runAway(dt, pos);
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

  /** 보스와 싸우다 HP가 바닥나면 물러난다. 충분히 회복했거나, 보스가 사라졌거나, 너무 오래 걸리면 끝낸다. */
  private checkDanger(dt: number, player: Player, monsters: readonly Monster[]): boolean {
    const hp = player.hp / player.maxHp;
    if (this.danger) {
      this.dangerTime += dt;
      const over = !this.danger.alive || !monsters.includes(this.danger) || hp >= RETREAT.until || this.dangerTime > RETREAT.maxSec || !this.config.bossRetreat;
      if (!over) return true;
      this.danger = null;
      this.enter('search', player.pos);
      return false;
    }
    if (!this.config.bossRetreat || hp >= RETREAT.below) return false;
    const boss = monsters.find((m) => m.alive && m.def.rank !== 'normal' && dist(m.pos, player.pos) <= RETREAT.within);
    // 이미 여러 번 물러난 보스가 쫓아오면 계속 도망만 다니지 않고 맞선다.
    if (!boss || (this.retreats.get(boss) ?? 0) >= RETREAT.giveUpAfter) return false;
    this.danger = boss;
    this.dangerTime = 0;
    this.retreats.set(boss, (this.retreats.get(boss) ?? 0) + 1);
    this.enter('retreat', player.pos);
    return true;
  }

  /** 보스에게서 멀어지는 열린 자리를 골라 달린다. */
  private runAway(dt: number, pos: Vec2): Vec2 {
    const threat = this.danger!.pos;
    if (!this.patrolGoal || dist(pos, this.patrolGoal) <= ARRIVE || this.isStuck(dt, pos)) {
      this.resetStuck(pos);
      let best = -Infinity;
      this.patrolGoal = null;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        for (const r of [3, 6]) {
          const goal = { x: Math.floor(pos.x + Math.cos(a) * r) + 0.5, y: Math.floor(pos.y + Math.sin(a) * r) + 0.5 };
          if (this.outOfRange(goal)) continue;
          if (!this.map.isOpen(Math.floor(goal.x), Math.floor(goal.y)) || !this.corridorClear(pos, goal, PLAYER.radius, 'walk')) continue;
          // 다음에 갈 길이 막힌 구석은 피한다.
          const exits = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => this.map.isOpen(Math.floor(goal.x) + dx, Math.floor(goal.y) + dy)).length;
          const score = dist(goal, threat) + exits * 0.6;
          if (score > best) {
            best = score;
            this.patrolGoal = goal;
          }
        }
      }
    }
    return this.patrolGoal ? dirTo(pos, this.patrolGoal) : STOP;
  }

  /** 물러날 때도 사냥 범위는 벗어나지 않는다 */
  private outOfRange(p: Vec2): boolean {
    return this.config.returnToAnchor && this.anchor !== null && dist(p, this.anchor) > this.config.huntingRadius - 1;
  }

  /** 먼저 노릴 보스. 여러 번 물러난 보스는 피한다 */
  private isPriority(m: Monster): boolean {
    return this.config.bossPriority && m.def.rank !== 'normal' && !this.givenUp(m);
  }

  /** 이 보스는 더 노리지 않는다. */
  giveUp(m: Monster): void {
    this.retreats.set(m, RETREAT.giveUpAfter);
  }

  private givenUp(m: Monster): boolean {
    return this.config.bossRetreat && (this.retreats.get(m) ?? 0) >= RETREAT.giveUpAfter;
  }

  canShoot(from: Vec2, m: Monster): boolean {
    return dist(from, m.pos) <= this.reachOf(m) && this.corridorClear(from, m.pos, SHOT_MARGIN, 'shot');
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
    const boss = monsters.find((m) => this.isPriority(m) && this.isCandidate(from, m));
    if (boss) return boss;
    for (const m of monsters) {
      // 포기한 보스는 코앞까지 쫓아왔을 때만 상대한다.
      if (this.givenUp(m) && dist(from, m.pos) > Math.max(this.reachOf(m), GIVEN_UP_RANGE)) continue;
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
