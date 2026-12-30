import type { Player } from '../characters/Player';
import { classDef } from '../data/classes';
import { ART_OPEN } from '../data/mastery';
import { AUTO_SKILL, DISCIPLINES, SKILLS, TRAIN_KINDS, atMastery, masteryLevel, trainGain, type MartialArt, type PracticeTrigger, type SkillId, type SkillType, type TrainKind } from '../data/skills';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { dirTo, dist, type Vec2 } from '../systems/math';
import type { AutoHunt } from './AutoHunt';
import type { Swing } from './Melee';
import { aim } from './PlayerCombat';
import { Projectile } from './Projectile';
import { findTarget } from './targeting';

/** 무공을 한 번 쓴 기록. 이 한 번으로 맞힌 대상을 모아 숙련도를 계산한다 */
export interface Cast {
  id: SkillId;
  hit: Set<Monster>;
  /** 열 단계 숙련에 이미 센 것. 여러 번 베거나 쏘아도 한 번만 센다 */
  counted?: boolean;
}
export type CastResult = 'ok' | 'empty' | 'cooldown' | 'mp' | 'useless';

export type SkillEvent =
  | { type: 'skillUsed'; id: SkillId; from: Vec2; radius: number; restored?: { stat: 'hp' | 'mp'; amount: number } }
  /** level은 단계가 올랐을 때만 있다 */
  | { type: 'mastery'; id: SkillId; gain: number; level?: number }
  /** 열 단계 숙련이 올랐다. stage는 1부터. hidden이면 앞서 쌓은 수련이 같거나 더 높아 위력과 모습은 그대로다 */
  | { type: 'artStage'; id: SkillId; stage: number; hidden?: true };

export interface SkillContext {
  player: Player;
  map: () => CollisionMap;
  monsters: () => readonly Monster[];
  shoot: (shot: Projectile) => void;
  swing: (swing: Swing) => void;
  strike: (m: Monster, attack: number, dir: Vec2, cast: Cast) => void;
  emit: (e: SkillEvent) => void;
}

/** 자동사냥이 여러 무공을 쓸 수 있을 때 먼저 쓰는 순서. 같은 유형끼리는 장착 칸 순서를 따른다 */
const AUTO_ORDER: readonly SkillType[] = ['heal', 'move', 'guard', 'buff', 'area', 'attack'];

/** 무공 발동, 자동 사용 판단, 숙련도 상승. 수치는 모두 data/skills.ts에서 읽는다. */
export class SkillSystem {
  /** 이어서 나갈 화살이나 검격 */
  private volley: { cast: Cast; target: Monster | null; left: number; timer: number; total: number } | null = null;

  /** 칼을 휘두르는 중이라 아직 쏘지 않은 무공. ratio는 0에서 1로 찬다 */
  get charging(): { id: SkillId; ratio: number; tier: number } | null {
    const { volley } = this;
    const effect = volley && SKILLS[volley.cast.id].effect;
    if (effect?.kind !== 'shot' || !effect.charge) return null;
    const { id } = volley!.cast;
    return { id, ratio: Math.min(1, Math.max(0, 1 - volley!.timer / effect.charge.windup)), tier: this.ctx.player.skills.masteryLevel(id) };
  }

  /** 패시브마다 다음 숙련까지 남은 시간 */
  private readonly practiceLeft = new Map<SkillId, number>();

  constructor(private readonly ctx: SkillContext) {}

  /** 사냥터를 옮길 때 이어지던 화살과 검격을 거둔다. */
  reset(): void {
    this.volley = null;
  }

  update(dt: number): void {
    const { player } = this.ctx;
    player.skills.update(dt);
    for (const [id, left] of this.practiceLeft) this.practiceLeft.set(id, left - dt);
    const { volley } = this;
    if (!volley) return;
    if (!player.alive) {
      this.volley = null;
      return;
    }
    const { effect } = SKILLS[volley.cast.id];
    if (effect.kind !== 'shot' && effect.kind !== 'slash') return;
    volley.timer -= dt;
    while (volley.timer <= 0 && volley.left > 0) {
      volley.left--;
      if (effect.kind === 'shot') this.fire(volley.cast, volley.target);
      else this.slash(volley.cast, volley.target, volley.total - volley.left - 1, volley.left === 0);
      volley.timer += effect.interval;
    }
    if (volley.left <= 0) this.volley = null;
  }

  useSlot(slot: number): CastResult {
    const id = this.ctx.player.skills.slots[slot];
    return id ? this.use(id, null) : 'empty';
  }

  private ready(skill: MartialArt): CastResult {
    const { player } = this.ctx;
    if (!player.alive || !player.skills.isEquipped(skill.skillId)) return 'empty';
    if (player.skills.states[skill.skillId].cooldownLeft > 0 || player.castLock > 0) return 'cooldown';
    if (player.mp < skill.mpCost) return 'mp';
    if (skill.effect.kind === 'heal' && player.hp >= player.maxHp && player.mp >= player.stats.maxMp) return 'useless';
    return 'ok';
  }

  private use(id: SkillId, preferred: Monster | null): CastResult {
    const skill = SKILLS[id];
    const { ctx } = this;
    const { player } = ctx;
    const result = this.ready(skill);
    if (result !== 'ok') return result;

    const { effect } = skill;
    const { mastery } = player.skills.states[id];
    const cast: Cast = { id, hit: new Set() };
    const event: Extract<SkillEvent, { type: 'skillUsed' }> = { type: 'skillUsed', id, from: { ...player.pos }, radius: 0 };
    player.mp -= skill.mpCost;
    player.skills.startCooldown(id);
    const { attackTime } = classDef(player.classId);
    player.castLock = attackTime;

    switch (effect.kind) {
      case 'shot': {
        const target = preferred ?? findTarget(player.pos, ctx.monsters(), skill.range, ctx.map());
        player.attackCooldown = Math.max(player.attackCooldown, attackTime);
        if (effect.charge) {
          // 휘두르고 거두는 동안 다른 공격이 끼어들지 않고, 쏘는 순간의 자리에서 다시 겨눈다.
          const { windup, recover } = effect.charge;
          player.attackCooldown = Math.max(player.attackCooldown, attackTime + windup + recover);
          player.castLock += windup + recover;
          // 짧게 베는 동작이라야 칼이 내려오는 때와 검기가 떠나는 때가 맞는다.
          player.beginAttack(aim(player, target));
          this.volley = { cast, target, left: 1, timer: windup, total: 1 };
          break;
        }
        this.volley = null;
        this.fire(cast, target);
        const left = Math.round(atMastery(effect.arrows, mastery)) - 1;
        if (left > 0) this.volley = { cast, target, left, timer: effect.interval, total: left + 1 };
        break;
      }
      case 'slash': {
        const target = preferred ?? findTarget(player.pos, ctx.monsters(), atMastery(effect.reach, mastery) + 1, ctx.map());
        const total = Math.round(atMastery(effect.hits, mastery));
        // 이어 베는 동안에는 기본 공격이 끼어들지 않는다.
        player.attackCooldown = Math.max(player.attackCooldown, attackTime + effect.interval * (total - 1));
        player.castLock += effect.interval * (total - 1);
        event.radius = atMastery(effect.reach, mastery);
        this.volley = null;
        this.slash(cast, target, 0, total === 1);
        if (total > 1) this.volley = { cast, target, left: total - 1, timer: effect.interval, total };
        break;
      }
      case 'nova': {
        event.radius = atMastery(effect.radius, mastery);
        const attack = player.stats.attack * this.damageRate(skill);
        const near = this.around(event.radius).slice(0, Math.round(atMastery(effect.targets, mastery)));
        if (near.length > 0) this.count(cast);
        for (const m of near) ctx.strike(m, attack, dirTo(player.pos, m.pos), cast);
        break;
      }
      case 'passive':
        return 'empty';
      case 'shield':
        player.shield = { amount: Math.round(player.maxHp * atMastery(effect.absorb, mastery) * player.skills.artRate(id)), left: effect.duration };
        if (this.threatened) this.count(cast);
        break;
      case 'dash':
        if (this.threatened) this.count(cast);
        this.dash(atMastery(effect.distance, mastery), atMastery(effect.evade, mastery));
        break;
      case 'heal': {
        const stat = player.hp / player.maxHp <= player.mp / player.stats.maxMp ? 'hp' : 'mp';
        event.restored = { stat, amount: player.restore(stat, atMastery(effect[stat], mastery) * player.skills.artRate(id)) };
        if (event.restored.amount > 0) this.count(cast);
        break;
      }
    }
    ctx.emit(event);
    if (!DISCIPLINES[id]) this.train(id, 'use');
    return 'ok';
  }

  /** 적에게 실제로 피해를 준 순간 호출한다. 같은 대상을 여러 번 맞혀도 한 번만 센다. */
  onHit(cast: Cast, m: Monster): void {
    if (cast.hit.has(m)) return;
    cast.hit.add(m);
    if (DISCIPLINES[cast.id]) return this.drill(cast.id, 0, cast.hit.size === 1 ? 1 : 0, 0);
    const { extra, extraMax } = SKILLS[cast.id].training;
    const extras = cast.hit.size - 1;
    if (extras === 0) this.train(cast.id, 'hit');
    else if (extras * extra <= extraMax + 1e-9) this.train(cast.id, 'extra');
  }

  /** 방어와 이동은 적이 가까이 있을 때 쓴 것만 제대로 쓴 것으로 본다 */
  private get threatened(): boolean {
    return (this.nearest()?.d ?? Infinity) <= AUTO_SKILL.combatRange;
  }

  /** 무공을 제대로 한 번 썼다. 허공에 쓴 것은 부르지 않는다. 수동과 자동이 같은 길을 지난다. */
  private count(cast: Cast): void {
    if (cast.counted || !ART_OPEN.has(cast.id)) return;
    cast.counted = true;
    const { skills, record } = this.ctx.player;
    const before = skills.masteryLevel(cast.id);
    const rose = skills.useArt(cast.id, 1);
    record?.(['art', cast.id, 1]);
    if (!rose) return;
    const hidden = DISCIPLINES[cast.id] && skills.masteryLevel(cast.id) === before;
    this.ctx.emit({ type: 'artStage', id: cast.id, stage: skills.artLevel(cast.id) + 1, ...(hidden ? { hidden } : {}) });
  }

  /** 전투 중 trigger가 일어났을 때 장착한 패시브의 숙련도를 올린다. 오른 만큼 능력치도 바로 바뀐다. */
  practice(trigger: PracticeTrigger): void {
    const { skills } = this.ctx.player;
    for (const id of skills.passiveSlots) {
      const rule = id && SKILLS[id].practice;
      if (!rule || rule.trigger !== trigger || (this.practiceLeft.get(id) ?? 0) > 0) continue;
      this.practiceLeft.set(id, rule.interval);
      const before = skills.states[id].mastery;
      this.train(id, 'practice');
      if (skills.states[id].mastery > before) this.ctx.player.refreshStats();
    }
  }

  /** 쓴 횟수를 센다. 화면에는 알리지 않고 무공 창에서만 보여 준다. */
  private drill(id: SkillId, uses: number, hits: number, real: number): void {
    if (uses + hits === 0) return;
    const { skills, record } = this.ctx.player;
    skills.practice(id, uses, hits, real);
    record?.(['train', id, uses, hits, 0, real]);
  }

  private train(id: SkillId, how: TrainKind): void {
    const { skills, record } = this.ctx.player;
    const before = skills.states[id].mastery;
    const gain = skills.train(id, trainGain(id, how));
    if (gain <= 0) return;
    record?.(['train', id, ...TRAIN_KINDS.map((k) => (k === how ? 1 : 0)) as [number, number, number, number]]);
    const level = skills.masteryLevel(id);
    this.ctx.emit({ type: 'mastery', id, gain, ...(level > masteryLevel(before) ? { level } : {}) });
  }

  private damageRate(skill: MartialArt): number {
    const { skills, stats } = this.ctx.player;
    return skills.damageRate(skill.skillId) * (1 + stats.skillDamage);
  }

  private fire(cast: Cast, target: Monster | null): void {
    const { player, map, monsters, shoot } = this.ctx;
    const skill = SKILLS[cast.id];
    if (skill.effect.kind !== 'shot') return;
    const { mastery } = player.skills.states[cast.id];
    const { charge } = skill.effect;
    // 모으는 사이에 쓰러졌거나 멀어졌으면 다른 적을 겨눈다.
    const live = target?.alive && (!charge || dist(player.pos, target.pos) <= skill.range) ? target : findTarget(player.pos, monsters(), skill.range, map());
    const dir = aim(player, live);
    const targets = Math.round(atMastery(skill.effect.targets, mastery));
    player.beginAttack(dir, true);
    shoot(new Projectile({
      kind: charge?.look ?? (skill.effect.interval > 0 ? 'arrow' : 'piercingArrow'), accel: charge?.accel, tier: player.skills.masteryLevel(cast.id),
      pos: player.pos, dir, speed: skill.effect.arrowSpeed, range: skill.range + 1, radius: skill.effect.arrowRadius,
      attack: player.stats.attack * this.damageRate(skill), pierce: targets > 1, maxTargets: targets, cast,
    }));
    // 쏘는 순간에 센다. 겨눌 적이 있었던 것만 실전 수련이다.
    if (DISCIPLINES[cast.id]) this.drill(cast.id, 1, 0, live ? 1 : 0);
    if (live) this.count(cast);
  }

  /** 한 번 휘두른다. 이어 벨 때는 두 동작을 번갈아 쓰고 마지막은 크게 휘두른다. */
  private slash(cast: Cast, target: Monster | null, index: number, last: boolean): void {
    const { player, map, monsters, swing } = this.ctx;
    const skill = SKILLS[cast.id];
    const { effect } = skill;
    if (effect.kind !== 'slash') return;
    const { mastery } = player.skills.states[cast.id];
    const reach = atMastery(effect.reach, mastery);
    const live = target?.alive && dist(player.pos, target.pos) <= reach + target.radius + 1 ? target : findTarget(player.pos, monsters(), reach + 1, map());
    const dir = aim(player, live);
    const heavy = last || index % 2 === 1;
    player.beginAttack(dir, heavy);
    swing({
      source: 'skill', dir, reach, arc: effect.arc, attack: player.stats.attack * this.damageRate(skill), maxTargets: Math.round(atMastery(effect.targets, mastery)),
      splashRate: 1, windup: effect.windup, heavy, cast,
    });
    if (live && dist(player.pos, live.pos) <= reach + live.radius) this.count(cast);
  }

  /** radius 안에서 사이가 막히지 않은 적을 가까운 순서로 */
  private around(radius: number): Monster[] {
    const { player, map, monsters } = this.ctx;
    return monsters()
      .filter((m) => m.alive && dist(player.pos, m.pos) <= radius + m.radius && map().lineClear(player.pos, m.pos, 'shot'))
      .sort((a, b) => dist(player.pos, a.pos) - dist(player.pos, b.pos));
  }

  private nearest(): { m: Monster; d: number } | null {
    const { player, monsters } = this.ctx;
    let best: { m: Monster; d: number } | null = null;
    for (const m of monsters()) {
      if (!m.alive) continue;
      const d = dist(player.pos, m.pos);
      if (!best || d < best.d) best = { m, d };
    }
    return best;
  }

  /** 가까운 적의 반대쪽으로, 적이 없으면 바라보는 방향의 뒤로 물러난다. 막혔으면 비스듬히 비켜난다. */
  private dash(distance: number, evade: number): void {
    const { player, map } = this.ctx;
    const near = this.nearest();
    const toward = near && near.d < 6 && near.d > 1e-3 ? dirTo(player.pos, near.m.pos) : player.facing;
    const back = Math.atan2(-toward.y, -toward.x);
    const angle = [0, 0.5, -0.5, 1, -1, 1.5, -1.5]
      .map((a) => back + a)
      .find((a) => map().lineClear(player.pos, { x: player.pos.x + Math.cos(a) * distance, y: player.pos.y + Math.sin(a) * distance }, 'walk')) ?? back;
    player.beginDash({ x: Math.cos(angle), y: Math.sin(angle) }, distance, evade, { ...toward });
  }

  /** 자동사냥 중 조건에 맞는 무공 하나를 쓴다. 썼으면 true. 아니면 평소처럼 기본 공격이 나간다. */
  autoUse(hunt: AutoHunt, manualMove: boolean): boolean {
    const { skills } = this.ctx.player;
    let best: SkillId | null = null;
    for (const id of skills.slots) {
      if (!id || !skills.states[id].autoUseEnabled || this.ready(SKILLS[id]) !== 'ok') continue;
      if (best && AUTO_ORDER.indexOf(SKILLS[id].skillType) >= AUTO_ORDER.indexOf(SKILLS[best].skillType)) continue;
      if (this.wanted(SKILLS[id], hunt, manualMove)) best = id;
    }
    return best !== null && this.use(best, hunt.target) === 'ok';
  }

  /** 자동으로 쓰기에 알맞은 상황인지 */
  private wanted(skill: MartialArt, hunt: AutoHunt, manualMove: boolean): boolean {
    const { player } = this.ctx;
    const attacking = hunt.state === 'attack' && hunt.target !== null;
    const enemyWithin = (range: number) => (this.nearest()?.d ?? Infinity) <= range;
    switch (skill.effect.kind) {
      case 'shot':
        if (!hunt.target || dist(player.pos, hunt.target.pos) > skill.range) return false;
        // 칼이 닿기 전에 다가가면서도 쏜다. 사이가 막혔으면 쏘지 않는다.
        return attacking || (skill.effect.charge !== undefined && hunt.state === 'chase' && this.ctx.map().lineClear(player.pos, hunt.target.pos, 'shot'));
      case 'slash': {
        const reach = atMastery(skill.effect.reach, player.skills.states[skill.skillId].mastery);
        if (!attacking || dist(player.pos, hunt.target!.pos) > reach + hunt.target!.radius) return false;
        // 넓게 베는 무공은 여럿이 모였거나 강한 적일 때 아껴 쓴다.
        return skill.skillType !== 'area' || hunt.target!.def.rank !== 'normal' || this.around(reach).length >= AUTO_SKILL.areaTargets;
      }
      case 'nova':
        return this.around(atMastery(skill.effect.radius, player.skills.states[skill.skillId].mastery)).length >= AUTO_SKILL.areaTargets
          || this.around(AUTO_SKILL.areaClose).length > 0;
      case 'passive':
        return false;
      case 'shield':
        return !player.shield && enemyWithin(player.hp < player.maxHp * AUTO_SKILL.guardHp ? AUTO_SKILL.combatRange : AUTO_SKILL.guardClose);
      case 'dash':
        return !manualMove && enemyWithin(AUTO_SKILL.dashWithin);
      case 'heal':
        return player.hp < player.maxHp * AUTO_SKILL.healHp || player.mp < player.stats.maxMp * AUTO_SKILL.healMp;
    }
  }
}
