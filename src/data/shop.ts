import type { ClassId } from './classes';
import { ITEMS, RESET_ITEM, itemFor, usableBy, type Grade } from './items';

export type ShopTab = 'equipment' | 'book' | 'goods';

/** 상점이 다루는 등급. 영웅부터는 사냥으로만 얻고, 유니크는 보스만 떨어뜨린다 */
export const SHOP_GRADES: readonly Grade[] = ['common', 'uncommon', 'rare'];

/** 단계별 장비 가운데 minLevel 이상인 것 */
function stock(grade: Grade, minLevel: number): string[] {
  return [...ITEMS.values()].filter((i) => i.type === 'equipment' && usableBy(i, 'archer') && !i.unique && i.grade === grade && i.level >= minLevel).map((i) => i.id);
}

/** 언제나 살 수 있는 상품. 궁수를 기준으로 적으며, 다른 직업은 fixedGoods가 짝이 되는 것으로 바꾼다. 가격과 필요 레벨은 items.ts에 있다 */
export const FIXED_GOODS: Record<ShopTab, readonly string[]> = {
  equipment: ['longbow1', 'bow1', 'longbow15', 'longbow25', 'longbow40', 'longbow50', 'quiver1', 'helmet1', 'armor1', 'gloves1', 'shoes1', 'necklace1', 'ring1', ...stock('common', 101)],
  book: ['book_heavyShot', 'book_volley', 'book_waterGuard', 'book_calmMind'],
  goods: ['hpPotion', 'mpPotion', 'hpPotion2', 'mpPotion2', RESET_ITEM],
};

/** 일정 시간마다 바뀌는 귀한 상품. 한 번 사면 다음 갱신까지 품절된다 */
export const RANDOM_GOODS = {
  refreshMs: 30 * 60 * 1000,
  /** 탭마다 진열하는 수 */
  count: { equipment: 4, book: 1, goods: 1 } satisfies Record<ShopTab, number>,
  /** 기준 가격에 곱하는 배율의 범위 */
  priceRate: [0.9, 1.25],
  /** weight가 클수록 자주 나온다 */
  pool: {
    equipment: [
      ...['bow2', 'quiver2', 'helmet2', 'armor2', 'gloves2', 'shoes2', 'necklace2', 'ring2'].map((item) => ({ item, weight: 10 })),
      ...['bow3', 'quiver3', 'helmet3', 'armor3', 'gloves3', 'shoes3', 'necklace3', 'ring3'].map((item) => ({ item, weight: 7 })),
      ...stock('uncommon', 101).filter((id) => !id.startsWith('longbow')).map((item) => ({ item, weight: 3 })), ...stock('rare', 101).filter((id) => !id.startsWith('longbow')).map((item) => ({ item, weight: 1.6 })),
    ],
    book: [{ item: 'book_skyStep', weight: 10 }, { item: 'book_insight', weight: 10 }, { item: 'book_fullMoon', weight: 6 }, { item: 'book_arhat', weight: 6 }, { item: 'book_swiftHand', weight: 4 }, { item: 'book_armorBreak', weight: 3 }],
    goods: [{ item: 'starIron', weight: 1 }],
  } satisfies Record<ShopTab, { item: string; weight: number }[]>,
} as const;

export const fixedGoods = (tab: ShopTab, classId: ClassId): string[] => [...new Set(FIXED_GOODS[tab].map((id) => itemFor(id, classId)))];
/** 랜덤 상품의 후보. 짝을 맞추다 같은 상품이 겹치면 한 번만 넣고 무게를 더한다 */
export function randomPool(tab: ShopTab, classId: ClassId): { item: string; weight: number }[] {
  const weights = new Map<string, number>();
  for (const { item, weight } of RANDOM_GOODS.pool[tab]) weights.set(itemFor(item, classId), (weights.get(itemFor(item, classId)) ?? 0) + weight);
  return [...weights].map(([item, weight]) => ({ item, weight }));
}
