import { WEAPON_EFFECTS, type WeaponEffectId } from '../data/weaponEffects';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { dirTo, dist, type Vec2 } from '../systems/math';

export interface WeaponEffectContext {
  /** 지금 장착한 무기의 효과 */
  equipped: () => WeaponEffectId | null;
  attack: () => number;
  map: () => CollisionMap;
  monsters: () => readonly Monster[];
  rand: () => number;
  /** 효과의 피해. 이 피해로는 특수 효과가 다시 일어나지 않아야 한다 */
  strike: (m: Monster, attack: number, dir: Vec2) => void;
  emit: (e: WeaponEffectEvent) => void;
}
export interface WeaponEffectEvent {
  type: 'weaponEffect';
  id: WeaponEffectId;
  pos: Vec2;
  radius: number;
}

/** 무기 특수 효과의 확률, 재사용 시간, 피해 대상을 정한다. */
export class WeaponEffects {
  private cooldown = 0;

  constructor(private readonly ctx: WeaponEffectContext) {}

  update(dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
  }

  /** 기본 공격이 맞은 직후에 부른다. */
  onBasicHit(m: Monster, crit: boolean, dir: Vec2): void {
    const { ctx } = this;
    const id = ctx.equipped();
    if (!id || this.cooldown > 0) return;
    const { effect, chance, cooldown } = WEAPON_EFFECTS[id];
    if (effect.kind === 'critStrike' && (!crit || !m.alive)) return;
    if (ctx.rand() >= chance) return;
    this.cooldown = cooldown;
    const damage = ctx.attack() * effect.rate;
    if (effect.kind === 'critStrike') {
      ctx.emit({ type: 'weaponEffect', id, pos: { ...m.pos }, radius: 0 });
      ctx.strike(m, damage, dir);
      return;
    }
    const pos = { ...m.pos };
    ctx.emit({ type: 'weaponEffect', id, pos, radius: effect.radius });
    ctx.monsters()
      .filter((o) => o !== m && o.alive && dist(o.pos, pos) <= effect.radius + o.radius && ctx.map().lineClear(pos, o.pos, 'shot'))
      .sort((a, b) => dist(a.pos, pos) - dist(b.pos, pos))
      .slice(0, effect.maxTargets)
      .forEach((o) => ctx.strike(o, damage, dirTo(pos, o.pos)));
  }
}
