import { Player } from '../characters/Player';
import { AutoHunt } from '../combat/AutoHunt';
import { rollDamage } from '../combat/damage';
import { tryBasicAttack, trySkill } from '../combat/PlayerCombat';
import { SkillSystem, type Cast, type CastResult, type SkillEvent } from '../combat/SkillSystem';
import type { Projectile } from '../combat/Projectile';
import { PLAYER } from '../data/player';
import { GROUND_ITEM_SEC, LOOT } from '../data/loot';
import type { GameMap } from '../data/forestMap';
import type { Monster, MonsterContext } from '../monsters/Monster';
import { MonsterSpawner } from '../monsters/MonsterSpawner';
import { Drop, type DropKind } from './Drop';
import { Shop } from './Shop';
import { FlowField } from './FlowField';
import type { Vec2 } from './math';

/** 한 스텝 동안의 조작. move는 지면 기준 방향. */
export interface PlayerIntent {
  move: Vec2;
  attack: boolean;
  skill: boolean;
  /** 이번에 누른 무공 칸(0~2) */
  slot?: number | null;
}

/** 화면 연출(숫자, 흔들림, 알림)을 위해 Scene에 전달하는 사건 */
export type WorldEvent =
  | { type: 'damage'; target: 'monster' | 'player'; pos: Vec2; amount: number; crit: boolean; dir: Vec2 }
  | { type: 'monsterDeath'; monster: Monster }
  | { type: 'miss'; target: 'monster' | 'player'; pos: Vec2 }
  | { type: 'absorb'; amount: number }
  | { type: 'pickup'; kind: DropKind; amount: number; itemId: string }
  | { type: 'bagFull' }
  | { type: 'levelUp'; level: number }
  | { type: 'skillFailed'; reason: Exclude<CastResult, 'ok'> }
  | SkillEvent
  | { type: 'playerDeath' };

const MAX_STEP = 1 / 30;
const MAX_FRAME = 0.25;

/** 게임 규칙 전체를 진행하는 시뮬레이션. Phaser에 의존하지 않아 단독 테스트가 가능하다. */
export class World {
  readonly player: Player;
  readonly autoHunt: AutoHunt;
  readonly skills: SkillSystem;
  readonly shop: Shop;
  monsters: Monster[];
  playerShots: Projectile[] = [];
  monsterShots: Projectile[] = [];
  drops: Drop[] = [];
  private events: WorldEvent[] = [];
  /** 가방이 가득 찼다는 알림은 자리가 날 때까지 한 번만 보낸다 */
  private bagWarned = false;
  private readonly spawner: MonsterSpawner;
  private readonly flow: FlowField;
  private readonly monsterContext: MonsterContext;

  constructor(
    readonly map: GameMap,
    private readonly rand: () => number = Math.random,
    now: () => number = Date.now,
  ) {
    this.player = new Player(map.playerStart);
    this.spawner = new MonsterSpawner(map.spawns);
    this.monsters = this.spawner.initial();
    this.flow = new FlowField(map.collision);
    this.autoHunt = new AutoHunt(map.collision, this.flow, rand);
    this.shop = new Shop(this.player, rand, now);
    this.skills = new SkillSystem({
      player: this.player,
      map: map.collision,
      monsters: () => this.monsters,
      shoot: (shot) => this.playerShots.push(shot),
      strike: (m, attack, dir, cast) => this.damageMonster(m, attack, dir, cast),
      emit: (e) => this.events.push(e),
    });
    this.monsterContext = {
      player: this.player,
      map: map.collision,
      flow: this.flow,
      rand,
      hitPlayer: (attack) => this.damagePlayer(attack),
      spawnProjectile: (p) => this.monsterShots.push(p),
    };
  }

  /** 프레임 시간을 작은 스텝으로 나눠 진행해, 저사양 기기에서도 판정이 같게 한다. */
  update(frameSec: number, intent: PlayerIntent): void {
    let remaining = Math.min(frameSec, MAX_FRAME);
    let { skill, slot = null } = intent;
    while (remaining > 1e-6) {
      const dt = Math.min(remaining, MAX_STEP);
      this.step(dt, { ...intent, skill, slot });
      skill = false;
      slot = null;
      remaining -= dt;
    }
  }

  drainEvents(): WorldEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  revivePlayer(): void {
    if (this.player.alive) return;
    this.monsterShots = [];
    this.player.revive(this.map.playerStart);
  }

  /** 켜는 순간의 위치가 사냥 기준점이 된다. */
  toggleAutoHunt(): void {
    if (this.autoHunt.enabled) this.autoHunt.stop();
    else if (this.player.alive) this.autoHunt.start(this.player.pos);
  }

  private step(dt: number, intent: PlayerIntent): void {
    const { player } = this;
    const { collision } = this.map;

    const manualMove = intent.move.x !== 0 || intent.move.y !== 0;
    this.flow.update(player.pos);
    const huntMove = this.autoHunt.update(dt, player, this.monsters, manualMove);
    player.update(dt, manualMove ? intent.move : huntMove, collision);
    this.flow.update(player.pos);
    this.skills.update(dt);
    this.handlePlayerAttack(intent, manualMove);

    for (const m of this.monsters) m.update(dt, this.monsterContext);
    this.separateMonsters();
    this.monsters = this.monsters.filter((m) => !m.finished);
    this.monsters.push(...this.spawner.update(dt, player.pos));

    this.updateShots(dt);
    this.updateDrops(dt);
  }

  private handlePlayerAttack(intent: PlayerIntent, manualMove: boolean): void {
    const { player, monsters } = this;
    if (!player.alive) return;
    if (intent.skill) {
      const result = trySkill(player, monsters, this.map.collision);
      if (result.ok) this.playerShots.push(result.arrow);
      else this.events.push({ type: 'skillFailed', reason: result.reason });
    }
    const { autoHunt, skills } = this;
    const { slot = null } = intent;
    if (slot !== null) {
      const result = skills.useSlot(slot);
      if (result !== 'ok') this.events.push({ type: 'skillFailed', reason: result });
    }
    // 직접 공격하거나 무공을 누른 순간에는 자동 사용이 끼어들지 않는다.
    if (autoHunt.enabled && !intent.attack && !intent.skill && slot === null) skills.autoUse(autoHunt, manualMove);
    // 자동사냥 중에는 고른 대상을 쏠 자리에 섰을 때만 쏜다.
    const targets = autoHunt.enabled && !intent.attack ? (autoHunt.target && autoHunt.state === 'attack' ? [autoHunt.target] : []) : monsters;
    const arrow = tryBasicAttack(player, targets, this.map.collision, intent.attack, autoHunt.enabled || player.autoAttack);
    if (arrow) this.playerShots.push(arrow);
  }

  private updateShots(dt: number): void {
    const { collision } = this.map;
    for (const shot of this.playerShots) {
      for (const m of shot.update(dt, collision, this.monsters)) this.damageMonster(m, shot.attack, shot.dir, shot.cast);
    }
    for (const shot of this.monsterShots) {
      if (shot.update(dt, collision, [this.player]).length > 0) this.damagePlayer(shot.attack);
    }
    this.playerShots = this.playerShots.filter((s) => s.alive);
    this.monsterShots = this.monsterShots.filter((s) => s.alive);
  }

  private damageMonster(m: Monster, attack: number, dir: Vec2, cast?: Cast): void {
    const { accuracy, critChance } = this.player.stats;
    if (this.misses(accuracy - m.def.evasion)) {
      this.events.push({ type: 'miss', target: 'monster', pos: { ...m.pos } });
      return;
    }
    const crit = this.rand() < critChance;
    const amount = rollDamage(attack * (crit ? PLAYER.critRate : 1), m.def.defense, this.rand);
    const died = m.takeDamage(amount, dir, this.map.collision);
    this.events.push({ type: 'damage', target: 'monster', pos: { ...m.pos }, amount, crit, dir });
    if (cast) this.skills.onHit(cast, m);
    if (!died) return;
    this.events.push({ type: 'monsterDeath', monster: m });
    const [min, max] = m.def.gold;
    const gold = min + Math.floor(this.rand() * (max - min + 1));
    this.drops.push(this.makeDrop('exp', m.def.exp, m.pos), this.makeDrop('gold', gold, m.pos));
    for (const { item, chance } of LOOT[m.type]) {
      if (this.rand() < chance) this.drops.push(this.makeDrop('item', 1, m.pos, item));
    }
  }

  /** 맞을 확률이 100% 이상이면 굴리지 않는다. */
  private misses(hitChance: number): boolean {
    return hitChance < 1 && this.rand() >= hitChance;
  }

  private makeDrop(kind: DropKind, amount: number, from: Vec2, itemId?: string): Drop {
    const angle = this.rand() * Math.PI * 2;
    return new Drop(kind, amount, from, { x: Math.cos(angle) * 0.6, y: Math.sin(angle) * 0.6 }, itemId);
  }

  private damagePlayer(attack: number): void {
    const { player } = this;
    if (!player.vulnerable) return;
    if (this.misses(1 - player.stats.evasion)) {
      this.events.push({ type: 'miss', target: 'player', pos: { ...player.pos } });
      return;
    }
    const full = rollDamage(attack, player.stats.defense, this.rand);
    const absorbed = player.absorb(full);
    if (absorbed > 0) this.events.push({ type: 'absorb', amount: absorbed });
    const amount = full - absorbed;
    if (amount <= 0 || !player.takeDamage(amount)) return;
    this.events.push({ type: 'damage', target: 'player', pos: { ...player.pos }, amount, crit: false, dir: { x: 0, y: 0 } });
    if (player.alive) return;
    this.autoHunt.stop();
    this.events.push({ type: 'playerDeath' });
  }

  private updateDrops(dt: number): void {
    const { player } = this;
    for (const drop of this.drops) {
      const fits = drop.kind !== 'item' || player.inventory.canAdd(drop.itemId);
      drop.update(dt, player.alive && fits ? player.pos : null);
      if (!drop.collected) {
        if (!fits && !this.bagWarned) {
          this.bagWarned = true;
          this.events.push({ type: 'bagFull' });
        }
        continue;
      }
      this.events.push({ type: 'pickup', kind: drop.kind, amount: drop.amount, itemId: drop.itemId });
      if (drop.kind === 'item') {
        player.inventory.add(drop.itemId, drop.amount);
        this.bagWarned = false;
      } else if (drop.kind === 'gold') player.gold += drop.amount;
      else if (player.gainExp(drop.amount) > 0) this.events.push({ type: 'levelUp', level: player.level });
    }
    this.drops = this.drops.filter((d) => !d.collected && (d.kind !== 'item' || d.age < GROUND_ITEM_SEC));
  }

  /** 몬스터끼리 한 점에 겹치지 않도록 서로 밀어낸다. */
  private separateMonsters(): void {
    const list = this.monsters;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (!a.alive || !b.alive) continue;
        const min = a.radius + b.radius;
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const d = Math.hypot(dx, dy);
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1;
        const ny = d > 1e-6 ? dy / d : 0;
        const push = (min - d) / 2;
        a.pos.x -= nx * push;
        a.pos.y -= ny * push;
        b.pos.x += nx * push;
        b.pos.y += ny * push;
        this.map.collision.resolve(a.pos, a.radius);
        this.map.collision.resolve(b.pos, b.radius);
      }
    }
  }
}
