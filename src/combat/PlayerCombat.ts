import type { Player } from '../characters/Player';
import { PLAYER } from '../data/player';
import { PIERCING_SHOT } from '../data/skills';
import type { Monster } from '../monsters/Monster';
import type { CollisionMap } from '../systems/CollisionMap';
import { dirTo, normalize, type Vec2 } from '../systems/math';
import { Projectile } from './Projectile';
import { findTarget } from './targeting';

export type SkillResult = { ok: true; arrow: Projectile } | { ok: false; reason: 'cooldown' | 'mp' };

/**
 * 기본 공격. 수동과 자동이 같은 경로를 쓴다.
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
  const target = findTarget(player.pos, monsters, PLAYER.attackRange, map);
  if (!target && !manual) return null;

  const dir = aim(player, target);
  player.attackCooldown = PLAYER.attackCooldown / (1 + player.stats.attackSpeed);
  player.beginShoot(dir);
  return new Projectile({
    kind: 'arrow',
    pos: player.pos,
    dir,
    speed: PLAYER.arrowSpeed,
    range: PLAYER.attackRange + 1,
    radius: PLAYER.arrowRadius,
    attack: player.stats.attack,
    pierce: false,
  });
}

export function trySkill(player: Player, monsters: readonly Monster[], map: CollisionMap): SkillResult {
  const skill = PIERCING_SHOT;
  if (!player.alive || player.skillCooldown > 0) return { ok: false, reason: 'cooldown' };
  if (player.mp < skill.mpCost) return { ok: false, reason: 'mp' };

  const dir = aim(player, findTarget(player.pos, monsters, skill.range, map));
  player.mp -= skill.mpCost;
  player.skillCooldown = skill.cooldown;
  player.castLock = PLAYER.attackAnimTime;
  player.attackCooldown = Math.max(player.attackCooldown, PLAYER.attackAnimTime);
  player.beginShoot(dir, true);
  return {
    ok: true,
    arrow: new Projectile({
      kind: 'piercingArrow',
      pos: player.pos,
      dir,
      speed: skill.arrowSpeed,
      range: skill.range,
      radius: skill.arrowRadius,
      attack: player.stats.attack * skill.damageRate,
      pierce: true,
    }),
  };
}

export function aim(player: Player, target: Monster | null): Vec2 {
  const dir = target ? dirTo(player.pos, target.pos) : normalize(player.facing);
  // 대상과 완전히 겹쳐 방향이 없으면 바라보는 쪽으로 쏜다.
  return dir.x === 0 && dir.y === 0 ? normalize(player.facing) : dir;
}
