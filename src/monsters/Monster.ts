import type { Actor, ActorAnim } from '../characters/Actor';
import type { Player } from '../characters/Player';
import { Projectile } from '../combat/Projectile';
import { MONSTERS, type Ailments, type AttackMove, type MonsterDef, type MonsterType } from '../data/monsters';
import type { CollisionMap } from '../systems/CollisionMap';
import type { FlowField } from '../systems/FlowField';
import { dirTo, dist, type Vec2 } from '../systems/math';

export type MonsterState = 'idle' | 'chase' | 'windup' | 'dash' | 'return' | 'dead';

/** 몬스터가 판단에 필요로 하는 주변 정보와, 공격 결과를 알리는 통로 */
export interface MonsterContext {
  player: Player;
  map: CollisionMap;
  flow: FlowField;
  rand: () => number;
  hitPlayer(attack: number, by: Monster, ailments: Ailments): void;
  /** 범위 공격이 떨어진 순간 */
  areaStrike(m: Monster, radius: number): void;
  spawnProjectile(p: Projectile): void;
  /** 순간이동해 사라진 자리와 나타난 자리 */
  blinked(m: Monster, from: Vec2): void;
}

const DEATH_ANIM_TIME = 0.9;
/** 잇달아 치는 공격 사이의 시간(초) */
const COMBO_GAP = 0.2;
/** 숨은 몬스터가 모습을 드러내는 거리와, 맞은 뒤 드러나 있는 시간 */
const REVEAL_RANGE = 2.4;
const REVEAL_SEC = 1.2;

export class Monster implements Actor {
  readonly def: MonsterDef;
  readonly radius: number;
  readonly home: Vec2;
  pos: Vec2;
  facing: Vec2 = { x: 1, y: 1 };
  hp: number;
  state: MonsterState = 'idle';
  animSerial = 0;
  hitSerial = 0;

  private moving = false;
  /** 지금 준비 중이거나 다음에 할 공격 */
  move: AttackMove;
  private attacks = 0;
  private windupTimer = 0;
  private strikeTimer = 0;
  private cooldown = 0;
  private stagger = 0;
  private deathTimer = 0;
  private wanderTimer = 0;
  private returnTimer = 0;
  private wanderGoal: Vec2 | null = null;
  /** 이번 공격에서 앞으로 더 칠 횟수 */
  private combo = 0;
  private dashLeft = 0;
  private dashDir: Vec2 = { x: 0, y: 0 };
  private reveal = 0;
  /** 숨어서 다가오는 중인지. 화면에서만 흐려지고 공격은 그대로 받는다 */
  hidden = false;

  constructor(
    readonly type: MonsterType,
    home: Vec2,
  ) {
    this.def = MONSTERS[type];
    this.move = this.def.basic;
    this.radius = this.def.radius;
    this.hp = this.def.maxHp;
    this.home = { ...home };
    this.pos = { ...home };
    // 처음에 모두 같은 쪽을 보지 않게 위치에 따라 방향을 달리한다.
    const angle = home.x * 7 + home.y * 3;
    this.facing = { x: Math.cos(angle), y: Math.sin(angle) };
  }

  get maxHp(): number {
    return this.def.maxHp;
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  /** 사망 애니메이션까지 끝나 제거해도 되는 상태 */
  get finished(): boolean {
    return this.state === 'dead' && this.deathTimer >= DEATH_ANIM_TIME;
  }

  /** 주인공이 멀리 있는 동안 멈춰 두어도 되는 상태 */
  get resting(): boolean {
    return this.state === 'idle';
  }

  /** 예비 동작이 끝난 정도(0~1). 준비 중이 아니면 0 */
  get windupProgress(): number {
    return this.state === 'windup' ? 1 - Math.max(0, this.windupTimer) / this.move.windup : 0;
  }

  get enraged(): boolean {
    const { enrage } = this.def;
    return enrage !== undefined && this.hp < this.maxHp * enrage.below;
  }

  get anim(): ActorAnim {
    if (this.state === 'dead') return 'death';
    if (this.state === 'windup') return 'windup';
    if (this.state === 'dash') return 'strike';
    if (this.strikeTimer > 0) return 'strike';
    if (this.stagger > 0) return 'hit';
    return this.moving ? 'walk' : 'idle';
  }

  update(dt: number, ctx: MonsterContext): void {
    this.moving = false;
    if (this.state === 'dead') {
      this.deathTimer += dt;
      return;
    }
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.strikeTimer = Math.max(0, this.strikeTimer - dt);
    this.stagger = Math.max(0, this.stagger - dt);
    this.reveal = Math.max(0, this.reveal - dt);
    this.hidden = this.def.stealth === true && this.state === 'chase' && this.reveal <= 0 && dist(this.pos, ctx.player.pos) > REVEAL_RANGE;

    switch (this.state) {
      case 'idle':
        this.updateIdle(dt, ctx);
        break;
      case 'chase':
        this.updateChase(dt, ctx);
        break;
      case 'windup':
        this.updateWindup(dt, ctx);
        break;
      case 'dash':
        this.updateDash(dt, ctx);
        break;
      case 'return':
        this.updateReturn(dt, ctx);
        break;
    }
  }

  private updateIdle(dt: number, ctx: MonsterContext): void {
    if (ctx.player.alive && dist(this.pos, ctx.player.pos) <= this.def.detectRange) {
      this.state = 'chase';
      return;
    }
    // 제자리 근처를 어슬렁거린다.
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = 1.5 + ctx.rand() * 3;
      const goal = { x: this.home.x + ctx.rand() * 3 - 1.5, y: this.home.y + ctx.rand() * 3 - 1.5 };
      this.wanderGoal = ctx.map.lineClear(this.pos, goal, 'walk') ? goal : null;
    }
    if (this.wanderGoal) {
      if (dist(this.pos, this.wanderGoal) < 0.15) this.wanderGoal = null;
      else this.step(dt, dirTo(this.pos, this.wanderGoal), 0.4, ctx.map);
    }
  }

  private updateChase(dt: number, ctx: MonsterContext): void {
    const { player, map, flow } = ctx;
    if (!player.alive || dist(this.pos, this.home) > this.def.leashRange) {
      this.state = 'return';
      return;
    }
    if (this.inAttackRange(ctx, 1)) {
      this.face(player.pos);
      if (this.cooldown <= 0 && this.strikeTimer <= 0) {
        this.state = 'windup';
        this.windupTimer = this.move.windup;
        this.combo = this.move.kind === 'melee' ? (this.move.hits ?? 1) - 1 : 0;
        this.animSerial++;
      }
      return;
    }
    if (this.strikeTimer > 0) return;
    // 직선으로 갈 수 있으면 바로, 막혀 있으면 거리장을 따라 우회한다.
    const goal = map.lineClear(this.pos, player.pos, 'walk') ? player.pos : flow.next(this.pos);
    if (goal) this.step(dt, dirTo(this.pos, goal), this.enraged ? 1.2 : 1, map);
  }

  private updateWindup(dt: number, ctx: MonsterContext): void {
    this.windupTimer -= dt;
    if (this.windupTimer > 0) return;
    this.strikeTimer = 0.22;
    this.reveal = REVEAL_SEC;
    this.animSerial++;
    this.state = 'chase';
    this.launch(ctx);
    if (this.combo > 0 && ctx.player.alive) {
      this.combo--;
      this.state = 'windup';
      this.windupTimer = COMBO_GAP;
      this.strikeTimer = 0;
      this.face(ctx.player.pos);
      return;
    }
    const { basic, specials = [], attackCooldown, enrage } = this.def;
    this.cooldown = attackCooldown * (this.enraged ? enrage!.cooldown : 1);
    // 등 뒤로 옮겨 간 다음에는 곧바로 친다.
    if (this.move.kind === 'blink') this.cooldown = 0.15;
    this.attacks++;
    this.move = specials.find((s) => this.attacks % s.every === s.every - 1)?.move ?? basic;
  }

  private launch(ctx: MonsterContext): void {
    const { player } = ctx;
    const { move } = this;
    const attack = this.def.attack * move.rate;
    switch (move.kind) {
      case 'area':
        ctx.areaStrike(this, move.radius);
        if (player.alive && dist(this.pos, player.pos) <= move.radius) ctx.hitPlayer(attack, this, move);
        return;
      case 'melee':
        if (player.alive && this.inAttackRange(ctx, 1.2)) ctx.hitPlayer(attack, this, move);
        return;
      case 'charge':
        this.face(player.pos);
        this.dashDir = { ...this.facing };
        this.dashLeft = move.range * 1.25;
        this.state = 'dash';
        return;
      case 'blink':
        this.blink(ctx);
        return;
      case 'shot': {
        if (!player.alive) return;
        this.face(player.pos);
        const angle = Math.atan2(this.facing.y, this.facing.x);
        for (let i = 0; i < move.count; i++) {
          const a = angle + (i - (move.count - 1) / 2) * move.spread;
          ctx.spawnProjectile(new Projectile({
            kind: move.look, pos: this.pos, dir: { x: Math.cos(a), y: Math.sin(a) }, speed: move.speed, range: move.range + 2.5, radius: 0.18, attack, pierce: false, source: this, ailments: move,
          }));
        }
      }
    }
  }

  /** 바라보던 쪽으로 곧게 달린다. 부딪히거나 막히거나 다 달리면 멈춘다. */
  private updateDash(dt: number, ctx: MonsterContext): void {
    const { player, map } = ctx;
    const { move } = this;
    // move는 이미 다음 공격으로 바뀌었으므로 달리는 속도와 피해는 정의에서 찾는다.
    const dash = this.def.specials?.find((s) => s.move.kind === 'charge')?.move ?? move;
    if (dash.kind !== 'charge') {
      this.state = 'chase';
      return;
    }
    this.moving = true;
    this.facing = this.dashDir;
    const length = Math.min(dash.speed * dt, this.dashLeft);
    const steps = Math.ceil(length / 0.15);
    for (let i = 0; i < steps; i++) {
      const want = { x: this.pos.x + (this.dashDir.x * length) / steps, y: this.pos.y + (this.dashDir.y * length) / steps };
      this.pos = { ...want };
      map.resolve(this.pos, this.radius);
      if (dist(want, this.pos) > 0.05) this.dashLeft = 0;
      if (player.alive && dist(this.pos, player.pos) < this.radius + player.radius + 0.35) {
        ctx.hitPlayer(this.def.attack * dash.rate, this, dash);
        this.dashLeft = 0;
      }
      if (this.dashLeft <= 0) break;
    }
    this.dashLeft -= length;
    if (this.dashLeft <= 0) this.state = 'chase';
  }

  /** 주인공의 등 뒤부터 차례로 살펴 설 수 있는 자리로 옮긴다. */
  private blink(ctx: MonsterContext): void {
    const { player, map } = ctx;
    const behind = Math.atan2(-player.facing.y, -player.facing.x);
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const to = { x: player.pos.x + Math.cos(behind + turn) * 1.1, y: player.pos.y + Math.sin(behind + turn) * 1.1 };
      if (!map.lineClear(player.pos, to, 'walk')) continue;
      const from = this.pos;
      this.pos = to;
      map.resolve(this.pos, this.radius);
      this.face(player.pos);
      ctx.blinked(this, from);
      return;
    }
  }

  private updateReturn(dt: number, ctx: MonsterContext): void {
    // 돌아가는 동안 체력을 회복한다.
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25 * dt);
    this.returnTimer += dt;
    if (dist(this.pos, this.home) < 0.3 || this.returnTimer > 8) {
      // 장애물에 막혀 오래 못 돌아가면 현재 위치에서 다시 경계한다.
      this.state = 'idle';
      this.returnTimer = 0;
      return;
    }
    this.step(dt, dirTo(this.pos, this.home), 1.2, ctx.map);
  }

  private inAttackRange(ctx: MonsterContext, slack: number): boolean {
    const reach = this.move.range * slack;
    return (
      dist(this.pos, ctx.player.pos) <= reach &&
      ctx.map.lineClear(this.pos, ctx.player.pos, 'shot')
    );
  }

  private face(target: Vec2): void {
    const d = dirTo(this.pos, target);
    if (d.x !== 0 || d.y !== 0) this.facing = d;
  }

  private step(dt: number, dir: Vec2, speedRate: number, map: CollisionMap): void {
    if (this.stagger > 0 || (dir.x === 0 && dir.y === 0)) return;
    this.moving = true;
    this.facing = dir;
    const speed = this.def.speed * speedRate;
    this.pos.x += dir.x * speed * dt;
    this.pos.y += dir.y * speed * dt;
    map.resolve(this.pos, this.radius);
  }

  /** 이 공격으로 죽었으면 true */
  takeDamage(amount: number, from: Vec2, map: CollisionMap): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitSerial++;
    this.reveal = REVEAL_SEC;
    if (this.hp === 0) {
      this.state = 'dead';
      return true;
    }
    // 준보스 이상은 맞아도 움찔하지 않고, 맞은 자리를 새 기준점으로 삼아 싸우는 동안에는 돌아가지 않는다.
    if (this.def.rank === 'normal') this.stagger = this.state === 'dash' ? 0 : 0.14;
    else Object.assign(this.home, this.pos);
    this.pos.x += from.x * this.def.knockback;
    this.pos.y += from.y * this.def.knockback;
    map.resolve(this.pos, this.radius);
    // 사거리 밖에서 맞아도 반격하러 온다.
    if (this.state === 'idle' || this.state === 'return') this.state = 'chase';
    return false;
  }
}
