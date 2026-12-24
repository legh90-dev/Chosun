import type { Actor, ActorAnim } from '../characters/Actor';
import type { Player } from '../characters/Player';
import { Projectile } from '../combat/Projectile';
import { MONSTERS, type MonsterDef, type MonsterType } from '../data/monsters';
import type { CollisionMap } from '../systems/CollisionMap';
import type { FlowField } from '../systems/FlowField';
import { dirTo, dist, type Vec2 } from '../systems/math';

export type MonsterState = 'idle' | 'chase' | 'windup' | 'return' | 'dead';

/** 몬스터가 판단에 필요로 하는 주변 정보와, 공격 결과를 알리는 통로 */
export interface MonsterContext {
  player: Player;
  map: CollisionMap;
  flow: FlowField;
  rand: () => number;
  hitPlayer(attack: number): void;
  spawnProjectile(p: Projectile): void;
}

const DEATH_ANIM_TIME = 0.9;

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
  private windupTimer = 0;
  private strikeTimer = 0;
  private cooldown = 0;
  private stagger = 0;
  private deathTimer = 0;
  private wanderTimer = 0;
  private returnTimer = 0;
  private wanderGoal: Vec2 | null = null;

  constructor(
    readonly type: MonsterType,
    home: Vec2,
  ) {
    this.def = MONSTERS[type];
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

  get anim(): ActorAnim {
    if (this.state === 'dead') return 'death';
    if (this.state === 'windup') return 'windup';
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
        this.windupTimer = this.def.windup;
        this.animSerial++;
      }
      return;
    }
    if (this.strikeTimer > 0) return;
    // 직선으로 갈 수 있으면 바로, 막혀 있으면 거리장을 따라 우회한다.
    const goal = map.lineClear(this.pos, player.pos, 'walk') ? player.pos : flow.next(this.pos);
    if (goal) this.step(dt, dirTo(this.pos, goal), 1, map);
  }

  private updateWindup(dt: number, ctx: MonsterContext): void {
    this.windupTimer -= dt;
    if (this.windupTimer > 0) return;
    this.state = 'chase';
    this.cooldown = this.def.attackCooldown;
    this.strikeTimer = 0.22;
    this.animSerial++;
    const { player } = ctx;
    if (!player.alive) return;
    if (this.def.projectileSpeed) {
      this.face(player.pos);
      ctx.spawnProjectile(
        new Projectile({
          kind: 'ghostFire',
          pos: this.pos,
          dir: this.facing,
          speed: this.def.projectileSpeed,
          range: this.def.attackRange + 2.5,
          radius: 0.18,
          attack: this.def.attack,
          pierce: false,
        }),
      );
    } else if (this.inAttackRange(ctx, 1.2)) {
      ctx.hitPlayer(this.def.attack);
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
    const reach = this.def.attackRange * slack;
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
    this.pos.x += dir.x * this.def.speed * speedRate * dt;
    this.pos.y += dir.y * this.def.speed * speedRate * dt;
    map.resolve(this.pos, this.radius);
  }

  /** 이 공격으로 죽었으면 true */
  takeDamage(amount: number, from: Vec2, map: CollisionMap): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitSerial++;
    if (this.hp === 0) {
      this.state = 'dead';
      return true;
    }
    this.stagger = 0.14;
    this.pos.x += from.x * this.def.knockback;
    this.pos.y += from.y * this.def.knockback;
    map.resolve(this.pos, this.radius);
    // 사거리 밖에서 맞아도 반격하러 온다.
    if (this.state === 'idle' || this.state === 'return') this.state = 'chase';
    return false;
  }
}
