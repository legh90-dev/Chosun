import type { ClassId } from './classes';
import { GRADES, ITEMS, itemFor, usableBy, type EquipmentItem, type Grade } from './items';
import { MONSTERS, type MonsterType } from './monsters';
import { SCROLL_CHANCE, type ZoneDef } from './zones';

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

/** 등급별 장비 확률. 전설은 준보스부터, 신화는 산채부터의 보스에게서만 나온다. 유니크는 보스마다 items에 따로 적는다 */
const NORMAL: DropTable['gear'] = { common: 0.035, uncommon: 0.022, rare: 0.004, hero: 0.0002 };
const MIDBOSS: DropTable['gear'] = { uncommon: 0.6, rare: 0.35, hero: 0.06, legend: 0.004 };
const BOSS: DropTable['gear'] = { rare: 0.8, hero: 0.3, legend: 0.06 };
const TOP_BOSS: DropTable['gear'] = { ...BOSS, mythic: 0.015 };

const potions = (hp: number, mp: number) => [{ item: 'hpPotion', chance: hp }, { item: 'mpPotion', chance: mp }];
const drop = (item: string, chance: number) => ({ item, chance });

/** 보스가 자기 유니크 장비를 떨어뜨릴 확률 */
export const UNIQUE_CHANCE = 0.12;

export const DROPS: Record<MonsterType, DropTable> = {
  // 작은 동물의 숲
  rabbit: { gear: NORMAL, items: [drop('softFur', 0.35), ...potions(0.05, 0.03)] },
  hen: { gear: NORMAL, items: [drop('feather', 0.2), ...potions(0.05, 0.03)] },
  rat: { gear: NORMAL, items: [drop('softFur', 0.35), ...potions(0.06, 0.03), drop('book_volley', 0.004)] },
  pig: { gear: NORMAL, items: [drop('hide', 0.3), ...potions(0.07, 0.03), drop('book_volley', 0.005), drop('book_skyStep', 0.003)] },
  goat: { gear: NORMAL, items: [drop('hide', 0.35), ...potions(0.06, 0.04), drop('book_waterGuard', 0.005), drop('book_calmMind', 0.004)] },
  // 산짐승의 들판
  dhole: { gear: NORMAL, items: [drop('hide', 0.35), ...potions(0.06, 0.03), drop('book_skyStep', 0.004)] },
  boar: { gear: NORMAL, items: [drop('hide', 0.4), ...potions(0.07, 0.03), drop('book_waterGuard', 0.005)] },
  ram: { gear: NORMAL, items: [drop('hide', 0.4), ...potions(0.06, 0.04), drop('book_calmMind', 0.006), drop('starIron', 0.01)] },
  horse: { gear: NORMAL, items: [drop('hide', 0.45), ...potions(0.07, 0.04), drop('book_insight', 0.006), drop('starIron', 0.012)] },
  bull: { gear: NORMAL, items: [drop('horn', 0.3), ...potions(0.1, 0.05), drop('book_fullMoon', 0.006), drop('book_arhat', 0.005), drop('starIron', 0.015)] },
  // 중소형 맹수의 계곡
  fox: { gear: NORMAL, items: [drop('hide', 0.5), ...potions(0.07, 0.04), drop('book_insight', 0.006)] },
  wildcat: { gear: NORMAL, items: [drop('hide', 0.5), ...potions(0.07, 0.04), drop('book_fullMoon', 0.005)] },
  lynx: { gear: NORMAL, items: [drop('fiendClaw', 0.15), ...potions(0.08, 0.05), drop('book_arhat', 0.005), drop('starIron', 0.015)] },
  leopard: { gear: NORMAL, items: [drop('fiendClaw', 0.2), ...potions(0.08, 0.05), drop('book_swiftHand', 0.004), drop('starIron', 0.02)] },
  eagle: { gear: NORMAL, items: [drop('feather', 0.6), ...potions(0.08, 0.05), drop('book_swiftHand', 0.004), drop('starIron', 0.02)] },
  // 대형 맹수의 검은 숲
  wolf: { gear: NORMAL, items: [drop('fiendClaw', 0.25), ...potions(0.08, 0.05), drop('starIron', 0.02)] },
  panther: { gear: NORMAL, items: [drop('fiendClaw', 0.3), ...potions(0.08, 0.05), drop('book_swiftHand', 0.004), drop('starIron', 0.02)] },
  bear: { gear: NORMAL, items: [drop('fiendClaw', 0.4), ...potions(0.1, 0.05), drop('book_armorBreak', 0.004), drop('starIron', 0.025)] },
  tigerling: { gear: { ...NORMAL, rare: 0.006 }, items: [drop('fiendClaw', 0.4), ...potions(0.1, 0.06), drop('starIron', 0.025)] },
  whiteTiger: { gear: { ...NORMAL, rare: 0.006 }, items: [drop('fiendClaw', 0.45), ...potions(0.1, 0.06), drop('starIron', 0.03)] },
  // 산적과 도적의 산채
  bandit: { gear: NORMAL, items: [drop('banditTag', 0.45), ...potions(0.09, 0.05), drop('starIron', 0.02)] },
  thief: { gear: NORMAL, items: [drop('banditTag', 0.5), ...potions(0.09, 0.06), drop('starIron', 0.02)] },
  banditArcher: { gear: NORMAL, items: [drop('feather', 0.6), ...potions(0.09, 0.06), drop('starIron', 0.02)] },
  thiefAssassin: { gear: NORMAL, items: [drop('venomSac', 0.35), ...potions(0.09, 0.06), drop('book_armorBreak', 0.003), drop('starIron', 0.025)] },
  campGuard: { gear: { ...NORMAL, rare: 0.007 }, items: [drop('banditTag', 0.7), ...potions(0.12, 0.08), drop('starIron', 0.03)] },
  // 왜구와 해안의 침략자
  wakoSoldier: { gear: NORMAL, items: [drop('wakoTag', 0.4), ...potions(0.1, 0.06), drop('starIron', 0.025)] },
  wakoArcher: { gear: NORMAL, items: [drop('wakoTag', 0.4), ...potions(0.1, 0.06), drop('starIron', 0.025)] },
  ninja: { gear: NORMAL, items: [drop('wakoTag', 0.4), ...potions(0.1, 0.07), drop('starIron', 0.025)] },
  armedAssassin: { gear: NORMAL, items: [drop('venomSac', 0.45), ...potions(0.1, 0.07), drop('starIron', 0.025)] },
  wakoMonk: { gear: NORMAL, items: [drop('templeShard', 0.25), ...potions(0.1, 0.08), drop('starIron', 0.03)] },
  samurai: { gear: { ...NORMAL, rare: 0.007 }, items: [drop('wakoTag', 0.7), ...potions(0.12, 0.08), drop('starIron', 0.035)] },
  // 원혼의 묘역
  wraith: { gear: NORMAL, items: [drop('soulBead', 0.6), ...potions(0.06, 0.1), drop('starIron', 0.025)] },
  eggGhost: { gear: NORMAL, items: [drop('soulBead', 0.6), ...potions(0.07, 0.1), drop('starIron', 0.025)] },
  maidenGhost: { gear: NORMAL, items: [drop('soulBead', 0.7), ...potions(0.07, 0.1), drop('starIron', 0.025)] },
  nightThief: { gear: NORMAL, items: [drop('horn', 0.6), ...potions(0.1, 0.07), drop('starIron', 0.03)] },
  tombGuard: { gear: { ...NORMAL, rare: 0.007 }, items: [drop('templeShard', 0.35), ...potions(0.12, 0.08), drop('starIron', 0.035)] },
  // 망령의 계곡
  shade: { gear: NORMAL, items: [drop('soulBead', 0.7), ...potions(0.07, 0.11), drop('starIron', 0.03)] },
  centipede: { gear: NORMAL, items: [drop('venomSac', 0.6), ...potions(0.1, 0.06), drop('starIron', 0.03)] },
  tigerSlave: { gear: NORMAL, items: [drop('fiendClaw', 0.45), ...potions(0.1, 0.08), drop('starIron', 0.03)] },
  mountainGhost: { gear: NORMAL, items: [drop('horn', 0.7), ...potions(0.11, 0.07), drop('starIron', 0.035)] },
  geuseundae: { gear: { ...NORMAL, rare: 0.007 }, items: [drop('templeShard', 0.45), ...potions(0.1, 0.1), drop('starIron', 0.035)] },
  // 귀곡의 숲
  dokkaebi: { gear: NORMAL, items: [drop('horn', 0.7), ...potions(0.12, 0.06), drop('starIron', 0.035)] },
  darkling: { gear: NORMAL, items: [drop('soulBead', 0.8), ...potions(0.08, 0.11), drop('starIron', 0.03)] },
  gumiho: { gear: NORMAL, items: [drop('foxBead', 0.3), ...potions(0.1, 0.1), drop('starIron', 0.035)] },
  demon: { gear: NORMAL, items: [drop('horn', 0.8), ...potions(0.11, 0.07), drop('starIron', 0.035)] },
  dueoksini: { gear: { ...NORMAL, rare: 0.008 }, items: [drop('templeShard', 0.6), ...potions(0.13, 0.09), drop('starIron', 0.04)] },
  // 지옥문과 사령의 전당
  specter: { gear: NORMAL, items: [drop('deathScroll', 0.2), ...potions(0.08, 0.11), drop('starIron', 0.035)] },
  fiend: { gear: NORMAL, items: [drop('fiendClaw', 0.7), ...potions(0.1, 0.06), drop('starIron', 0.035)] },
  reaper: { gear: NORMAL, items: [drop('deathScroll', 0.35), ...potions(0.1, 0.1), drop('starIron', 0.04)] },
  rakshasa: { gear: NORMAL, items: [drop('templeShard', 0.6), ...potions(0.12, 0.08), drop('starIron', 0.04)] },
  guardian: { gear: { ...NORMAL, rare: 0.008 }, items: [drop('templeShard', 0.7), ...potions(0.13, 0.09), drop('starIron', 0.045)] },

  // 준보스
  fightingCock: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('spurRing', 0.12), drop('book_skyStep', 0.12), drop('book_insight', 0.12), drop('starIron', 0.3)] },
  madBeast: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('beastTusk', 0.12), drop('book_insight', 0.12), drop('book_fullMoon', 0.1), drop('starIron', 0.4)] },
  eagleKing: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('venomGloves', 0.06), drop('flameBow', 0.03), drop('book_swiftHand', 0.1), drop('starIron', 0.5)] },
  alphaWolf: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('flameBow', 0.04), drop('book_armorBreak', 0.12), drop('starIron', 0.6)] },
  banditChief: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('rakshasaArmor', 0.03), drop('flameBow', 0.03), drop('book_swiftHand', 0.15), drop('starIron', 0.7)] },
  wakoCaptain: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('invaderHelm', 0.04), drop('starIron', 0.8)] },
  wraithElder: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('mourningBeads', 0.04), drop('starIron', 0.8)] },
  miasmaGhost: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('miasmaBoots', 0.04), drop('starIron', 0.9)] },
  elderFox: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('foxQuiver', 0.04), drop('starIron', 0.9)] },
  rakshasaKing: { gear: MIDBOSS, items: [drop('beastCore', 1), drop('rakshasaCrown', 0.04), drop('starIron', 1)] },

  // 보스: 저마다 정해진 유니크를 떨어뜨린다
  blackGoat: { gear: BOSS, items: [drop('lordCore', 1), drop('uForestBow', UNIQUE_CHANCE), drop('book_fullMoon', 0.25), drop('book_arhat', 0.2), drop('starIron', 1)] },
  bullKing: { gear: BOSS, items: [drop('lordCore', 1), drop('uFieldArmor', UNIQUE_CHANCE), drop('lordNecklace', 0.1), drop('book_arhat', 0.3), drop('book_swiftHand', 0.25), drop('starIron', 1)] },
  leopardLord: { gear: BOSS, items: [drop('lordCore', 1), drop('uValleyGloves', UNIQUE_CHANCE), drop('flameBow', 0.08), drop('book_armorBreak', 0.3), drop('starIron', 1)] },
  sangun: { gear: BOSS, items: [drop('lordCore', 1), drop('uBlackwoodHelm', UNIQUE_CHANCE), drop('whiteTigerBow', 0.08), drop('book_armorBreak', 0.3), drop('starIron', 1)] },
  banditKing: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('uStrongholdCharm', UNIQUE_CHANCE), drop('guardianRing', 0.05), drop('flameBow', 0.08), drop('starIron', 1)] },
  wakoWarlord: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('uCoastQuiver', UNIQUE_CHANCE), drop('starIron', 1)] },
  ruinGuardian: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('uGravesShoes', UNIQUE_CHANCE), drop('starIron', 1)] },
  imugi: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('uValeRing', UNIQUE_CHANCE), drop('starIron', 1)] },
  dokkaebiKing: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('uGhostwoodBow', UNIQUE_CHANCE), drop('starIron', 1)] },
  wraithLord: { gear: TOP_BOSS, items: [drop('lordCore', 1), drop('uHellBow', UNIQUE_CHANCE), drop('starIron', 1)] },
};

/** 그 몬스터가 떨어뜨릴 수 있는 등급별 장비: 고유 장비와 이름난 장비를 빼고, 레벨이 비슷한 것 */
export function gearPool(type: MonsterType, grade: Grade): EquipmentItem[] {
  const { level } = MONSTERS[type];
  const graded = [...ITEMS.values()].filter((i): i is EquipmentItem => i.type === 'equipment' && usableBy(i, 'archer') && !i.unique && i.weaponEffect === null && i.grade === grade);
  // 그 등급의 장비가 모두 너무 높으면 가장 낮은 것을 준다.
  const reach = Math.max(level + 40, Math.min(...graded.map((i) => i.level)));
  const all = graded.filter((i) => i.level <= reach);
  const top = Math.max(...all.map((i) => i.level));
  return all.filter((i) => i.level > Math.min(level, top) - 110);
}
const POOLS = new Map<string, EquipmentItem[]>();
function pool(type: MonsterType, grade: Grade): EquipmentItem[] {
  const key = `${type}/${grade}`;
  let found = POOLS.get(key);
  if (!found) POOLS.set(key, (found = gearPool(type, grade)));
  return found;
}

/** 준보스를 잡았을 때 그 사냥터의 보스소환주문서가 나올 확률 */
export const scrollChance = (zone: ZoneDef): number => zone.scrollChance ?? SCROLL_CHANCE;

/** 한 마리를 잡았을 때 나오는 아이템. 무엇이 나올지는 궁수를 기준으로 굴리고, 무기와 비법서만 그 직업의 것으로 바꾼다 */
export function rollLoot(type: MonsterType, rand: () => number, classId: ClassId = 'archer'): string[] {
  const { items, gear } = DROPS[type];
  const out = items.filter(({ chance }) => rand() < chance).map(({ item }) => item);
  for (const [grade, chance] of Object.entries(gear) as [Grade, number][]) {
    if (rand() >= chance) continue;
    const list = pool(type, grade);
    if (list.length) out.push(list[Math.floor(rand() * list.length)].id);
  }
  return out.map((id) => itemFor(id, classId));
}

/** 화면에 보여 줄 주요 보상: 귀한 것부터 */
export function notableDrops(types: readonly MonsterType[], count: number, classId: ClassId = 'archer'): string[] {
  const order = Object.keys(GRADES);
  const ids = new Set(types.flatMap((t) => DROPS[t].items.map((i) => itemFor(i.item, classId))));
  return [...ids].filter((id) => ITEMS.get(id)!.type !== 'consumable').sort((a, b) => order.indexOf(ITEMS.get(b)!.grade) - order.indexOf(ITEMS.get(a)!.grade)).slice(0, count);
}

/** 가방이 가득 차 줍지 못한 아이템이 바닥에 남아 있는 시간(초) */
export const GROUND_ITEM_SEC = 60;
