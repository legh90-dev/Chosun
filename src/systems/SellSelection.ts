import type { ItemStack } from '../characters/Inventory';
import { bulkSellKind, itemDef, sellPrice } from '../data/items';

export type PickResult = 'ok' | 'locked' | 'protected';

/**
 * 여러 아이템을 골라 파는 동안의 선택. 화면에만 있고 저장하지 않으므로, 고르는 도중에 새로고침해도 아이템은 그대로다.
 * 칸 번호(uid)만 기억하고 수량과 값은 늘 지금 가방에서 읽는다.
 */
export class SellSelection {
  active = false;
  /** 희귀 이상과 비법서도 고를 수 있게 할지. 선택 모드를 시작할 때마다 꺼진다 */
  allowPrecious = false;
  private readonly uids = new Set<number>();
  /** Shift로 범위를 고를 때의 시작 칸 */
  private last = 0;

  start(): void {
    this.active = true;
    this.allowPrecious = false;
    this.uids.clear();
    this.last = 0;
  }

  stop(): void {
    this.active = false;
    this.uids.clear();
  }

  has(uid: number): boolean {
    return this.uids.has(uid);
  }

  /** locked는 희귀 이상이라 잠긴 것, protected는 어떤 경우에도 팔 수 없는 것 */
  check(stack: ItemStack): PickResult {
    const kind = bulkSellKind(itemDef(stack.itemId), stack.enhancementLevel, stack.granted);
    return kind === 'never' ? 'protected' : kind === 'precious' && !this.allowPrecious ? 'locked' : 'ok';
  }

  toggle(stack: ItemStack): PickResult {
    if (this.uids.delete(stack.uid)) return 'ok';
    const result = this.check(stack);
    if (result === 'ok') {
      this.uids.add(stack.uid);
      this.last = stack.uid;
    }
    return result;
  }

  /** 지난번에 고른 칸부터 이 칸까지 고른다. 팔 수 없는 것은 건너뛴다. */
  extend(list: readonly ItemStack[], to: ItemStack): PickResult {
    const from = list.findIndex((i) => i.uid === this.last);
    const end = list.indexOf(to);
    if (from < 0) return this.toggle(to);
    for (const i of list.slice(Math.min(from, end), Math.max(from, end) + 1)) if (this.check(i) === 'ok') this.uids.add(i.uid);
    return this.check(to);
  }

  /** 일반과 고급만 모두 고른다. 귀한 것은 하나씩 직접 골라야 한다. */
  selectAll(list: readonly ItemStack[]): void {
    for (const i of list) if (bulkSellKind(itemDef(i.itemId), i.enhancementLevel, i.granted) === 'normal') this.uids.add(i.uid);
  }

  clear(): void {
    this.uids.clear();
  }

  setAllowPrecious(on: boolean, bag: readonly ItemStack[]): void {
    this.allowPrecious = on;
    if (!on) for (const i of bag) if (bulkSellKind(itemDef(i.itemId), i.enhancementLevel, i.granted) !== 'normal') this.uids.delete(i.uid);
  }

  /** 지금 가방에 남아 있는 것만 추려, 팔 목록과 합계를 만든다. 장착하거나 써 버린 것은 빠진다. */
  summary(bag: readonly ItemStack[]): { picks: { uid: number; count: number }[]; count: number; gold: number; precious: ItemStack[] } {
    const stacks = bag.filter((i) => this.uids.has(i.uid) && this.check(i) === 'ok');
    this.uids.clear();
    for (const i of stacks) this.uids.add(i.uid);
    return {
      picks: stacks.map(({ uid, count }) => ({ uid, count })),
      count: stacks.reduce((n, i) => n + i.count, 0),
      gold: stacks.reduce((n, i) => n + sellPrice(itemDef(i.itemId)) * i.count, 0),
      precious: stacks.filter((i) => bulkSellKind(itemDef(i.itemId), i.enhancementLevel, i.granted) === 'precious'),
    };
  }
}
