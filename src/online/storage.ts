import type { Inventory, ItemStack } from '../characters/Inventory';
import { ITEMS } from '../data/items';

/** 계정 공유 창고의 칸 수. 100칸을 넘지 않는지는 DB도 따로 확인한다 */
export const STORAGE_SIZE = 100;
/** 한 번에 옮길 수 있는 가짓수 */
export const MAX_MOVES = 100;

/** 창고의 한 칸 */
export interface StoredItem {
  id: string;
  itemId: string;
  count: number;
  enhancementLevel: number;
  bound: boolean;
  /** 장마당에 올려 둔 것. 장마당은 아직 없어 늘 false다 */
  listed: boolean;
  /** 넣은 때와, 같은 아이템을 마지막으로 꺼낸 때(ms). 꺼낸 적이 없으면 0 */
  inAt: number;
  outAt: number;
}
/** 가방의 uid 칸에서 넣거나, 창고의 id 칸에서 꺼낸다 */
export type StorageMove = ['in', uid: number, count: number] | ['out', id: string, count: number];
export type MoveResult = 'ok' | 'missing' | 'worn' | 'count' | 'listed' | 'granted' | 'storage_full' | 'bag_full';
/** 옮긴 기록 한 줄 */
export interface MoveLog { kind: 'in' | 'out'; itemId: string; count: number; enhancementLevel: number; bound: boolean; item: string | null }

export function readMoves(v: unknown): StorageMove[] | null {
  if (!Array.isArray(v) || v.length > MAX_MOVES) return null;
  const good = (m: unknown): boolean => Array.isArray(m) && m.length === 3 && Number.isSafeInteger(m[2]) && ((m[0] === 'in' && Number.isSafeInteger(m[1])) || (m[0] === 'out' && typeof m[1] === 'string'));
  return v.every(good) ? (v as StorageMove[]) : null;
}

const alike = (a: { itemId: string; bound?: boolean }, b: { itemId: string; bound?: boolean }): boolean => a.itemId === b.itemId && !!a.bound === !!b.bound;

/**
 * 창고와 가방 사이를 옮긴다. 서버에서만 부른다.
 * ok가 아니면 bag과 stored가 중간까지 바뀌어 있을 수 있으므로 저장하지 말고 버린다.
 */
export function applyMoves(bag: Inventory, stored: StoredItem[], moves: readonly StorageMove[], now: number, newId: () => string): { result: MoveResult; stored: StoredItem[]; log: MoveLog[] } {
  let items = stored.map((i) => ({ ...i }));
  const log: MoveLog[] = [];
  const end = (result: MoveResult) => ({ result, stored: items, log });
  for (const [kind, at, count] of moves) {
    if (kind === 'in') {
      const stack = bag.find(at as number);
      if (!stack) return end(Object.values(bag.equipped).some((e) => e?.uid === at) ? 'worn' : 'missing');
      if (count < 1 || count > stack.count) return end('count');
      // 관리자 상점의 지급품은 받은 캐릭터만 쓴다.
      if (stack.granted) return end('granted');
      const { itemId, enhancementLevel } = stack;
      const bound = stack.bound === true;
      const size = ITEMS.get(itemId)!.maxStack;
      let left = count;
      if (size > 1) for (const into of items) {
        if (into.listed || !alike(into, stack) || into.count >= size || left === 0) continue;
        const moved = Math.min(left, size - into.count);
        into.count += moved;
        into.inAt = now;
        left -= moved;
      }
      const item = size === 1 ? stack.id ?? newId() : null;
      for (; left > 0; left -= size) {
        if (items.length >= STORAGE_SIZE) return end('storage_full');
        items.push({ id: item ?? newId(), itemId, count: Math.min(left, size), enhancementLevel, bound, listed: false, inAt: now, outAt: 0 });
      }
      bag.remove(stack.uid, count);
      log.push({ kind, itemId, count, enhancementLevel, bound, item });
    } else {
      const from = items.find((i) => i.id === at);
      if (!from) return end('missing');
      if (from.listed) return end('listed');
      if (count < 1 || count > from.count) return end('count');
      const { itemId, enhancementLevel, bound, id } = from;
      const gear = ITEMS.get(itemId)!.maxStack === 1;
      const stack: Omit<ItemStack, 'uid'> = { itemId, count, enhancementLevel, ...(bound ? { bound } : {}), ...(gear ? { id } : {}) };
      if (!bag.put(stack)) return end('bag_full');
      from.count -= count;
      items = items.filter((i) => i.count > 0);
      log.push({ kind, itemId, count, enhancementLevel, bound, item: gear ? id : null });
    }
  }
  return end('ok');
}

/** 바뀐 칸만 추린다 */
export function storageChange(before: readonly StoredItem[], after: readonly StoredItem[]): { gone: string[]; kept: StoredItem[] } {
  const old = new Map(before.map((i) => [i.id, i]));
  const left = new Set(after.map((i) => i.id));
  return {
    gone: before.filter((i) => !left.has(i.id)).map((i) => i.id),
    kept: after.filter((i) => { const o = old.get(i.id); return !o || o.count !== i.count || o.inAt !== i.inAt; }),
  };
}
