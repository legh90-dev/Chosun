import type { Player } from '../characters/Player';
import { ITEMS, RESET_ITEM, itemDef, type EquipmentItem, type Grade } from './items';

/**
 * 보따리상이 모두에게 똑같이 파는 상품. 무엇이 들어올지는 서버(supabase/functions/play)가 한 번만 정해 DB에 적는다.
 * 값을 정한 까닭은 docs/v0.14.0-stage4.md에 있다.
 */
export const PEDLAR_MS = 6 * 60 * 60 * 1000;
/** 몇 번째 입고인지. UTC 0시부터 세므로 한국에서는 03시, 09시, 15시, 21시에 바뀐다 */
export const pedlarPeriod = (now: number): number => Math.floor(now / PEDLAR_MS);

export interface Restock {
  slot: number;
  itemId: string;
  price: number;
  total: number;
  /** 한 계정이 이번 입고에 살 수 있는 수 */
  each: number;
}
/** 화면에 보이는 한 상품. mine은 내 계정이 이번 입고에 산 수 */
export interface PedlarGood extends Restock { left: number; mine: number }
export interface PedlarView { period: number; now: number; next: number; goods: PedlarGood[] }
export type PedlarResult = 'ok' | 'closed' | 'sold_out' | 'limit' | 'gold' | 'full' | 'changed';

export const HERO_CHANCE = 0.5;
export const LEGEND_CHANCE = 0.03;
/** 희귀 장비 세 점의 레벨 구간 */
const BANDS: [min: number, max: number][] = [[1, 150], [151, 450], [451, 1000]];
/** 영웅과 전설이 나올 레벨 구간의 확률. 낮은 레벨의 이용자가 더 많다 */
const HIGH_BANDS: { upTo: number; chance: number }[] = [{ upTo: 300, chance: 0.5 }, { upTo: 650, chance: 0.3 }, { upTo: 1000, chance: 0.2 }];

/** 사냥으로 흔히 얻는 갈래의 장비만. 보스의 고유 장비와 특수 효과가 있는 무기, 늘 파는 장궁은 뺀다 */
export const pedlarGear = (grade: Grade, min: number, max: number): EquipmentItem[] => [...ITEMS.values()].filter((i): i is EquipmentItem =>
  i.type === 'equipment' && i.grade === grade && !i.unique && i.weaponEffect === null && !/^long(bow|sword)/.test(i.id) && i.level >= min && i.level <= max);

/** 이번에 들어올 상품을 정한다. */
export function rollRestock(rand: () => number): Restock[] {
  const one = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
  const good = (slot: number, itemId: string, total: number, each: number, low: number, high = low): Restock => ({ slot, itemId, total, each, price: Math.round((itemDef(itemId).price * (low + rand() * (high - low))) / 10) * 10 });
  const high = (grade: Grade): string => {
    let roll = rand();
    const at = Math.max(0, HIGH_BANDS.findIndex((b) => (roll -= b.chance) < 0));
    return one(pedlarGear(grade, at === 0 ? 1 : HIGH_BANDS[at - 1].upTo + 1, HIGH_BANDS[at].upTo)).id;
  };
  const books = [...ITEMS.values()].filter((i) => i.type === 'book' && i.grade === 'rare');
  return [
    good(1, 'starIron', 40, 10, 1.2), good(2, RESET_ITEM, 3, 1, 0.85), good(3, one(books).id, 2, 1, 1.1),
    ...BANDS.map(([min, max], i) => good(4 + i, one(pedlarGear('rare', min, max)).id, 2, 1, 1.1, 1.3)),
    ...(rand() < HERO_CHANCE ? [good(7, high('hero'), 1, 1, 1.3, 1.6)] : []),
    ...(rand() < LEGEND_CHANCE ? [good(8, high('legend'), 1, 1, 1.8, 2.2)] : []),
  ];
}

/** 살 수 있는지. good은 이번 입고에 없는 상품이면 undefined, seen은 화면에서 본 값 */
export function checkPedlar({ gold, inventory }: Pick<Player, 'gold' | 'inventory'>, good: PedlarGood | undefined, count: number, seen: number): PedlarResult {
  if (!good) return 'closed';
  if (good.price !== seen || count < 1) return 'changed';
  if (count > good.left) return 'sold_out';
  if (count + good.mine > good.each) return 'limit';
  if (gold < good.price * count) return 'gold';
  return inventory.canAdd(good.itemId, count) ? 'ok' : 'full';
}
