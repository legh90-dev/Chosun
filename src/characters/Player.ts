import { PLAYER, expToNext, statsForLevel } from '../data/player';
import type { SkillId } from '../data/skills';
import { MAX_EVASION, STAT_KEYS, type Stats } from '../data/stats';
import type { CollisionMap } from '../systems/CollisionMap';
import type { Vec2 } from '../systems/math';
import type { Actor, ActorAnim } from './Actor';
import { Inventory } from './Inventory';
import { SkillBook } from './SkillBook';

/** 능력치를 잠시 올리는 효과. add는 더하고 rate는 비율로 올린다 */
export interface Buff {
  id: SkillId;
  left: number;
  add: Partial<Stats>;
  rate: Partial<Stats>;
}

const DASH_TIME = 0.18;

export class Player implements Actor {
  readonly radius = PLAYER.radius;
  pos: Vec2;
  facing: Vec2 = { x: 1, y: 1 };
  level = 1;
  exp = 0;
  gold = 0;
  readonly inventory = new Inventory();
  readonly skills = new SkillBook();
  buffs: Buff[] = [];
  /** 피해를 대신 받는 기운 */
  shield: { amount: number; left: number } | null = null;
  /** 기본 + 장비 + 버프를 합한 최종 능력치. 바뀔 일이 생기면 refreshStats로 다시 계산한다 */
  stats: Stats = statsForLevel(1);
  hp = this.stats.maxHp;
  mp = this.stats.maxMp;
  /** 자동사냥을 끄고 직접 움직일 때, 사거리 안의 적을 알아서 쏠지 */
  autoAttack = true;

  attackCooldown = 0;
  skillCooldown = 0;
  /** 무공을 쓰는 동작이 끝날 때까지 다음 무공을 막는 시간 */
  castLock = 0;

  animSerial = 0;
  hitSerial = 0;
  private moving = false;
  private shootTimer = 0;
  private usingSkill = false;
  private hitTimer = 0;
  private invulnerable = 0;
  private sinceHit = Infinity;
  private dash: { dir: Vec2; speed: number; left: number } | null = null;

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

  /** 레벨만으로 정해지는 기본 능력치 */
  get baseStats(): Stats {
    return statsForLevel(this.level);
  }

  /** 레벨, 장비, 버프가 바뀐 뒤 최종 능력치를 다시 계산한다. */
  refreshStats(): void {
    const base = this.baseStats;
    const bonus = this.inventory.bonus();
    for (const k of STAT_KEYS) {
      let value = base[k] + (bonus[k] ?? 0);
      for (const b of this.buffs) value += b.add[k] ?? 0;
      for (const b of this.buffs) value *= 1 + (b.rate[k] ?? 0);
      base[k] = value;
    }
    base.evasion = Math.min(MAX_EVASION, base.evasion);
    this.stats = base;
    this.hp = Math.min(this.hp, base.maxHp);
    this.mp = Math.min(this.mp, base.maxMp);
  }

  /** 같은 무공의 버프는 겹치지 않고 새로 바뀐다. */
  addBuff(buff: Buff): void {
    this.buffs = [...this.buffs.filter((b) => b.id !== buff.id), buff];
    this.refreshStats();
  }

  /** 최대치의 rate만큼 채우고 실제로 찬 양을 돌려준다. */
  restore(stat: 'hp' | 'mp', rate: number): number {
    const max = stat === 'hp' ? this.maxHp : this.stats.maxMp;
    const amount = Math.min(max - this[stat], max * rate);
    this[stat] += amount;
    return Math.round(amount);
  }

  /** evade초 동안 맞지 않으면서 dir로 distance만큼 빠르게 움직인다. */
  beginDash(dir: Vec2, distance: number, evade: number, facing: Vec2): void {
    this.dash = { dir, speed: distance / DASH_TIME, left: DASH_TIME };
    this.invulnerable = Math.max(this.invulnerable, evade);
    this.shootTimer = 0;
    this.facing = facing;
  }

  private updateEffects(dt: number): void {
    if (this.shield && (this.shield.left -= dt) <= 0) this.shield = null;
    if (this.buffs.length === 0) return;
    for (const b of this.buffs) b.left -= dt;
    if (this.buffs.every((b) => b.left > 0)) return;
    this.buffs = this.buffs.filter((b) => b.left > 0);
    this.refreshStats();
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
    this.castLock = Math.max(0, this.castLock - dt);
    this.updateEffects(dt);
    this.regenerate(dt);

    if (this.dash) {
      const { dir, speed } = this.dash;
      const length = speed * Math.min(dt, this.dash.left);
      // 빠르게 움직여도 얇은 장애물을 건너뛰지 않게 나눠서 움직인다.
      const steps = Math.ceil(length / 0.15);
      for (let i = 0; i < steps; i++) {
        this.pos.x += (dir.x * length) / steps;
        this.pos.y += (dir.y * length) / steps;
        map.resolve(this.pos, this.radius);
      }
      this.moving = true;
      if ((this.dash.left -= dt) <= 0) this.dash = null;
      return;
    }

    this.moving = move.x !== 0 || move.y !== 0;
    if (!this.moving) return;
    const shooting = this.shootTimer > 0;
    const speed = PLAYER.speed * (1 + this.stats.moveSpeed) * (shooting ? PLAYER.shootingSpeedRate : 1);
    this.pos.x += move.x * speed * dt;
    this.pos.y += move.y * speed * dt;
    map.resolve(this.pos, this.radius);
    // 쏘는 중에는 이동 방향이 아니라 조준 방향을 계속 바라본다.
    if (!shooting) this.facing = { ...move };
  }

  private regenerate(dt: number): void {
    const rate = this.sinceHit >= PLAYER.outOfCombatDelay ? PLAYER.hpRegenRateOutOfCombat : PLAYER.hpRegenRate;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * rate * dt);
    this.mp = Math.min(this.stats.maxMp, this.mp + this.stats.mpRegen * dt);
  }

  beginShoot(aim: Vec2, skill = false): void {
    this.usingSkill = skill;
    this.facing = { ...aim };
    this.shootTimer = PLAYER.attackAnimTime;
    this.animSerial++;
  }

  get vulnerable(): boolean {
    return this.alive && this.invulnerable <= 0;
  }

  /** 방어 기운이 대신 받은 만큼을 돌려준다. 남은 피해는 takeDamage로 넘긴다. */
  absorb(amount: number): number {
    if (!this.shield) return 0;
    const taken = Math.min(this.shield.amount, amount);
    this.shield.amount -= taken;
    if (this.shield.amount <= 0) this.shield = null;
    if (taken === amount) this.invulnerable = PLAYER.invulnerableTime;
    return taken;
  }

  /** 실제로 피해를 입었으면 true */
  takeDamage(amount: number): boolean {
    if (!this.vulnerable) return false;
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
      this.refreshStats();
      this.hp = this.maxHp;
      this.mp = this.stats.maxMp;
    }
    return this.level - before;
  }

  revive(at: Vec2): void {
    this.buffs = [];
    this.shield = null;
    this.dash = null;
    this.castLock = 0;
    this.refreshStats();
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
