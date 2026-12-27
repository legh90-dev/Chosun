import type { LedgerEvent } from '../online/growth';
import { classDef, type ClassId } from '../data/classes';
import { attributeBonus, earnedPoints, noAttributes, spentPoints, type Attributes } from '../data/attributes';
import { MAX_LEVEL, expToNext } from '../data/levels';
import { PLAYER } from '../data/player';
import type { Ailments, Poison } from '../data/monsters';
import { ATTRIBUTE_LIMIT, MAX_EVASION, MAX_PENETRATION, STAT_KEYS, type Stats } from '../data/stats';
import type { CollisionMap } from '../systems/CollisionMap';
import type { Vec2 } from '../systems/math';
import type { Actor, ActorAnim } from './Actor';
import { Inventory } from './Inventory';
import { SkillBook } from './SkillBook';

export const DASH_TIME = 0.18;

export class Player implements Actor {
  readonly radius = PLAYER.radius;
  pos: Vec2;
  facing: Vec2 = { x: 1, y: 1 };
  level = 1;
  exp = 0;
  gold = 0;
  /** 스텟마다 투자한 포인트. 남은 포인트는 레벨에서 구하므로 따로 기억하지 않는다 */
  attributes: Attributes = noAttributes();
  readonly inventory = new Inventory();
  readonly skills = new SkillBook();
  /** 물약을 다시 마실 수 있을 때까지 남은 시간(초). 자동 사용이 지킨다 */
  readonly potionLeft = { hp: 0, mp: 0 };
  /** 걸린 독. 초마다 damage만큼 깎인다 */
  poison: { damage: number; left: number; tick: number } | null = null;
  /** 느려짐과 저주. rate만큼 이동 속도와 주는 피해가 준다 */
  slow: { rate: number; left: number } | null = null;
  curse: { rate: number; left: number } | null = null;
  /** 피해를 대신 받는 기운 */
  shield: { amount: number; left: number } | null = null;
  /** 기본 + 장비 + 패시브 무공을 합한 최종 능력치. 바뀔 일이 생기면 refreshStats로 다시 계산한다 */
  stats: Stats;
  hp: number;
  mp: number;
  /** 자동사냥을 끄고 직접 움직일 때, 사거리 안의 적을 알아서 쏠지 */
  /** 온라인에서만 있다. 성장을 바꾼 일을 서버에 알리려고 적는다 */
  record: ((e: LedgerEvent) => void) | null = null;
  autoAttack = true;

  attackCooldown = 0;
  skillCooldown = 0;
  /** 무공을 쓰는 동작이 끝날 때까지 다음 무공을 막는 시간 */
  castLock = 0;

  animSerial = 0;
  hitSerial = 0;
  /** 이번 스텝에 실제로 움직인 방향(지면 기준 단위 벡터)과 빠르기(칸/초). 발걸음을 여기에 맞춘다. 벽에 막히면 0에 가깝다 */
  readonly gait = { dir: { x: 1, y: 1 } as Vec2, speed: 0, travel: 0 };
  private moving = false;
  private shootTimer = 0;
  private usingSkill = false;
  private hitTimer = 0;
  private invulnerable = 0;
  private sinceHit = Infinity;
  private dash: { dir: Vec2; speed: number; left: number } | null = null;

  /** 캐릭터 이름 */
  name = '';

  constructor(start: Vec2, readonly classId: ClassId = 'archer') {
    this.pos = { ...start };
    this.stats = this.baseStats;
    this.hp = this.stats.maxHp;
    this.mp = this.stats.maxMp;
  }

  get maxHp(): number {
    return this.stats.maxHp;
  }

  /** 회피나 돌진으로 빠르게 움직이는 중 */
  get dashing(): boolean {
    return this.dash !== null;
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  get anim(): ActorAnim {
    if (!this.alive) return 'death';
    if (this.shootTimer > 0) return this.usingSkill ? 'skill' : 'shoot';
    // 움직이면서 맞으면 발을 멈추지 않는다. 멈춘 자세로 미끄러져 보이기 때문이다.
    if (this.hitTimer > 0 && !this.moving) return 'hit';
    return this.moving ? 'walk' : 'idle';
  }

  /** 레벨만으로 정해지는 기본 능력치 */
  get baseStats(): Stats {
    return classDef(this.classId).stats(this.level);
  }

  /** 아직 투자하지 않은 스텟 포인트 */
  get pointsLeft(): number {
    return earnedPoints(this.level) - spentPoints(this.attributes);
  }

  /** 레벨, 장비, 패시브 무공, 스텟이 바뀐 뒤 최종 능력치를 다시 계산한다. */
  refreshStats(): void {
    this.stats = this.computeStats();
    this.hp = Math.min(this.hp, this.stats.maxHp);
    this.mp = Math.min(this.mp, this.stats.maxMp);
  }

  /** 스텟을 이렇게 투자했을 때의 최종 능력치. 투자 화면의 미리 보기도 이것을 쓴다. */
  computeStats(attributes: Readonly<Attributes> = this.attributes): Stats {
    const base = this.baseStats;
    const bonus = this.inventory.bonus();
    const { add, rate } = this.skills.passiveBonus();
    for (const k of STAT_KEYS) {
      base[k] = (base[k] + (bonus[k] ?? 0) + (add[k] ?? 0)) * (1 + (rate[k] ?? 0));
    }
    const grown = attributeBonus(this.classId, attributes);
    for (const [k, v] of Object.entries(grown.rate) as [keyof typeof grown.rate, number][]) base[k] *= 1 + v;
    for (const [k, v] of Object.entries(grown.add) as [keyof typeof grown.add, number][]) {
      const limit = k in ATTRIBUTE_LIMIT ? ATTRIBUTE_LIMIT[k as keyof typeof ATTRIBUTE_LIMIT] : Infinity;
      base[k] = Math.max(base[k], Math.min(limit, base[k] + v));
    }
    base.maxHp = Math.round(base.maxHp);
    base.maxMp = Math.round(base.maxMp);
    base.penetration = Math.min(MAX_PENETRATION, base.penetration);
    base.evasion = Math.min(MAX_EVASION, base.evasion);
    return base;
  }

  /** 몬스터의 공격에 딸린 해로운 상태를 건다. 겹치지 않고 새로 걸린 것으로 바뀐다. */
  afflict(attack: number, { poison, slow, curse }: Ailments): void {
    // 저항은 독의 피해와, 둔화와 저주의 시간을 줄인다.
    const taken = 1 - this.stats.resist;
    if (poison) this.addPoison(attack * taken, poison);
    if (slow) this.slow = { rate: slow.rate, left: slow.sec * taken };
    if (curse) this.curse = { rate: curse.rate, left: curse.sec * taken };
  }

  private clearAilments(): void {
    this.poison = null;
    this.slow = null;
    this.curse = null;
  }

  /** 독은 겹치지 않고 더 센 쪽으로 새로 걸린다. */
  addPoison(attack: number, { rate, sec }: Poison): void {
    this.poison = { damage: Math.max(attack * rate, this.poison?.damage ?? 0), left: sec, tick: this.poison?.tick ?? 1 };
  }

  /** 독이 도는 순간이면 이번에 깎인 양, 아니면 0. 독만으로도 쓰러질 수 있다. */
  updatePoison(dt: number): number {
    const { poison } = this;
    if (!poison || !this.alive) return 0;
    poison.left -= dt;
    poison.tick -= dt;
    let amount = 0;
    if (poison.tick <= 0) {
      poison.tick += 1;
      amount = Math.max(1, Math.round(poison.damage));
      this.hp = Math.max(0, this.hp - amount);
      this.sinceHit = 0;
    }
    if (poison.left <= 0) this.poison = null;
    return amount;
  }

  /** 최대치의 rate만큼 채우고 실제로 찬 양을 돌려준다. */
  restore(stat: 'hp' | 'mp', rate: number): number {
    const max = stat === 'hp' ? this.maxHp : this.stats.maxMp;
    const amount = Math.min(max - this[stat], max * rate * (stat === 'hp' ? 1 + this.stats.healing : 1));
    this[stat] += amount;
    return Math.round(amount);
  }

  /** 다른 사냥터로 옮겨 선다. 도착한 직후에는 잠시 맞지 않는다. */
  moveTo(at: Vec2, facing: Vec2): void {
    this.pos = { ...at };
    this.facing = { ...facing };
    this.dash = null;
    this.clearAilments();
    this.moving = false;
    this.gait.speed = 0;
    this.invulnerable = Math.max(this.invulnerable, 2);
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
    if (this.slow && (this.slow.left -= dt) <= 0) this.slow = null;
    if (this.curse && (this.curse.left -= dt) <= 0) this.curse = null;
  }

  /** move는 지면 기준 단위 벡터(또는 0) */
  update(dt: number, move: Vec2, map: CollisionMap): void {
    const from = { ...this.pos };
    const dashing = this.dash !== null;
    this.advance(dt, move, map);
    const moved = { x: this.pos.x - from.x, y: this.pos.y - from.y };
    const length = Math.hypot(moved.x, moved.y);
    this.gait.speed = dt > 0 ? length / dt : 0;
    if (length > 1e-4) this.gait.dir = { x: moved.x / length, y: moved.y / length };
    // 멈추면 첫 칸으로 돌려, 다시 달릴 때 늘 발을 디디며 나선다.
    if (!dashing) this.gait.travel = this.moving ? this.gait.travel + length : 0;
  }

  private advance(dt: number, move: Vec2, map: CollisionMap): void {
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
    const speed = PLAYER.speed * (1 + this.stats.moveSpeed) * (shooting ? classDef(this.classId).attackMoveRate : 1) * (1 - (this.slow?.rate ?? 0));
    this.pos.x += move.x * speed * dt;
    this.pos.y += move.y * speed * dt;
    map.resolve(this.pos, this.radius);
    // 공격하는 동안에는 이동 방향이 아니라 겨눈 쪽을 바라본다. 다리는 gait를 따라 움직인다.
    if (!shooting) this.facing = { ...move };
  }

  private regenerate(dt: number): void {
    const rate = this.sinceHit >= PLAYER.outOfCombatDelay ? PLAYER.hpRegenRateOutOfCombat : PLAYER.hpRegenRate;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * rate * (1 + this.stats.healing) * dt);
    this.mp = Math.min(this.stats.maxMp, this.mp + this.stats.mpRegen * dt);
  }

  /** 기본 공격이나 무공의 동작을 시작한다. big이면 더 크게 휘두르거나 당기는 동작이다. */
  beginAttack(aim: Vec2, big = false): void {
    this.usingSkill = big;
    this.facing = { ...aim };
    this.shootTimer = classDef(this.classId).attackTime;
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
    while (this.level < MAX_LEVEL && this.exp >= expToNext(this.level)) {
      this.exp -= expToNext(this.level);
      this.level++;
    }
    // 끝에 이르면 더 쌓아 두지 않는다.
    if (this.level >= MAX_LEVEL) this.exp = 0;
    if (this.level > before) {
      this.refreshStats();
      this.hp = this.maxHp;
      this.mp = this.stats.maxMp;
    }
    return this.level - before;
  }

  revive(at: Vec2): void {
    this.clearAilments();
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
