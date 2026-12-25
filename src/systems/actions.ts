import type { Player } from '../characters/Player';
import { itemDef, type EquipSlot } from '../data/items';

export type UseResult = 'ok' | 'level' | 'learned' | 'useless' | 'full' | 'dead' | 'invalid';

/** 가방의 아이템을 쓴다. 장비는 장착하고, 비법서는 익히고, 약은 마신다. */
export function useItem(player: Player, uid: number): UseResult {
  const stack = player.inventory.find(uid);
  if (!stack) return 'invalid';
  if (!player.alive) return 'dead';
  const def = itemDef(stack.itemId);
  if (player.level < def.level) return 'level';
  switch (def.type) {
    case 'equipment':
      player.inventory.equip(uid);
      player.refreshStats();
      return 'ok';
    case 'book':
      if (!player.skills.learn(def.skill)) return 'learned';
      player.inventory.remove(uid);
      return 'ok';
    case 'consumable': {
      const { stat, rate } = def.restore;
      if (player[stat] >= (stat === 'hp' ? player.maxHp : player.stats.maxMp)) return 'useless';
      player.restore(stat, rate);
      player.inventory.remove(uid);
      return 'ok';
    }
    case 'material':
      return 'invalid';
  }
}

export function takeOff(player: Player, slot: EquipSlot): UseResult {
  if (!player.inventory.equipped[slot]) return 'invalid';
  if (!player.inventory.unequip(slot)) return 'full';
  player.refreshStats();
  return 'ok';
}
