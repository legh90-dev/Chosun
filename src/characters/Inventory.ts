import { BAG_SIZE, EQUIP_SLOTS, GRADES, itemDef, type EquipSlot, type EquipmentItem } from '../data/items';
import { ENHANCED_STATS, enhanceBonus } from '../data/enhance';
import { STAT_KEYS, type StatKey, type Stats } from '../data/stats';

/** 가방 한 칸. 장비는 한 개씩, 나머지는 count만큼 겹쳐 담는다 */
export interface ItemStack {
  /** 가방 안에서 칸을 가리키는 번호. 겹치지 않는다 */
  uid: number;
  itemId: string;
  count: number;
  /** 장비의 강화 단계(data/enhance.ts) */
  enhancementLevel: number;
  /** 창고를 거친 장비의 고유 번호. 다른 캐릭터에게 옮겨도 그대로다 */
  id?: string;
  /** 귀속된 것. 아직 귀속시키는 기능은 없다 */
  bound?: boolean;
  /** 관리자 상점에서 받은 것. 팔거나 창고에 넣을 수 없고, 버릴 수만 있다 */
  granted?: boolean;
}
type Mark = Pick<ItemStack, 'bound' | 'granted'>;
/** 한 칸에 겹칠 수 있는 같은 물건인지 */
const alike = (a: Mark & { itemId: string }, b: Mark & { itemId: string }): boolean => a.itemId === b.itemId && !!a.bound === !!b.bound && !!a.granted === !!b.granted;
/** 있을 때만 적는 속성 */
export const traits = ({ id, bound, granted }: Pick<ItemStack, 'id' | 'bound' | 'granted'>): Pick<ItemStack, 'id' | 'bound' | 'granted'> => ({ ...(id ? { id } : {}), ...(bound ? { bound } : {}), ...(granted ? { granted } : {}) });

/** 강화까지 반영한 장비 한 점의 능력치 */
export function equipmentStats(stack: ItemStack): Partial<Stats> {
  const def = itemDef(stack.itemId) as EquipmentItem;
  const rate = 1 + enhanceBonus(stack.enhancementLevel);
  return Object.fromEntries(Object.entries(def.stats).map(([k, v]) => [k, ENHANCED_STATS.has(k as StatKey) ? v * rate : v]));
}

/** 가방과 장착한 장비 */
export class Inventory {
  items: ItemStack[] = [];
  readonly equipped: Record<EquipSlot, ItemStack | null> = Object.fromEntries(EQUIP_SLOTS.map((s) => [s, null])) as never;
  /** 다음에 붙일 번호 */
  nextUid = 1;

  get freeSlots(): number {
    return BAG_SIZE - this.items.length;
  }

  find(uid: number): ItemStack | undefined {
    return this.items.find((i) => i.uid === uid);
  }

  countOf(itemId: string): number {
    return this.items.reduce((n, i) => n + (i.itemId === itemId ? i.count : 0), 0);
  }

  /** 귀속되거나 지급받은 것과 아닌 것은 겹치지 않는다 */
  canAdd(itemId: string, count = 1, mark: Mark = {}): boolean {
    const { maxStack } = itemDef(itemId);
    const room = maxStack === 1 ? 0 : this.items.reduce((n, i) => n + (alike(i, { ...mark, itemId }) ? maxStack - i.count : 0), 0);
    return room + this.freeSlots * maxStack >= count;
  }

  /** 전부 들어갈 때만 넣는다. */
  add(itemId: string, count = 1, enhancementLevel = 0): boolean {
    return this.insert({ itemId, count, enhancementLevel }, () => this.nextUid++);
  }

  /**
   * 창고에서 꺼낸 것을 속성 그대로 넣는다. 번호는 0보다 작은 쪽으로 붙인다.
   * 기기는 서버의 답을 기다리는 동안에도 주운 것에 nextUid를 붙이므로, 같은 번호가 다른 물건을 가리키지 않게 한다.
   */
  put(stack: Omit<ItemStack, 'uid'>): boolean {
    const worn = Object.values(this.equipped).flatMap((i) => i ?? []);
    let low = Math.min(0, ...[...this.items, ...worn].map((i) => i.uid));
    return this.insert(stack, () => --low);
  }

  private insert(stack: Omit<ItemStack, 'uid'>, uid: () => number): boolean {
    const { itemId, count, enhancementLevel } = stack;
    if (!Number.isInteger(count) || count < 1 || !this.canAdd(itemId, count, stack)) return false;
    const size = itemDef(itemId).maxStack;
    let left = count;
    if (size > 1) {
      for (const i of this.items) {
        if (!alike(i, stack)) continue;
        const moved = Math.min(left, size - i.count);
        i.count += moved;
        left -= moved;
      }
    }
    for (; left > 0; left -= size) this.items.push({ uid: uid(), itemId, count: Math.min(left, size), enhancementLevel, ...traits(stack) });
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

  /** 종류, 등급, 레벨 순으로 가지런히 놓고, 나뉘어 있던 같은 물건을 한 칸에 모은다. 수량은 바뀌지 않는다. */
  sort(): void {
    const merged: ItemStack[] = [];
    for (const stack of this.items) {
      const { maxStack } = itemDef(stack.itemId);
      for (const into of merged) {
        if (maxStack === 1 || stack.count === 0 || !alike(into, stack) || into.count >= maxStack) continue;
        const moved = Math.min(stack.count, maxStack - into.count);
        into.count += moved;
        stack.count -= moved;
      }
      if (stack.count > 0) merged.push(stack);
    }
    const kinds = ['equipment', 'book', 'consumable', 'scroll', 'material'];
    const grades = Object.keys(GRADES);
    this.items = merged.map((stack) => ({ stack, def: itemDef(stack.itemId) })).sort((a, b) =>
      kinds.indexOf(a.def.type) - kinds.indexOf(b.def.type)
      || grades.indexOf(b.def.grade) - grades.indexOf(a.def.grade)
      || b.def.level - a.def.level
      || (a.def.type === 'equipment' && b.def.type === 'equipment' ? EQUIP_SLOTS.indexOf(a.def.slot) - EQUIP_SLOTS.indexOf(b.def.slot) : 0)
      || a.def.name.localeCompare(b.def.name, 'ko')).map(({ stack }) => stack);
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
