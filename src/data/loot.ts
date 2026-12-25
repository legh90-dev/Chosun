import { GRADES, ITEMS, type EquipmentItem, type Grade } from './items';
import { MONSTERS, type MonsterType } from './monsters';

/**
 * 몬스터마다 따로 정한 드롭 테이블. 모든 확률은 서로 독립이다.
 * - items: 항목마다 chance로 한 번씩 굴린다.
 * - gear: 등급마다 chance로 한 번씩 굴리고, 나오면 그 등급의 후보(gearPool) 가운데 하나를 같은 확률로 고른다.
 * 그래서 "이 몬스터에게서 희귀 장비가 나올 확률"은 적힌 값 그대로이고, 후보가 늘어도 변하지 않는다.
 */
export interface DropTable {
  items: { item: string; chance: number }[];
  gear: Partial<Record<Grade, number>>;
}

/** 등급별 장비 확률. 전설은 준보스부터, 신화는 가장 강한 보스에게서만 나온다 */
const NORMAL: DropTable['gear'] = { common: 0.035, uncommon: 0.022, rare: 0.004, hero: 0.0002 };
const MIDBOSS: DropTable['gear'] = { uncommon: 0.6, rare: 0.35, hero: 0.06, legend: 0.004 };
const BOSS: DropTable['gear'] = { rare: 0.8, hero: 0.3, legend: 0.06 };
const TOP_BOSS: DropTable['gear'] = { ...BOSS, mythic: 0.015 };

const potions = (hp: number, mp: number) => [{ item: 'hpPotion', chance: hp }, { item: 'mpPotion', chance: mp }];
const drop = (item: string, chance: number) => ({ item, chance });

export const DROPS: Record<MonsterType, DropTable> = {
  boar: { gear: NORMAL, items: [drop('hide', 0.35), ...potions(0.06, 0.03), drop('book_volley', 0.004)] },
  dhole: { gear: NORMAL, items: [drop('hide', 0.35), ...potions(0.06, 0.03), drop('book_volley', 0.006), drop('book_skyStep', 0.004)] },
  bandit: { gear: NORMAL, items: [drop('banditTag', 0.35), ...potions(0.09, 0.05), drop('book_waterGuard', 0.006), drop('book_insight', 0.005)] },
  wraith: { gear: NORMAL, items: [drop('soulBead', 0.35), ...potions(0.05, 0.09), drop('book_insight', 0.006), drop('book_calmMind', 0.008)] },
  dokkaebi: { gear: NORMAL, items: [drop('horn', 0.35), ...potions(0.1, 0.05), drop('starIron', 0.015), drop('book_fullMoon', 0.007), drop('book_arhat', 0.006)] },
  banditChief: { gear: { ...NORMAL, uncommon: 0.035, rare: 0.007 }, items: [drop('banditTag', 0.6), ...potions(0.12, 0.08), drop('starIron', 0.015), drop('book_swiftHand', 0.004)] },
  centipede: { gear: NORMAL, items: [drop('venomSac', 0.35), ...potions(0.08, 0.05), drop('book_armorBreak', 0.003)] },
  mountainGhost: { gear: NORMAL, items: [drop('horn', 0.4), ...potions(0.1, 0.05), drop('starIron', 0.02), drop('book_arhat', 0.005)] },
  shade: { gear: NORMAL, items: [drop('soulBead', 0.5), ...potions(0.06, 0.1), drop('starIron', 0.015), drop('book_swiftHand', 0.004)] },
  fiend: { gear: NORMAL, items: [drop('fiendClaw', 0.3), ...potions(0.08, 0.05), drop('starIron', 0.02)] },
  demon: { gear: NORMAL, items: [drop('horn', 0.6), ...potions(0.1, 0.06), drop('starIron', 0.025), drop('book_armorBreak', 0.004)] },
  tigerling: { gear: { ...NORMAL, rare: 0.006 }, items: [drop('fiendClaw', 0.4), ...potions(0.1, 0.06), drop('starIron', 0.025)] },
  specter: { gear: NORMAL, items: [drop('templeShard', 0.3), ...potions(0.06, 0.1), drop('starIron', 0.025)] },
  rakshasa: { gear: NORMAL, items: [drop('templeShard', 0.35), ...potions(0.1, 0.06), drop('starIron', 0.03)] },
  guardian: { gear: { ...NORMAL, rare: 0.008 }, items: [drop('templeShard', 0.45), ...potions(0.12, 0.08), drop('starIron', 0.04)] },

  madBeast: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('beastTusk', 0.12), drop('book_skyStep', 0.12), drop('book_insight', 0.12), drop('starIron', 0.3)] },
  wraithElder: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('book_fullMoon', 0.12), drop('book_swiftHand', 0.1), drop('starIron', 0.4)] },
  miasmaGhost: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('flameBow', 0.03), drop('venomGloves', 0.06), drop('book_armorBreak', 0.1), drop('starIron', 0.5)] },
  sangun: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('whiteTigerBow', 0.02), drop('flameBow', 0.03), drop('book_armorBreak', 0.12), drop('starIron', 0.6)] },
  rakshasaKing: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('rakshasaArmor', 0.02), drop('flameBow', 0.03), drop('book_swiftHand', 0.15), drop('starIron', 0.7)] },
  wraithLord: { gear: BOSS, items: [drop('lordCore', 1), drop('lordNecklace', 0.12), drop('book_arhat', 0.3), drop('book_swiftHand', 0.25), drop('starIron', 1)] },
  ruinGuardian: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('guardianRing', 0.05), drop('flameBow', 0.08), drop('book_armorBreak', 0.3), drop('starIron', 1)] },
};

/** 그 몬스터가 떨어뜨릴 수 있는 등급별 장비: 고유 장비와 이름난 장비를 빼고, 레벨이 비슷한 것 */
export function gearPool(type: MonsterType, grade: Grade): EquipmentItem[] {
  const { level } = MONSTERS[type];
  const graded = [...ITEMS.values()].filter((i): i is EquipmentItem => i.type === 'equipment' && !i.unique && i.weaponEffect === null && i.grade === grade);
  // 그 등급의 장비가 모두 너무 높으면 가장 낮은 것을 준다.
  const reach = Math.max(level + 4, Math.min(...graded.map((i) => i.level)));
  const all = graded.filter((i) => i.level <= reach);
  const top = Math.max(...all.map((i) => i.level));
  return all.filter((i) => i.level > Math.min(level, top) - 11);
}
const POOLS = new Map<string, EquipmentItem[]>();
function pool(type: MonsterType, grade: Grade): EquipmentItem[] {
  const key = `${type}/${grade}`;
  let found = POOLS.get(key);
  if (!found) POOLS.set(key, (found = gearPool(type, grade)));
  return found;
}

/** 한 마리를 잡았을 때 나오는 아이템 */
export function rollLoot(type: MonsterType, rand: () => number): string[] {
  const { items, gear } = DROPS[type];
  const out = items.filter(({ chance }) => rand() < chance).map(({ item }) => item);
  for (const [grade, chance] of Object.entries(gear) as [Grade, number][]) {
    if (rand() >= chance) continue;
    const list = pool(type, grade);
    if (list.length) out.push(list[Math.floor(rand() * list.length)].id);
  }
  return out;
}

/** 화면에 보여 줄 주요 보상: 귀한 것부터 */
export function notableDrops(types: readonly MonsterType[], count: number): string[] {
  const order = Object.keys(GRADES);
  const ids = new Set(types.flatMap((t) => DROPS[t].items.map((i) => i.item)));
  return [...ids].filter((id) => ITEMS.get(id)!.type !== 'consumable').sort((a, b) => order.indexOf(ITEMS.get(b)!.grade) - order.indexOf(ITEMS.get(a)!.grade)).slice(0, count);
}

/** 가방이 가득 차 줍지 못한 아이템이 바닥에 남아 있는 시간(초) */
export const GROUND_ITEM_SEC = 60;
