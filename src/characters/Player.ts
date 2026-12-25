import { PLAYER, expToNext, statsForLevel, type Stats } from '../data/player';
import type { CollisionMap } from '../systems/CollisionMap';
import type { Vec2 } from '../systems/math';
import type { Actor, ActorAnim } from './Actor';

export class Player implements Actor {
  readonly radius = PLAYER.radius;
  pos: Vec2;
  facing: Vec2 = { x: 1, y: 1 };
  level = 1;
  exp = 0;
  gold = 0;
  stats: Stats = statsForLevel(1);
  hp = this.stats.maxHp;
  mp = this.stats.maxMp;
  /** 자동사냥을 끄고 직접 움직일 때, 사거리 안의 적을 알아서 쏠지 */
  autoAttack = true;

  attackCooldown = 0;
  skillCooldown = 0;

  animSerial = 0;
  hitSerial = 0;
  private moving = false;
  private shootTimer = 0;
  private usingSkill = false;
  private hitTimer = 0;
  private invulnerable = 0;
  private sinceHit = Infinity;

  constructor(start: Vec2) {
    this.pos = { ...start };
  }

  get maxHp(): number {
    return this.stats.maxHp;
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  get anim(): ActorAnim {
    if (!this.alive) return 'death';
    if (this.shootTimer > 0) return this.usingSkill ? 'skill' : 'shoot';
    if (this.hitTimer > 0) return 'hit';
    return this.moving ? 'walk' : 'idle';
  }

  /** move는 지면 기준 단위 벡터(또는 0) */
  update(dt: number, move: Vec2, map: CollisionMap): void {
    if (!this.alive) return;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    this.shootTimer = Math.max(0, this.shootTimer - dt);
    this.hitTimer = Math.max(0, this.hitTimer - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.sinceHit += dt;
    this.regenerate(dt);

    this.moving = move.x !== 0 || move.y !== 0;
    if (!this.moving) return;
    const shooting = this.shootTimer > 0;
    const speed = PLAYER.speed * (shooting ? PLAYER.shootingSpeedRate : 1);
    this.pos.x += move.x * speed * dt;
    this.pos.y += move.y * speed * dt;
    map.resolve(this.pos, this.radius);
    // 쏘는 중에는 이동 방향이 아니라 조준 방향을 계속 바라본다.
    if (!shooting) this.facing = { ...move };
  }

  private regenerate(dt: number): void {
    const rate = this.sinceHit >= PLAYER.outOfCombatDelay ? PLAYER.hpRegenRateOutOfCombat : PLAYER.hpRegenRate;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * rate * dt);
    this.mp = Math.min(this.stats.maxMp, this.mp + PLAYER.mpRegenPerSec * dt);
  }

  beginShoot(aim: Vec2, skill = false): void {
    this.usingSkill = skill;
    this.facing = { ...aim };
    this.shootTimer = PLAYER.attackAnimTime;
    this.animSerial++;
  }

  /** 실제로 피해를 입었으면 true */
  takeDamage(amount: number): boolean {
    if (!this.alive || this.invulnerable > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnerable = PLAYER.invulnerableTime;
    this.hitTimer = 0.18;
    this.sinceHit = 0;
    this.hitSerial++;
    return true;
  }

  /** 경험치를 더하고 오른 레벨 수를 돌려준다. */
  gainExp(amount: number): number {
    const before = this.level;
    this.exp += amount;
    while (this.exp >= expToNext(this.level)) {
      this.exp -= expToNext(this.level);
      this.level++;
    }
    if (this.level > before) {
      this.stats = statsForLevel(this.level);
      this.hp = this.maxHp;
      this.mp = this.stats.maxMp;
    }
    return this.level - before;
  }

  revive(at: Vec2): void {
    this.pos = { ...at };
    this.facing = { x: 1, y: 1 };
    this.hp = this.maxHp;
    this.mp = this.stats.maxMp;
    this.attackCooldown = 0;
    this.skillCooldown = 0;
    this.shootTimer = 0;
    this.hitTimer = 0;
    this.invulnerable = 2;
    this.sinceHit = Infinity;
    this.moving = false;
  }
}
