export type ShopTab = 'equipment' | 'book' | 'goods';

/** 언제나 살 수 있는 상품. 가격과 필요 레벨은 items.ts에 있다 */
export const FIXED_GOODS: Record<ShopTab, readonly string[]> = {
  equipment: ['bow1', 'quiver1', 'helmet1', 'armor1', 'gloves1', 'shoes1', 'necklace1', 'ring1'],
  book: ['book_heavyShot', 'book_volley', 'book_waterGuard', 'book_calmMind'],
  goods: ['hpPotion', 'mpPotion'],
};

/** 일정 시간마다 바뀌는 귀한 상품. 한 번 사면 다음 갱신까지 품절된다 */
export const RANDOM_GOODS = {
  refreshMs: 30 * 60 * 1000,
  /** 탭마다 진열하는 수 */
  count: { equipment: 3, book: 1, goods: 1 } satisfies Record<ShopTab, number>,
  /** 기준 가격에 곱하는 배율의 범위 */
  priceRate: [0.9, 1.25],
  /** weight가 클수록 자주 나온다 */
  pool: {
    equipment: [
      ...['bow2', 'quiver2', 'helmet2', 'armor2', 'gloves2', 'shoes2', 'necklace2', 'ring2'].map((item) => ({ item, weight: 10 })),
      ...['bow3', 'quiver3', 'helmet3', 'armor3', 'gloves3', 'shoes3', 'necklace3', 'ring3'].map((item) => ({ item, weight: 7 })),
      ...['bow4', 'quiver4', 'armor4'].map((item) => ({ item, weight: 2 })),
      { item: 'bow5', weight: 0.6 }, { item: 'helmet5', weight: 0.6 }, { item: 'bow6', weight: 0.15 },
    ],
    book: [{ item: 'book_skyStep', weight: 10 }, { item: 'book_insight', weight: 10 }, { item: 'book_fullMoon', weight: 6 }, { item: 'book_arhat', weight: 6 }],
    goods: [{ item: 'starIron', weight: 1 }],
  } satisfies Record<ShopTab, { item: string; weight: number }[]>,
} as const;
