import type { Inventory, ItemStack } from '../characters/Inventory';
import { PRICE_MAX, type TradeOffer, type TradeStatus } from '../data/board';
import { MAX_GOLD } from './save';

/** 거래 게시판에 맡긴 글을 서버가 읽은 것 */
export interface Sale extends TradeOffer {
  status: TradeStatus;
  own: boolean;
  /** 지운 글 */
  gone: boolean;
  /** 아이템을 맡아 두었는지. 전에 올린 글은 맡긴 것이 없어 살 수 없다 */
  held: boolean;
  /** 창고를 거친 장비의 고유 번호 */
  id: string | null;
  collected: boolean;
}
/**
 * item은 가방에 그만큼 없음, bound는 거래할 수 없는 물건, missing은 없거나 이미 찾아간 글, old는 아이템을 맡기지 않은 옛 글,
 * own은 내가 올린 글, closed는 끝난 판매, price는 그사이 값이 바뀜, gold는 골드 부족, full은 가방이 가득 참, rich는 골드가 한도를 넘음.
 * text, many, slow는 글의 한도에 걸렸을 때.
 */
export type MarketResult = 'ok' | 'item' | 'bound' | 'form' | 'text' | 'many' | 'slow' | 'missing' | 'old' | 'own' | 'closed' | 'price' | 'gold' | 'full' | 'rich';
export interface MarketAnswer { result: MarketResult; post: number | null }

interface Purse { gold: number; inventory: Inventory }
const stackOf = ({ itemId, enhancementLevel, count, id }: Sale): Omit<ItemStack, 'uid'> => ({ itemId, enhancementLevel, count, ...(id ? { id } : {}) });

/** 가방의 것을 게시판에 맡긴다. 화면에서 본 물건과 단계가 다르면 맡지 않는다 */
export function consign({ inventory }: Purse, uid: number, { itemId, enhancementLevel, count, price }: TradeOffer): { result: MarketResult; id: string | null } {
  const stack = inventory.find(uid);
  const end = (result: MarketResult) => ({ result, id: stack?.id ?? null });
  if (price < 1 || price > PRICE_MAX) return end('form');
  if (!stack || stack.itemId !== itemId || stack.enhancementLevel !== enhancementLevel || count < 1 || count > stack.count) return end('item');
  if (stack.bound || stack.granted) return end('bound');
  inventory.remove(uid, count);
  return end('ok');
}

/** 맡아 둔 것을 산다. seen은 화면에서 본 값 */
export function buySale(purse: Purse, sale: Sale | null, seen: number): MarketResult {
  if (!sale || sale.gone) return 'missing';
  if (!sale.held) return 'old';
  if (sale.own) return 'own';
  if (sale.status !== 'open') return 'closed';
  if (sale.price !== seen) return 'price';
  if (purse.gold < sale.price) return 'gold';
  if (!purse.inventory.put(stackOf(sale))) return 'full';
  purse.gold -= sale.price;
  return 'ok';
}

/** 수령함에서 판 대금이나 팔지 못한 아이템을 찾는다 */
export function collectSale(purse: Purse, sale: Sale | null): MarketResult {
  if (!sale || !sale.own || !sale.held || sale.collected || sale.status === 'open') return 'missing';
  if (sale.status === 'closed') return purse.inventory.put(stackOf(sale)) ? 'ok' : 'full';
  if (purse.gold + sale.price > MAX_GOLD) return 'rich';
  purse.gold += sale.price;
  return 'ok';
}
