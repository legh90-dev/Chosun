import type { Inventory } from '../characters/Inventory';
import { ITEMS, type EquipSlot, type Grade, type ItemDef, type ItemType } from '../data/items';

export interface ItemFilter {
  text: string;
  grade: Grade | null;
  type: ItemType | null;
  slot: EquipSlot | null;
}
/** 조건에 맞는 아이템 전부. 등급이나 레벨로 숨기지 않는다. */
export function searchItems({ text, grade, type, slot }: ItemFilter): ItemDef[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return [...ITEMS.values()].filter((i) =>
    (!grade || i.grade === grade) && (!type || i.type === type) && (!slot || (i.type === 'equipment' && i.slot === slot))
    && words.every((w) => i.name.toLowerCase().includes(w) || i.id.toLowerCase().includes(w)));
}

/** 한 번에 받을 수 있는 수. DB의 grant_commit도 같은 한도를 본다 */
export const MAX_GRANT = 9999;
/** denied는 관리자가 아닐 때. 관리자인지는 서버만 정한다 */
export type AdminGrantResult = 'ok' | 'denied' | 'invalid' | 'full';
export interface GrantAnswer { result: AdminGrantResult }

/**
 * 관리자 상점에서 받은 것을 가방에 넣는다. 온라인의 서버만 부르며, 값은 받지 않는다.
 * 지급품(granted)은 팔 수도 창고에 넣을 수도 없다. 귀속(bound)도 함께 적어 장터에 올리지 못하고 보통 물건과 겹치지 않게 한다.
 */
export function grantItem(inventory: Inventory, itemId: string, count: number): AdminGrantResult {
  if (!ITEMS.has(itemId) || !Number.isInteger(count) || count < 1 || count > MAX_GRANT) return 'invalid';
  return inventory.put({ itemId, count, enhancementLevel: 0, bound: true, granted: true }) ? 'ok' : 'full';
}
