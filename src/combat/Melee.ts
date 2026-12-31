import type { Player } from '../characters/Player';
import { attackReach, classDef } from '../data/classes';
import type { SkillId } from '../data/skills';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { dirTo, dist, type Vec2 } from '../systems/math';
import { aim } from './PlayerCombat';
import type { Cast } from './SkillSystem';

export interface Swing {
  source: 'basic' | 'skill';
  dir: Vec2;
  /** 몸의 중심에서 적의 몸 가장자리까지 닿는 거리(칸) */
  reach: number;
  /** 부채꼴의 전체 각도(라디안) */
  arc: number;
  /** 겨눈 적에게 들어가는 공격력 */
  attack: number;
  maxTargets: number;
  /** 첫 번째가 아닌 적에게 들어가는 피해의 비율 */
  splashRate: number;
  /** 칼날이 닿기까지 남은 시간(초) */
  windup: number;
  /** 크게 휘두르는 마무리나 무공 */
  heavy: boolean;
  cast?: Cast;
}
export interface SlashEvent {
  type: 'slash';
  pos: Vec2;
  dir: Vec2;
  reach: number;
  arc: number;
  heavy: boolean;
  skill: SkillId | null;
  /** 이번 휘두르기에 맞은 적의 수 */
  hits: number;
}
export interface MeleeContext {
  player: Player;
  map: () => CollisionMap;
  monsters: () => readonly Monster[];
  /** main은 겨눈 적이면 true, 함께 베인 적이면 false */
  strike: (m: Monster, attack: number, dir: Vec2, swing: Swing, main: boolean) => void;
  emit: (e: SlashEvent) => void;
}

/** from에 서서 dir로 휘두른 칼이 닿는 적. 몸의 어느 한쪽이라도 부채꼴에 걸리면 맞고, 겨눈 방향에 가까운 순서로 돌려준다. */
export function inArc<T extends { pos: Vec2; radius: number; alive: boolean }>(from: Vec2, dir: Vec2, reach: number, arc: number, targets: readonly T[], map: CollisionMap): T[] {
  const facing = Math.atan2(dir.y, dir.x);
  const out: { t: T; score: number }[] = [];
  for (const t of targets) {
    if (!t.alive) continue;
    const d = dist(from, t.pos);
    if (d > reach + t.radius) continue;
    const turn = Math.atan2(t.pos.y - from.y, t.pos.x - from.x) - facing;
    const off = d < 1e-3 ? 0 : Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    // 몸이 닿을 만큼 가까운 적은 옆에 있어도 칼을 피하지 못한다.
    const width = d <= t.radius ? Math.PI : Math.asin(t.radius / d);
    if (off - width > arc / 2 || !map.lineClear(from, t.pos, 'shot')) continue;
    out.push({ t, score: off + d * 0.5 });
  }
  return out.sort((a, b) => a.score - b.score).map(({ t }) => t);
}

/** 근접 공격. 휘두르기 시작한 칼이 실제로 닿는 순간까지 기다렸다가, 그 순간의 자리에서 맞은 적을 정한다. */
export class Melee {
  private swings: Swing[] = [];
  private combo = 0;
  private sinceSwing = Infinity;
  /** 마지막에 휘두르기 시작한 칼. 소리를 낼 때를 알려고 보기만 한다 */
  latest?: Readonly<Swing>;

  constructor(private readonly ctx: MeleeContext) {}

  reset(): void {
    this.swings = [];
    this.combo = 0;
  }

  /** 다음 기본 공격이 몇 번째 검격인지(0부터) */
  get step(): number {
    const { attack } = classDef(this.ctx.player.classId);
    return attack.kind === 'slash' && this.sinceSwing <= attack.comboReset ? this.combo % attack.combo.length : 0;
  }

  /**
   * 기본 검격. 활과 같은 규칙으로 수동은 허공에도 휘두르고, 자동은 닿는 적이 있을 때만 휘두른다.
   * 세 번째 검격은 더 넓고 강하다.
   */
  tryBasic(monsters: readonly Monster[], manual: boolean, auto: boolean): boolean {
    const { player } = this.ctx;
    const cls = classDef(player.classId);
    const { attack } = cls;
    if (attack.kind !== 'slash' || !player.alive || player.attackCooldown > 0 || (!manual && !auto)) return false;
    const target = this.nearest(monsters, (m) => attackReach(cls, m.radius));
    if (!target && !manual) return false;
    const { step } = this;
    const heavy = step === attack.combo.length - 1;
    const speed = 1 + player.stats.attackSpeed;
    player.attackCooldown = attack.cooldown / speed;
    const dir = aim(player, target);
    player.beginAttack(dir, heavy);
    this.combo = step + 1;
    this.sinceSwing = 0;
    this.add({
      source: 'basic', dir, reach: attack.reach, arc: heavy ? attack.arc * 1.25 : attack.arc, attack: player.stats.attack * attack.combo[step],
      maxTargets: 1 + attack.splash.targets, splashRate: attack.splash.rate, windup: attack.windup / speed, heavy,
    });
    return true;
  }

  add(swing: Swing): void {
    this.swings.push(swing);
    this.latest = swing;
  }

  /** 닿는 거리 안에서 사이가 막히지 않은 가장 가까운 적 */
  nearest(monsters: readonly Monster[], reach: (m: Monster) => number): Monster | null {
    const { player, map } = this.ctx;
    let best: Monster | null = null;
    let bestGap = Infinity;
    for (const m of monsters) {
      const d = dist(player.pos, m.pos);
      if (!m.alive || d > reach(m) || d - m.radius >= bestGap || !map().lineClear(player.pos, m.pos, 'shot')) continue;
      best = m;
      bestGap = d - m.radius;
    }
    return best;
  }

  update(dt: number): void {
    this.sinceSwing += dt;
    if (this.swings.length === 0) return;
    const { player } = this.ctx;
    if (!player.alive) return this.reset();
    const ready = this.swings.filter((s) => (s.windup -= dt) <= 0);
    if (ready.length === 0) return;
    this.swings = this.swings.filter((s) => s.windup > 0);
    for (const s of ready) this.land(s);
  }

  private land(s: Swing): void {
    const { player, monsters, map, strike, emit } = this.ctx;
    const hits = inArc(player.pos, s.dir, s.reach, s.arc, monsters(), map()).slice(0, s.maxTargets);
    emit({ type: 'slash', pos: { ...player.pos }, dir: s.dir, reach: s.reach, arc: s.arc, heavy: s.heavy, skill: s.cast?.id ?? null, hits: hits.length });
    hits.forEach((m, i) => {
      const dir = dirTo(player.pos, m.pos);
      strike(m, s.attack * (i === 0 ? 1 : s.splashRate), dir.x === 0 && dir.y === 0 ? s.dir : dir, s, i === 0);
    });
  }
}
