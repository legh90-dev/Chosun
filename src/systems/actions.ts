import type { Player } from '../characters/Player';
import { ATTRIBUTE_KEYS, noAttributes, spentPoints, type Attributes } from '../data/attributes';
import { itemDef, usableBy, type EquipSlot } from '../data/items';
import { POTION_COOLDOWN } from '../data/potions';
import type { SkillId } from '../data/skills';
import { levelFree } from './adminShop';

export type UseResult = 'ok' | 'class' | 'cooldown' | 'level' | 'learned' | 'useless' | 'full' | 'dead' | 'invalid' | 'unlearned' | 'storage' | 'unspent';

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
  if (player.level < def.level && !ignoreLevel && !levelFree(stack)) return 'level';
  switch (def.type) {
    case 'equipment':
      player.inventory.equip(uid);
      player.refreshStats();
      player.record?.(['use', uid]);
      return 'ok';
    case 'book':
      if (!player.skills.learn(def.skill)) return 'learned';
      player.inventory.remove(uid);
      player.record?.(['use', uid]);
      return 'ok';
    case 'consumable': {
      // 스텟을 되돌리는 약은 저장까지 확인해야 하므로 resetAttributes로만 쓴다.
      if (!def.restore) return 'invalid';
      const { stat, rate } = def.restore;
      if (player[stat] >= (stat === 'hp' ? player.maxHp : player.stats.maxMp)) return 'useless';
      player.restore(stat, rate);
      player.inventory.remove(uid);
      player.potionLeft[stat] = POTION_COOLDOWN;
      player.record?.(['drink', uid]);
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
  player.record?.(['off', slot]);
  return 'ok';
}

/** 관리자 상점의 지급품을 버린다. 팔거나 옮길 수 없으므로 가방을 비우는 길이다. 다른 아이템은 버릴 수 없다. */
export function discard(player: Player, uid: number, count: number): UseResult {
  if (!player.inventory.find(uid)?.granted || !player.inventory.remove(uid, count)) return 'invalid';
  player.record?.(['discard', uid, count]);
  return 'ok';
}

export function sortBag(player: Player): void {
  player.inventory.sort();
  player.record?.(['sort']);
}

/** 무공을 slot번 칸에 장착한다. 패시브는 장착하는 순간 능력치에 더해진다. */
export function equipSkill(player: Player, id: SkillId, slot: number): UseResult {
  if (!player.skills.states[id].isLearned) return 'unlearned';
  if (!player.skills.equip(id, slot)) return 'invalid';
  player.refreshStats();
  player.record?.(['skill', id, slot]);
  return 'ok';
}

export function unequipSkill(player: Player, id: SkillId): UseResult {
  if (!player.skills.unequip(id)) return 'invalid';
  player.refreshStats();
  player.record?.(['skill', id, -1]);
  return 'ok';
}

/** 장착했으면 빼고, 아니면 빈 칸에 장착한다. */
export function toggleSkill(player: Player, id: SkillId): UseResult {
  if (player.skills.isEquipped(id)) return unequipSkill(player, id);
  if (!player.skills.states[id].isLearned) return 'unlearned';
  const slot = player.skills.slotsFor(id).indexOf(null);
  return slot < 0 ? 'full' : equipSkill(player, id, slot);
}

/**
 * 고른 만큼 스텟에 투자하고 곧바로 저장한다. 투자는 되돌릴 수 없으므로 저장하지 못했으면 없던 일로 한다.
 * save는 저장이 끝났으면 true를 돌려준다.
 */
export function investAttributes(player: Player, plan: Readonly<Attributes>, save: () => boolean): UseResult {
  const total = spentPoints(plan);
  if (total < 1 || total > player.pointsLeft || !ATTRIBUTE_KEYS.every((k) => Number.isSafeInteger(plan[k]) && plan[k] >= 0)) return 'invalid';
  const before = player.attributes;
  const next = noAttributes();
  for (const k of ATTRIBUTE_KEYS) next[k] = before[k] + plan[k];
  player.attributes = next;
  player.refreshStats();
  if (save()) {
    player.record?.(['invest', { ...plan }]);
    return 'ok';
  }
  player.attributes = before;
  player.refreshStats();
  return 'storage';
}

/** 환골탈태단 한 알로 투자한 포인트를 모두 돌려받는다. 저장하지 못했으면 약과 투자를 모두 되돌린다. */
export function resetAttributes(player: Player, uid: number, save: () => boolean): UseResult {
  const { inventory } = player;
  const stack = inventory.find(uid);
  const def = stack && itemDef(stack.itemId);
  if (!stack || def?.type !== 'consumable' || def.restore) return 'invalid';
  if (!player.alive) return 'dead';
  if (spentPoints(player.attributes) === 0) return 'unspent';
  const before = player.attributes;
  const [items, count] = [inventory.items, stack.count];
  const { hp, mp } = player;
  player.attributes = noAttributes();
  inventory.remove(uid);
  player.refreshStats();
  if (save()) {
    player.record?.(['reset', uid]);
    return 'ok';
  }
  player.attributes = before;
  stack.count = count;
  inventory.items = items;
  player.refreshStats();
  player.hp = hp;
  player.mp = mp;
  return 'storage';
}
