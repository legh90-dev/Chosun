import type { Player } from '../characters/Player';
import { itemDef } from '../data/items';
import { POTION_BELOW, POTION_LOW, VITALS, potionDefaults, potionsFor, type PotionConfig, type Vital } from '../data/potions';
import { useItem, type UseResult } from './actions';

export type PotionEvent =
  /** auto면 자동으로 마신 것 */
  | { type: 'potion'; stat: Vital; itemId: string; amount: number; left: number; auto: boolean }
  /** 자동으로 마실 물약이 얼마 남지 않았거나(left) 떨어졌다(0) */
  | { type: 'potionLow'; stat: Vital; itemId: string; left: number };

/** HP와 MP가 모자라면 정해 둔 물약을 스스로 마신다. 설정은 캐릭터마다 따로 저장한다. */
export class AutoPotion {
  readonly config: PotionConfig = potionDefaults();
  /** 이미 알린 수량. 다시 채우면 새로 알린다 */
  private readonly warned: Record<Vital, number> = { hp: Infinity, mp: Infinity };

  constructor(
    private readonly player: Player,
    private readonly emit: (e: PotionEvent) => void,
  ) {}

  toggle(stat: Vital): void {
    this.config[stat].on = !this.config[stat].on;
    this.warned[stat] = Infinity;
  }

  /** 자동으로 마실 물약을 정한다. 그 종류를 채우지 않는 물건이면 거절한다. */
  choose(stat: Vital, itemId: string): boolean {
    if (!potionsFor(stat).some((p) => p.id === itemId)) return false;
    this.config[stat].item = itemId;
    this.warned[stat] = Infinity;
    return true;
  }

  count(stat: Vital): number {
    return this.player.inventory.countOf(this.config[stat].item);
  }

  /** 정해 둔 물약을 지금 한 병 마신다. */
  drink(stat: Vital, auto = false): UseResult {
    const { player } = this;
    const { item } = this.config[stat];
    const stack = player.inventory.items.find((i) => i.itemId === item);
    if (!stack) return 'invalid';
    if (player.potionLeft[stat] > 0) return 'cooldown';
    const before = player[stat];
    const result = useItem(player, stack.uid);
    if (result === 'ok') this.emit({ type: 'potion', stat, itemId: item, amount: Math.round(player[stat] - before), left: this.count(stat), auto });
    return result;
  }

  update(dt: number): void {
    const { player } = this;
    for (const stat of VITALS) {
      player.potionLeft[stat] = Math.max(0, player.potionLeft[stat] - dt);
      const { on, item } = this.config[stat];
      if (!on || !player.alive) continue;
      const max = stat === 'hp' ? player.maxHp : player.stats.maxMp;
      const thirsty = player[stat] <= max * POTION_BELOW[stat];
      if (thirsty && player.level >= itemDef(item).level) this.drink(stat, true);
      this.warn(stat, thirsty);
    }
  }

  /** 얼마 남지 않았을 때 한 번, 떨어진 채로 필요해졌을 때 한 번 알린다. */
  private warn(stat: Vital, thirsty: boolean): void {
    const left = this.count(stat);
    if (left > POTION_LOW) {
      this.warned[stat] = Infinity;
      return;
    }
    const level = left === 0 ? 0 : POTION_LOW;
    if (level >= this.warned[stat] || (left === 0 && !thirsty)) return;
    this.warned[stat] = level;
    this.emit({ type: 'potionLow', stat, itemId: this.config[stat].item, left });
  }
}
