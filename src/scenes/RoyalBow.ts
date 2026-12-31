import type { Player } from '../characters/Player';
import type { Projectile } from '../combat/Projectile';
import { itemDef, type EquipmentItem } from '../data/items';
import type { Vec2 } from '../systems/math';
import { isRich } from './artRise';
import type { CombatEffects } from './CombatEffects';
import { effectLevel } from './effectLevel';

const GOLD = 0xffcf66;
const PALE = 0xfff0b8;
const BLUE = 0x5aa8ff;
/** 잔상을 남기는 간격(px). 간단히에서는 화살 그림에 들어 있는 꼬리만 보인다 */
const GAP = { high: 34, medium: 52, low: 0 } as const;
/** 잔상은 화살의 몸을 덮지 않도록 꼬리 쪽에 남긴다(px) */
const BEHIND = 34;
const SHARDS = { high: 4, medium: 2, low: 0 } as const;

interface Flight { x: number; y: number; way: number; marks: number }

/**
 * 태조의 궁을 들었을 때의 기본 공격. 늘 쓰는 화살과 타격 빛을 전용 그림으로 바꿔 그리고, 세기에 따라 꾸밈을 더한다.
 * 이미 날고 있는 화살을 읽기만 하므로 피해, 사거리, 공격 속도, 맞는 때에는 아무것도 하지 않는다. 손으로 쏘든 자동사냥이든 같은 곳을 지난다.
 */
export class RoyalBow {
  private readonly flying = new Map<Projectile, Flight>();
  /** 마지막으로 화살을 그렸을 때까지 일어난 공격의 수 */
  private seen = 0;

  constructor(private readonly effects: CombatEffects) {}

  static worn(player: Player): boolean {
    const { weapon } = player.inventory.equipped;
    return weapon !== null && (itemDef(weapon.itemId) as EquipmentItem).appearanceId === 'taejoBow';
  }

  /** 무공으로 쏜 화살에는 기록(cast)이 있고, 직업 기술의 화살은 종류가 다르다 */
  private static basic(shot: Projectile): boolean {
    return shot.kind === 'arrow' && !shot.cast;
  }

  /** 새 화살이 기본 공격이면 맡는다. 쏜 뒤에 활을 바꿔도 끝까지 같은 모습으로 난다 */
  launch(shot: Projectile, player: Player, x: number, y: number, angle: number): boolean {
    if (!RoyalBow.basic(shot) || !RoyalBow.worn(player)) return false;
    this.flying.set(shot, { x, y, way: 0, marks: 0 });
    const { effects } = this;
    const [mx, my] = [x + Math.cos(angle) * 34, y + Math.sin(angle) * 30];
    effects.flash('glow', mx, my, { from: 0.4, to: 1.15, duration: 150, tint: GOLD });
    if (!isRich(effects)) return true;
    effects.flash('bowRing', mx, my, { from: 0.18, to: 0.46, duration: 240, rotation: angle, tint: GOLD, alpha: 0.85 });
    if (effectLevel() === 'high') effects.flash('bowRing', mx, my, { from: 0.26, to: 0.62, duration: 300, rotation: angle, tint: BLUE, alpha: 0.5 });
    return true;
  }

  /** 지나온 길에 금빛을 고르게 남긴다. 맡은 화살이면 true */
  fly(shot: Projectile, x: number, y: number, footY: number): boolean {
    const f = this.flying.get(shot);
    if (!f) return false;
    const { effects } = this;
    const gap = GAP[effectLevel()];
    const [dx, dy] = [x - f.x, y - f.y];
    const moved = Math.hypot(dx, dy);
    if (gap && moved > 0) {
      const angle = Math.atan2(dy, dx);
      // 화면이 끊겨 멀리 건너뛰어도 한 번에 셋까지만 그린다
      for (let n = 0; n < 3 && f.marks * gap + BEHIND <= f.way + moved && isRich(effects); n++, f.marks++) {
        const t = Math.max(0, (f.marks * gap + BEHIND - f.way) / moved);
        const [px, py] = [f.x + dx * t - Math.cos(angle) * BEHIND, f.y + dy * t - Math.sin(angle) * BEHIND];
        effects.flash('bladeLance', px, py, { from: 0.42, to: 0.18, duration: 260, rotation: angle, tint: f.marks % 3 === 2 ? PALE : GOLD, alpha: 0.6, depth: footY });
        if (gap > GAP.high) continue;
        const wave = Math.sin(f.marks * 1.25) * 9;
        effects.flash('glow', px - Math.sin(angle) * wave, py + Math.cos(angle) * wave, { from: 0.26, to: 0.06, duration: 300, tint: f.marks % 2 ? BLUE : GOLD, depth: footY + (f.marks % 2 ? 2 : 0) });
      }
      f.marks = Math.max(f.marks, Math.floor((f.way + moved - BEHIND) / gap));
    }
    f.way += moved;
    f.x = x;
    f.y = y;
    return true;
  }

  /** 이번 장면의 화살을 모두 그린 뒤에 부른다 */
  settle(player: Player): void {
    this.seen = player.animSerial;
    for (const shot of this.flying.keys()) if (!shot.alive) this.flying.delete(shot);
  }

  /** 맡은 화살이 적을 맞혔다. dir은 화살이 가진 방향 그대로다. 그렸으면 true이고, 보통 타격 빛은 그리지 않아도 된다 */
  hit(dir: Vec2, player: Player, x: number, y: number, angle: number, crit: boolean): boolean {
    if (!this.mine(dir, player)) return false;
    const { effects } = this;
    const level = effectLevel();
    // 여럿이 겹쳐도 하얗게 뭉치지 않도록 그림의 색을 그대로 얹는다
    effects.flash('bowRoyalHit', x, y, { from: crit ? 0.5 : 0.36, to: crit ? 1 : 0.76, duration: crit ? 360 : 300, rotation: angle, additive: false });
    if (crit) effects.flash('critBurst', x, y, { from: 0.3, to: 0.7, duration: 240, rotation: angle, tint: 0xffe0a0, alpha: 0.8 });
    if (!isRich(effects)) return true;
    // 화살이 꿰뚫은 고리. 날아온 방향에 곧게 서므로 터지기보다 지나간 듯 보인다
    const [bx, by] = [Math.cos(angle), Math.sin(angle)];
    effects.flash('bowRing', x, y, { from: 0.2, to: crit ? 0.7 : 0.52, duration: 300, rotation: angle, toX: x + bx * 26, toY: y + by * 26, tint: GOLD, alpha: 0.75 });
    if (level === 'high') effects.flash('bowRing', x, y, { from: 0.25, to: crit ? 0.9 : 0.68, duration: 360, rotation: angle, toX: x + bx * 40, toY: y + by * 40, tint: BLUE, alpha: 0.45 });
    effects.shards(SHARDS[level], x, y, true);
    return true;
  }

  private mine(dir: Vec2, player: Player): boolean {
    for (const shot of this.flying.keys()) if (shot.dir === dir) return true;
    // 코앞의 적은 화살이 한 번도 그려지기 전에 맞는다. 방금 쏜 기본 공격과 방향이 같으면 그 화살이다
    return player.animSerial !== this.seen && player.anim === 'shoot' && player.facing.x === dir.x && player.facing.y === dir.y && RoyalBow.worn(player);
  }
}
