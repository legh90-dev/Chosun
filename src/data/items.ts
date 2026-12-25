import type { SkillId } from './skills';
import { SKILLS, SKILL_IDS } from './skills';
import { withObject } from '../systems/text';
import type { Stats } from './stats';

export type Grade = 'common' | 'uncommon' | 'rare' | 'hero' | 'legend' | 'mythic';
export const GRADES: Record<Grade, { name: string; color: string }> = {
  common: { name: '일반', color: '#c9c2b2' }, uncommon: { name: '고급', color: '#7fcf82' }, rare: { name: '희귀', color: '#6db0ff' },
  hero: { name: '영웅', color: '#c98bff' }, legend: { name: '전설', color: '#ffb040' }, mythic: { name: '신화', color: '#ff6b5e' },
};

export type EquipSlot = 'weapon' | 'quiver' | 'helmet' | 'armor' | 'gloves' | 'shoes' | 'necklace' | 'ring';
export const SLOT_LABEL: Record<EquipSlot, string> = {
  weapon: '무기', quiver: '화살통', helmet: '투구', armor: '갑옷', gloves: '장갑', shoes: '신발', necklace: '목걸이', ring: '반지',
};
export const EQUIP_SLOTS = Object.keys(SLOT_LABEL) as EquipSlot[];

interface BaseItem {
  id: string;
  name: string;
  description: string;
  grade: Grade;
  /** 상점 기준 가격(냥). 파는 값은 여기에 SELL_RATE를 곱한다 */
  price: number;
  /** 구매, 장착, 사용에 필요한 레벨 */
  level: number;
}
export interface EquipmentItem extends BaseItem {
  type: 'equipment';
  slot: EquipSlot;
  stats: Partial<Stats>;
  /** 장착했을 때 바꿔 보여 줄 외형. 아직 그림이 없어 모두 null이다 */
  appearanceId: string | null;
  enhancementMaxLevel: number;
  /** 강화 1단계마다 능력치에 더해지는 비율 */
  enhancementBonus: number;
}
export interface BookItem extends BaseItem { type: 'book'; skill: SkillId }
export interface ConsumableItem extends BaseItem { type: 'consumable'; restore: { stat: 'hp' | 'mp'; rate: number } }
export interface MaterialItem extends BaseItem { type: 'material' }
export type ItemDef = EquipmentItem | BookItem | ConsumableItem | MaterialItem;
export type ItemType = ItemDef['type'];
export const ITEM_TYPE_LABEL: Record<ItemType, string> = { equipment: '장비', book: '무공', consumable: '소모품', material: '재료' };

const gear = (id: string, slot: EquipSlot, grade: Grade, level: number, price: number, name: string, stats: Partial<Stats>, description: string): EquipmentItem => ({
  id, type: 'equipment', slot, grade, level, price, name, stats, description, appearanceId: null, enhancementMaxLevel: 10, enhancementBonus: 0.05,
});

const EQUIPMENT: EquipmentItem[] = [
  gear('bow1', 'weapon', 'common', 1, 70, '사냥꾼의 목궁', { attack: 3 }, '산골 사냥꾼이 쓰던 튼튼한 나무 활.'),
  gear('bow2', 'weapon', 'uncommon', 3, 220, '흑각궁', { attack: 7, critChance: 0.02 }, '검은 물소 뿔을 덧댄 활.'),
  gear('bow3', 'weapon', 'rare', 6, 1220, '백전노장의 각궁', { attack: 13, critChance: 0.04, attackSpeed: 0.05 }, '수많은 싸움을 치른 무관이 물려준 활.'),
  gear('bow4', 'weapon', 'hero', 10, 7200, '범 힘줄 활', { attack: 22, critChance: 0.06, attackSpeed: 0.08 }, '큰 범의 힘줄로 시위를 메웠다.'),
  gear('bow5', 'weapon', 'legend', 15, 28800, '주몽의 활', { attack: 34, critChance: 0.09, attackSpeed: 0.12, accuracy: 0.05 }, '활 잘 쏘는 이의 이름이 깃든 활.'),
  gear('bow6', 'weapon', 'mythic', 20, 100000, '해모수의 천궁', { attack: 52, critChance: 0.12, attackSpeed: 0.18, accuracy: 0.08 }, '해를 품은 듯 스스로 빛나는 활.'),
  gear('quiver1', 'quiver', 'common', 1, 50, '가죽 화살통', { accuracy: 0.02, attack: 1 }, '거친 소가죽으로 만든 화살통.'),
  gear('quiver2', 'quiver', 'uncommon', 3, 170, '자작나무 화살통', { accuracy: 0.03, attack: 2, attackSpeed: 0.03 }, '가볍고 물에 젖지 않는다.'),
  gear('quiver3', 'quiver', 'rare', 6, 930, '매깃 화살통', { accuracy: 0.05, attack: 4, attackSpeed: 0.06 }, '보라매 깃을 단 화살이 담겼다.'),
  gear('quiver4', 'quiver', 'hero', 10, 5700, '번개 맞은 대추나무 전통', { accuracy: 0.07, attack: 7, attackSpeed: 0.1 }, '벼락 맞은 나무는 삿된 것을 쫓는다.'),
  gear('helmet1', 'helmet', 'common', 1, 45, '패랭이', { defense: 1, maxHp: 6 }, '햇볕과 비를 막아 주는 대나무 갓.'),
  gear('helmet2', 'helmet', 'uncommon', 3, 160, '전립', { defense: 2, maxHp: 14 }, '군졸이 쓰던 단단한 벙거지.'),
  gear('helmet3', 'helmet', 'rare', 6, 860, '쇠투구', { defense: 3, maxHp: 28, maxMp: 6 }, '옻칠한 쇠로 이마를 감쌌다.'),
  gear('helmet5', 'helmet', 'legend', 14, 24000, '도깨비감투', { defense: 6, maxHp: 60, evasion: 0.06 }, '쓰면 모습이 흐려진다는 감투.'),
  gear('armor1', 'armor', 'common', 1, 65, '누비옷', { defense: 2, maxHp: 10 }, '솜을 두껍게 누빈 옷.'),
  gear('armor2', 'armor', 'uncommon', 3, 210, '가죽 찰갑', { defense: 3, maxHp: 24 }, '가죽 조각을 엮은 갑옷.'),
  gear('armor3', 'armor', 'rare', 6, 1150, '두정갑', { defense: 6, maxHp: 48 }, '안쪽에 쇳조각을 대고 못으로 박은 갑옷.'),
  gear('armor4', 'armor', 'hero', 10, 6900, '용비늘 두정갑', { defense: 10, maxHp: 90, evasion: 0.02 }, '비늘 하나하나에 서늘한 기운이 돈다.'),
  gear('gloves1', 'gloves', 'common', 1, 40, '무명 토시', { attackSpeed: 0.02, defense: 1 }, '활시위에 소매가 걸리지 않게 한다.'),
  gear('gloves2', 'gloves', 'uncommon', 3, 150, '가죽 토시', { attackSpeed: 0.05, defense: 1 }, '손목을 단단히 잡아 준다.'),
  gear('gloves3', 'gloves', 'rare', 6, 830, '옥 깍지 장갑', { attackSpeed: 0.08, critChance: 0.03, defense: 2 }, '엄지에 옥 깍지가 달렸다.'),
  gear('shoes1', 'shoes', 'common', 1, 40, '짚신', { moveSpeed: 0.02 }, '가볍지만 금방 닳는다.'),
  gear('shoes2', 'shoes', 'uncommon', 3, 150, '가죽 갖신', { moveSpeed: 0.04, defense: 1 }, '질긴 가죽을 덧댄 신.'),
  gear('shoes3', 'shoes', 'rare', 6, 830, '바람 목화', { moveSpeed: 0.07, defense: 2, evasion: 0.03 }, '신으면 발걸음이 바람 같다.'),
  gear('necklace1', 'necklace', 'common', 1, 55, '나무 염주', { maxMp: 6 }, '절에서 얻은 소박한 염주.'),
  gear('necklace2', 'necklace', 'uncommon', 3, 180, '옥 목걸이', { maxMp: 12, mpRegen: 0.3 }, '맑은 옥이 마음을 가라앉힌다.'),
  gear('necklace3', 'necklace', 'rare', 6, 990, '산신의 곡옥', { maxMp: 24, mpRegen: 0.7 }, '산신에게 바치던 굽은 옥.'),
  gear('ring1', 'ring', 'common', 1, 55, '구리 가락지', { critChance: 0.01, attack: 1 }, '손때 묻은 구리 가락지.'),
  gear('ring2', 'ring', 'uncommon', 3, 180, '은 가락지', { critChance: 0.03, attack: 2 }, '달빛에 은은히 빛난다.'),
  gear('ring3', 'ring', 'rare', 6, 990, '달무리 가락지', { critChance: 0.05, attack: 4, evasion: 0.02 }, '달무리가 서린 은백색 가락지.'),
];

const BOOK: Record<SkillId, { price: number; grade: Grade }> = {
  heavyShot: { price: 90, grade: 'common' }, volley: { price: 130, grade: 'common' }, waterGuard: { price: 160, grade: 'common' }, calmMind: { price: 180, grade: 'common' },
  skyStep: { price: 420, grade: 'uncommon' }, insight: { price: 460, grade: 'uncommon' }, fullMoon: { price: 700, grade: 'rare' }, arhat: { price: 850, grade: 'rare' },
};
const BOOKS: BookItem[] = SKILL_IDS.map((skill) => ({
  id: `book_${skill}`, type: 'book', skill, ...BOOK[skill], level: SKILLS[skill].unlockCondition.level,
  name: `${SKILLS[skill].skillName} 비법서`, description: `펼쳐 읽으면 ${withObject(SKILLS[skill].skillName)} 영구히 익힌다.`,
}));

const CONSUMABLES: ConsumableItem[] = [
  { id: 'hpPotion', type: 'consumable', grade: 'common', level: 1, price: 12, name: 'HP 회복약', description: '약초를 달인 탕약. 최대 HP의 40%를 채운다.', restore: { stat: 'hp', rate: 0.4 } },
  { id: 'mpPotion', type: 'consumable', grade: 'common', level: 1, price: 14, name: 'MP 회복약', description: '솔잎과 이슬로 빚었다. 최대 MP의 50%를 채운다.', restore: { stat: 'mp', rate: 0.5 } },
];
const material = (id: string, grade: Grade, price: number, name: string, description: string): MaterialItem => ({ id, type: 'material', grade, level: 1, price, name, description });
const MATERIALS: MaterialItem[] = [
  material('hide', 'common', 12, '승냥이 가죽', '질기고 따뜻한 가죽. 상점에 팔 수 있다.'),
  material('soulBead', 'common', 22, '원혼의 구슬', '차가운 빛이 맴돈다. 상점에 팔 수 있다.'),
  material('horn', 'uncommon', 48, '도깨비 뿔 조각', '두드리면 맑은 소리가 난다. 상점에 팔 수 있다.'),
  material('starIron', 'rare', 380, '운철 조각', '하늘에서 떨어진 쇠. 훗날 장비 강화에 쓰인다.'),
];

export const ITEMS: ReadonlyMap<string, ItemDef> = new Map([...EQUIPMENT, ...BOOKS, ...CONSUMABLES, ...MATERIALS].map((i) => [i.id, i]));
export function itemDef(id: string): ItemDef {
  const def = ITEMS.get(id);
  if (!def) throw new Error(`없는 아이템: ${id}`);
  return def;
}

/** 살 때 값에 대한 파는 값의 비율 */
export const SELL_RATE = 0.3;
export const sellPrice = (def: ItemDef): number => Math.max(1, Math.floor(def.price * SELL_RATE));
/** 팔기 전에 한 번 더 주의를 주는 아이템 */
export const isPrecious = (def: ItemDef): boolean => def.type === 'book' || !['common', 'uncommon'].includes(def.grade);

export const BAG_SIZE = 40;
export const MAX_STACK = 99;
/** 저장 기록이 없는 새 캐릭터가 갖고 시작하는 것 */
export const STARTER_ITEMS: readonly [id: string, count: number][] = [['book_heavyShot', 1], ['hpPotion', 3], ['mpPotion', 2]];
