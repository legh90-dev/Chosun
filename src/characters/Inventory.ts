import { BAG_SIZE, EQUIP_SLOTS, MAX_STACK, itemDef, type EquipSlot, type EquipmentItem } from '../data/items';
import { STAT_KEYS, type Stats } from '../data/stats';

/** 가방 한 칸. 장비는 한 개씩, 나머지는 count만큼 겹쳐 담는다 */
export interface ItemStack {
  /** 가방 안에서 칸을 가리키는 번호. 겹치지 않는다 */
  uid: number;
  itemId: string;
  count: number;
  /** 장비의 강화 단계. 강화 기능은 아직 없어 늘 0이다 */
  enhancementLevel: number;
}

/** 강화까지 반영한 장비 한 점의 능력치 */
export function equipmentStats(stack: ItemStack): Partial<Stats> {
  const def = itemDef(stack.itemId) as EquipmentItem;
  const rate = 1 + stack.enhancementLevel * def.enhancementBonus;
  return Object.fromEntries(Object.entries(def.stats).map(([k, v]) => [k, v * rate]));
}

/** 가방과 장착한 장비 */
export class Inventory {
  items: ItemStack[] = [];
  readonly equipped: Record<EquipSlot, ItemStack | null> = Object.fromEntries(EQUIP_SLOTS.map((s) => [s, null])) as never;
  private nextUid = 1;

  get freeSlots(): number {
    return BAG_SIZE - this.items.length;
  }

  find(uid: number): ItemStack | undefined {
    return this.items.find((i) => i.uid === uid);
  }

  countOf(itemId: string): number {
    return this.items.reduce((n, i) => n + (i.itemId === itemId ? i.count : 0), 0);
  }

  canAdd(itemId: string, count = 1): boolean {
    if (itemDef(itemId).type === 'equipment') return this.freeSlots >= count;
    const room = this.items.reduce((n, i) => n + (i.itemId === itemId ? MAX_STACK - i.count : 0), 0);
    return room + this.freeSlots * MAX_STACK >= count;
  }

  /** 전부 들어갈 때만 넣는다. */
  add(itemId: string, count = 1, enhancementLevel = 0): boolean {
    if (!Number.isInteger(count) || count < 1 || !this.canAdd(itemId, count)) return false;
    const size = itemDef(itemId).type === 'equipment' ? 1 : MAX_STACK;
    let left = count;
    if (size > 1) {
      for (const i of this.items) {
        if (i.itemId !== itemId) continue;
        const moved = Math.min(left, MAX_STACK - i.count);
        i.count += moved;
        left -= moved;
      }
    }
    for (; left > 0; left -= size) this.items.push({ uid: this.nextUid++, itemId, count: Math.min(left, size), enhancementLevel });
    return true;
  }

  /** 칸에서 count개를 뺀다. 모자라면 아무것도 바꾸지 않는다. */
  remove(uid: number, count = 1): boolean {
    const stack = this.find(uid);
    if (!stack || !Number.isInteger(count) || count < 1 || count > stack.count) return false;
    stack.count -= count;
    if (stack.count === 0) this.items = this.items.filter((i) => i !== stack);
    return true;
  }

  /** 가방의 장비를 장착한다. 끼고 있던 장비는 그 자리로 돌아온다. */
  equip(uid: number): boolean {
    const index = this.items.findIndex((i) => i.uid === uid);
    const stack = this.items[index];
    const def = stack && itemDef(stack.itemId);
    if (def?.type !== 'equipment') return false;
    const old = this.equipped[def.slot];
    this.items.splice(index, 1, ...(old ? [old] : []));
    this.equipped[def.slot] = stack;
    return true;
  }

  /** 가방에 빈칸이 있을 때만 벗는다. */
  unequip(slot: EquipSlot): boolean {
    const stack = this.equipped[slot];
    if (!stack || this.freeSlots < 1) return false;
    this.equipped[slot] = null;
    this.items.push(stack);
    return true;
  }

  /** 장착한 장비의 능력치 합 */
  bonus(): Partial<Stats> {
    const sum: Partial<Stats> = {};
    for (const slot of EQUIP_SLOTS) {
      const stack = this.equipped[slot];
      if (!stack) continue;
      const stats = equipmentStats(stack);
      for (const k of STAT_KEYS) if (stats[k]) sum[k] = (sum[k] ?? 0) + stats[k];
    }
    return sum;
  }
}
