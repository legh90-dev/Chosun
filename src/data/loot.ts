import type { MonsterType } from './monsters';

/** 몬스터가 떨어뜨리는 아이템과 확률. 항목마다 따로 굴린다. */
export const LOOT: Record<MonsterType, readonly { item: string; chance: number }[]> = {
  dhole: [
    { item: 'hide', chance: 0.35 }, { item: 'hpPotion', chance: 0.06 },
    { item: 'shoes1', chance: 0.02 }, { item: 'gloves1', chance: 0.02 }, { item: 'quiver2', chance: 0.012 }, { item: 'shoes2', chance: 0.012 },
    { item: 'book_volley', chance: 0.006 }, { item: 'book_skyStep', chance: 0.004 },
  ],
  wraith: [
    { item: 'soulBead', chance: 0.35 }, { item: 'mpPotion', chance: 0.08 },
    { item: 'necklace1', chance: 0.025 }, { item: 'ring1', chance: 0.025 }, { item: 'necklace2', chance: 0.015 }, { item: 'ring2', chance: 0.015 },
    { item: 'necklace3', chance: 0.003 }, { item: 'book_insight', chance: 0.006 }, { item: 'book_calmMind', chance: 0.008 },
  ],
  dokkaebi: [
    { item: 'horn', chance: 0.4 }, { item: 'hpPotion', chance: 0.12 }, { item: 'starIron', chance: 0.015 },
    { item: 'bow2', chance: 0.025 }, { item: 'armor2', chance: 0.025 }, { item: 'helmet2', chance: 0.025 }, { item: 'gloves2', chance: 0.025 },
    { item: 'bow3', chance: 0.005 }, { item: 'armor3', chance: 0.005 }, { item: 'helmet5', chance: 0.0006 },
    { item: 'book_fullMoon', chance: 0.008 }, { item: 'book_arhat', chance: 0.008 },
  ],
};

/** 가방이 가득 차 줍지 못한 아이템이 바닥에 남아 있는 시간(초) */
export const GROUND_ITEM_SEC = 60;
