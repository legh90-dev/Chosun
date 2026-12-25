import { Player } from '../characters/Player';
import { AutoHunt } from '../combat/AutoHunt';
import { rollDamage } from '../combat/damage';
import { tryBasicAttack, trySkill } from '../combat/PlayerCombat';
import type { Projectile } from '../combat/Projectile';
import { PLAYER } from '../data/player';
import type { GameMap } from '../data/forestMap';
import type { Monster, MonsterContext } from '../monsters/Monster';
import { MonsterSpawner } from '../monsters/MonsterSpawner';
import { Drop, type DropKind } from './Drop';
import { FlowField } from './FlowField';
import type { Vec2 } from './math';

/** 한 스텝 동안의 조작. move는 지면 기준 방향. */
export interface PlayerIntent {
  move: Vec2;
  attack: boolean;
  skill: boolean;
}

/** 화면 연출(숫자, 흔들림, 알림)을 위해 Scene에 전달하는 사건 */
export type WorldEvent =
  | { type: 'damage'; target: 'monster' | 'player'; pos: Vec2; amount: number; crit: boolean; dir: Vec2 }
  | { type: 'monsterDeath'; monster: Monster }
  | { type: 'pickup'; kind: DropKind; amount: number }
  | { type: 'levelUp'; level: number }
  | { type: 'skillFailed'; reason: 'cooldown' | 'mp' }
  | { type: 'playerDeath' };

const MAX_STEP = 1 / 30;
const MAX_FRAME = 0.25;

/** 게임 규칙 전체를 진행하는 시뮬레이션. Phaser에 의존하지 않아 단독 테스트가 가능하다. */
export class World {
  readonly player: Player;
  readonly autoHunt: AutoHunt;
  monsters: Monster[];
  playerShots: Projectile[] = [];
  monsterShots: Projectile[] = [];
  drops: Drop[] = [];
  private events: WorldEvent[] = [];
  private readonly spawner: MonsterSpawner;
  private readonly flow: FlowField;
  private readonly monsterContext: MonsterContext;

  constructor(
    readonly map: GameMap,
    private readonly rand: () => number = Math.random,
  ) {
    this.player = new Player(map.playerStart);
    this.spawner = new MonsterSpawner(map.spawns);
    this.monsters = this.spawner.initial();
    this.flow = new FlowField(map.collision);
    this.autoHunt = new AutoHunt(map.collision, this.flow, rand);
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
    let skill = intent.skill;
    while (remaining > 1e-6) {
      const dt = Math.min(remaining, MAX_STEP);
      this.step(dt, { ...intent, skill });
      skill = false;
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
    this.handlePlayerAttack(intent);

    for (const m of this.monsters) m.update(dt, this.monsterContext);
    this.separateMonsters();
    this.monsters = this.monsters.filter((m) => !m.finished);
    this.monsters.push(...this.spawner.update(dt, player.pos));

    this.updateShots(dt);
    this.updateDrops(dt);
  }

  private handlePlayerAttack(intent: PlayerIntent): void {
    const { player, monsters } = this;
    if (!player.alive) return;
    if (intent.skill) {
      const result = trySkill(player, monsters, this.map.collision);
      if (result.ok) this.playerShots.push(result.arrow);
      else this.events.push({ type: 'skillFailed', reason: result.reason });
    }
    const { autoHunt } = this;
    // 자동사냥 중에는 고른 대상을 쏠 자리에 섰을 때만 쏜다.
    const targets = autoHunt.enabled && !intent.attack ? (autoHunt.target && autoHunt.state === 'attack' ? [autoHunt.target] : []) : monsters;
    const arrow = tryBasicAttack(player, targets, this.map.collision, intent.attack, autoHunt.enabled || player.autoAttack);
    if (arrow) this.playerShots.push(arrow);
  }

  private updateShots(dt: number): void {
    const { collision } = this.map;
    for (const shot of this.playerShots) {
      for (const m of shot.update(dt, collision, this.monsters)) this.damageMonster(m, shot);
    }
    for (const shot of this.monsterShots) {
      if (shot.update(dt, collision, [this.player]).length > 0) this.damagePlayer(shot.attack);
    }
    this.playerShots = this.playerShots.filter((s) => s.alive);
    this.monsterShots = this.monsterShots.filter((s) => s.alive);
  }

  private damageMonster(m: Monster, shot: Projectile): void {
    const crit = this.rand() < PLAYER.critChance;
    const amount = rollDamage(shot.attack * (crit ? PLAYER.critRate : 1), m.def.defense, this.rand);
    const died = m.takeDamage(amount, shot.dir, this.map.collision);
    this.events.push({ type: 'damage', target: 'monster', pos: { ...m.pos }, amount, crit, dir: shot.dir });
    if (!died) return;
    this.events.push({ type: 'monsterDeath', monster: m });
    const [min, max] = m.def.gold;
    const gold = min + Math.floor(this.rand() * (max - min + 1));
    this.drops.push(this.makeDrop('exp', m.def.exp, m.pos), this.makeDrop('gold', gold, m.pos));
  }

  private makeDrop(kind: DropKind, amount: number, from: Vec2): Drop {
    const angle = this.rand() * Math.PI * 2;
    return new Drop(kind, amount, from, { x: Math.cos(angle) * 0.6, y: Math.sin(angle) * 0.6 });
  }

  private damagePlayer(attack: number): void {
    const { player } = this;
    const amount = rollDamage(attack, player.stats.defense, this.rand);
    if (!player.takeDamage(amount)) return;
    this.events.push({ type: 'damage', target: 'player', pos: { ...player.pos }, amount, crit: false, dir: { x: 0, y: 0 } });
    if (player.alive) return;
    this.autoHunt.stop();
    this.events.push({ type: 'playerDeath' });
  }

  private updateDrops(dt: number): void {
    const { player } = this;
    for (const drop of this.drops) {
      drop.update(dt, player.alive ? player.pos : null);
      if (!drop.collected) continue;
      this.events.push({ type: 'pickup', kind: drop.kind, amount: drop.amount });
      if (drop.kind === 'gold') player.gold += drop.amount;
      else if (player.gainExp(drop.amount) > 0) this.events.push({ type: 'levelUp', level: player.level });
    }
    this.drops = this.drops.filter((d) => !d.collected);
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
