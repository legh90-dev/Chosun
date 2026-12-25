import type { Player } from '../characters/Player';
import { classDef } from '../data/classes';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { dirTo, normalize, type Vec2 } from '../systems/math';
import { Projectile } from './Projectile';
import { findTarget } from './targeting';

export type SkillResult = { ok: true; arrow: Projectile | null } | { ok: false; reason: 'cooldown' | 'mp' };

/**
 * 활의 기본 공격. 칼은 combat/Melee.ts가 맡는다. 수동과 자동이 같은 경로를 쓴다.
 * - 수동(버튼/키): 대상이 없어도 바라보는 방향으로 쏜다.
 * - 자동(자동 공격, 자동사냥): 사거리 안에 쏠 수 있는 대상이 있을 때만 쏜다.
 */
export function tryBasicAttack(
  player: Player,
  monsters: readonly Monster[],
  map: CollisionMap,
  manual: boolean,
  auto: boolean,
): Projectile | null {
  if (!player.alive || player.attackCooldown > 0 || (!manual && !auto)) return null;
  const { attack } = classDef(player.classId);
  if (attack.kind !== 'shot') return null;
  const target = findTarget(player.pos, monsters, attack.range, map);
  if (!target && !manual) return null;

  const dir = aim(player, target);
  player.attackCooldown = attack.cooldown / (1 + player.stats.attackSpeed);
  player.beginAttack(dir);
  return new Projectile({
    kind: 'arrow',
    pos: player.pos,
    dir,
    speed: attack.speed,
    range: attack.range + 1,
    radius: attack.radius,
    attack: player.stats.attack,
    pierce: false,
  });
}

/** 직업 기술을 쓸 수 있으면 MP와 재사용 시간을 치른다. 활은 쏠 화살을 돌려주고, 칼은 lunge가 이어서 처리한다. */
export function trySkill(player: Player, monsters: readonly Monster[], map: CollisionMap, lunge?: (target: Monster | null) => void): SkillResult {
  const { basicSkill: skill, attackTime } = classDef(player.classId);
  if (!player.alive || player.skillCooldown > 0) return { ok: false, reason: 'cooldown' };
  if (player.mp < skill.mpCost) return { ok: false, reason: 'mp' };

  const target = findTarget(player.pos, monsters, skill.range, map);
  const dir = aim(player, target);
  player.mp -= skill.mpCost;
  player.skillCooldown = skill.cooldown;
  player.castLock = attackTime;
  player.attackCooldown = Math.max(player.attackCooldown, attackTime);
  if (skill.effect.kind === 'lunge') {
    lunge?.(target);
    return { ok: true, arrow: null };
  }
  player.beginAttack(dir, true);
  return {
    ok: true,
    arrow: new Projectile({
      kind: 'piercingArrow',
      pos: player.pos,
      dir,
      speed: skill.effect.speed,
      range: skill.range,
      radius: skill.effect.radius,
      attack: player.stats.attack * skill.damageRate * (1 + player.stats.skillDamage),
      pierce: true,
    }),
  };
}

export function aim(player: Player, target: Monster | null): Vec2 {
  const dir = target ? dirTo(player.pos, target.pos) : normalize(player.facing);
  // 대상과 완전히 겹쳐 방향이 없으면 바라보는 쪽으로 쏜다.
  return dir.x === 0 && dir.y === 0 ? normalize(player.facing) : dir;
}
