import type { Player } from '../characters/Player';
import { itemDef, usableBy, type EquipSlot } from '../data/items';
import { POTION_COOLDOWN } from '../data/potions';
import type { SkillId } from '../data/skills';

export type UseResult = 'ok' | 'class' | 'cooldown' | 'level' | 'learned' | 'useless' | 'full' | 'dead' | 'invalid' | 'unlearned';

/**
 * 가방의 아이템을 쓴다. 장비는 장착하고, 비법서는 익히고, 약은 마신다. 주문서는 World.useScroll로 쓴다.
 * ignoreLevel은 개발자 테스트에서만 켠다(DevShop.ignoreLevel).
 */
export function useItem(player: Player, uid: number, ignoreLevel = false): UseResult {
  const stack = player.inventory.find(uid);
  if (!stack) return 'invalid';
  if (!player.alive) return 'dead';
  const def = itemDef(stack.itemId);
  // 레벨 제한과 달리 직업 제한은 시험용 설정으로도 풀리지 않는다. 다른 직업의 동작에는 그 무기의 그림이 없다.
  if (!usableBy(def, player.classId)) return 'class';
  if (player.level < def.level && !ignoreLevel) return 'level';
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
      player.potionLeft[stat] = POTION_COOLDOWN;
      return 'ok';
    }
    case 'scroll':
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

/** 무공을 slot번 칸에 장착한다. 패시브는 장착하는 순간 능력치에 더해진다. */
export function equipSkill(player: Player, id: SkillId, slot: number): UseResult {
  if (!player.skills.states[id].isLearned) return 'unlearned';
  if (!player.skills.equip(id, slot)) return 'invalid';
  player.refreshStats();
  return 'ok';
}

export function unequipSkill(player: Player, id: SkillId): UseResult {
  if (!player.skills.unequip(id)) return 'invalid';
  player.refreshStats();
  return 'ok';
}

/** 장착했으면 빼고, 아니면 빈 칸에 장착한다. */
export function toggleSkill(player: Player, id: SkillId): UseResult {
  if (player.skills.isEquipped(id)) return unequipSkill(player, id);
  if (!player.skills.states[id].isLearned) return 'unlearned';
  const slot = player.skills.slotsFor(id).indexOf(null);
  return slot < 0 ? 'full' : equipSkill(player, id, slot);
}
