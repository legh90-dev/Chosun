import type { ItemStack } from '../characters/Inventory';
import type { Player } from '../characters/Player';
import { ENHANCE_ITEM, enhanceQuote, enhanceable } from '../data/enhance';

/** changed는 화면에서 본 단계와 실제 단계가 다를 때 */
export type ForgeResult = 'ok' | 'missing' | 'changed' | 'max' | 'useless' | 'gold' | 'iron';
/** 한 번의 시도로 일어난 일 */
export interface ForgeTry { itemId: string; from: number; to: number; success: boolean; chance: number; roll: number; gold: number; iron: number }

/** 차고 있는 것과 가방에 있는 것에서 찾는다 */
export function findGear({ inventory }: Player, uid: number): ItemStack | undefined {
  return Object.values(inventory.equipped).find((i) => i?.uid === uid) ?? inventory.find(uid);
}

export function checkForge(player: Player, uid: number, seen?: number): ForgeResult {
  const stack = findGear(player, uid);
  if (!stack) return 'missing';
  if (seen !== undefined && seen !== stack.enhancementLevel) return 'changed';
  if (!enhanceable(stack.itemId)) return 'useless';
  const quote = enhanceQuote(stack);
  if (!quote) return 'max';
  if (player.gold < quote.gold) return 'gold';
  return player.inventory.countOf(ENHANCE_ITEM) < quote.iron ? 'iron' : 'ok';
}

/** 골드와 운철을 내고 한 번 두드린다. 온라인에서는 서버만 부른다. */
export function forge(player: Player, uid: number, seen: number, rand: () => number): { result: ForgeResult; done: ForgeTry | null } {
  const result = checkForge(player, uid, seen);
  if (result !== 'ok') return { result, done: null };
  const { inventory } = player;
  const stack = findGear(player, uid)!;
  const { to, chance, gold, iron } = enhanceQuote(stack)!;
  player.gold -= gold;
  let left = iron;
  for (const i of [...inventory.items]) {
    if (left === 0) break;
    if (i.itemId !== ENHANCE_ITEM) continue;
    const used = Math.min(left, i.count);
    inventory.remove(i.uid, used);
    left -= used;
  }
  const from = stack.enhancementLevel;
  const roll = rand();
  const success = roll < chance;
  if (success) stack.enhancementLevel = to;
  player.refreshStats();
  return { result, done: { itemId: stack.itemId, from, to: stack.enhancementLevel, success, chance, roll, gold, iron } };
}
