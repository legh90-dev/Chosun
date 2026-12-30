import { TOWN_OPEN } from './features';
import { CLASSES, type ClassId, type GearKind } from './classes';
import type { SkillId } from './skills';
import { SKILLS, SKILL_IDS } from './skills';
import { withObject } from '../systems/text';
import { fromOldLevel } from './levels';
import type { Stats } from './stats';
import type { WeaponEffectId } from './weaponEffects';
import { ZONES, type ZoneId } from './zones';
import { MONSTERS, type MonsterType } from './monsters';

/**
 * 낮은 것부터 일반 < 고급 < 희귀 < 영웅 < 전설 < 유니크 < 신화.
 * 유니크는 전설보다 강하고 신화보다 약한 보스 전용 등급이다. 보스마다 정해진 것만 떨어뜨리고 일반 상점에는 나오지 않는다.
 * 저장 기록에는 아이템 이름표만 남으므로 등급을 더해도 이전 기록은 그대로 읽힌다.
 */
export type Grade = 'common' | 'uncommon' | 'rare' | 'hero' | 'legend' | 'unique' | 'mythic';
export const GRADES: Record<Grade, { name: string; color: string }> = {
  common: { name: '일반', color: '#c9c2b2' }, uncommon: { name: '고급', color: '#7fcf82' }, rare: { name: '희귀', color: '#6db0ff' },
  hero: { name: '영웅', color: '#c98bff' }, legend: { name: '전설', color: '#ffb040' }, unique: { name: '유니크', color: '#3fe0d0' }, mythic: { name: '신화', color: '#ff6b5e' },
};

export type EquipSlot = 'weapon' | 'quiver' | 'helmet' | 'armor' | 'gloves' | 'shoes' | 'necklace' | 'ring';
export const SLOT_LABEL: Record<EquipSlot, string> = {
  weapon: '무기', quiver: '화살통', helmet: '투구', armor: '갑옷', gloves: '장갑', shoes: '신발', necklace: '목걸이', ring: '반지',
};
export const EQUIP_SLOTS = Object.keys(SLOT_LABEL) as EquipSlot[];

/** 장착한 모습. 이름이 같은 시트를 assets/manifest/characters.ts에서 찾는다 */
export type AppearanceId = 'rareBow' | 'heroBow' | 'legendBow' | 'flameBow' | 'tigerBow' | 'rareSword' | 'heroSword' | 'legendSword' | 'flameSword' | 'tigerSword' | 'chiljido' | 'taejoBow';
const BOW_LOOK: Record<Grade, AppearanceId | null> = { common: null, uncommon: null, rare: 'rareBow', hero: 'heroBow', legend: 'legendBow', unique: 'tigerBow', mythic: 'legendBow' };

interface BaseItem {
  id: string;
  name: string;
  description: string;
  grade: Grade;
  /** 상점 기준 가격(냥). 파는 값은 여기에 SELL_RATE를 곱한다 */
  price: number;
  /** 장착과 사용에 필요한 레벨. 사거나 가방에 넣어 두는 데에는 제한이 없다 */
  level: number;
  /** 팔 수 없는 주요 재료와 특별한 물건 */
  keep?: boolean;
  /** 한 칸에 겹쳐 담는 수. 장비는 늘 1이다 */
  maxStack: number;
}
export interface EquipmentItem extends BaseItem {
  type: 'equipment';
  slot: EquipSlot;
  stats: Partial<Stats>;
  /** 갈래가 맞는 직업만 착용한다. null이면 누구나 착용한다 */
  kind: GearKind | null;
  /** 장착했을 때 바꿔 보여 줄 외형. 없으면 그 칸의 기본 모습이다. 활과 검만 그림이 있다 */
  appearanceId: AppearanceId | null;
  /** 무기에 깃든 특수 효과 */
  weaponEffect: WeaponEffectId | null;
  /** 정해진 몬스터만 떨어뜨리는 장비. 일반 상점과 다른 몬스터의 목록에는 들어가지 않는다 */
  unique: boolean;
  /** 지닐 수 있는 끝 단계. 저장된 값은 여기까지 받아들인다. 새로 강화할 수 있는 끝(+7)은 따로 enhance.ts의 MAX_ENHANCE다 */
  enhancementMaxLevel: number;
}
export interface BookItem extends BaseItem { type: 'book'; skill: SkillId }
/** restore가 없는 것은 투자한 스텟을 되돌리는 약이다(actions.ts의 resetAttributes) */
export interface ConsumableItem extends BaseItem { type: 'consumable'; restore: { stat: 'hp' | 'mp'; rate: number } | null }
export interface MaterialItem extends BaseItem { type: 'material' }
/** zone에서만 쓸 수 있고, 그곳의 boss를 불러낸다 */
export interface ScrollItem extends BaseItem { type: 'scroll'; zone: ZoneId; boss: MonsterType }
export type ItemDef = EquipmentItem | BookItem | ConsumableItem | MaterialItem | ScrollItem;
export type ItemType = ItemDef['type'];
export const ITEM_TYPE_LABEL: Record<ItemType, string> = { equipment: '장비', book: '무공', consumable: '소모품', scroll: '주문서', material: '재료' };

/** level은 옛 레벨로 적는다(data/levels.ts) */
const gear = (id: string, slot: EquipSlot, grade: Grade, level: number, price: number, name: string, stats: Partial<Stats>, description: string, more: Partial<EquipmentItem> = {}): EquipmentItem => ({
  id, type: 'equipment', slot, grade, level: fromOldLevel(level), price, name, stats, description, maxStack: 1, kind: slot === 'weapon' ? 'bow' : slot === 'quiver' ? 'quiver' : null,
  appearanceId: slot === 'weapon' ? BOW_LOOK[grade] : null, weaponEffect: null, unique: false, enhancementMaxLevel: 10, ...more,
});

const EQUIPMENT: EquipmentItem[] = [
  gear('bow1', 'weapon', 'common', 1, 70, '사냥꾼의 목궁', { attack: 3 }, '산골 사냥꾼이 쓰던 튼튼한 나무 활.'),
  gear('bow2', 'weapon', 'uncommon', 3, 220, '흑각궁', { attack: 7, critChance: 0.02 }, '검은 물소 뿔을 덧댄 활.'),
  gear('bow3', 'weapon', 'rare', 6, 1220, '백전노장의 각궁', { attack: 13, critChance: 0.04, attackSpeed: 0.05 }, '수많은 싸움을 치른 무관이 물려준 활.'),
  gear('bow4', 'weapon', 'hero', 10, 7200, '범 힘줄 활', { attack: 22, critChance: 0.06, attackSpeed: 0.08 }, '큰 범의 힘줄로 시위를 메웠다.'),
  gear('bow5', 'weapon', 'legend', 15, 28800, '주몽의 활', { attack: 34, critChance: 0.09, attackSpeed: 0.12, accuracy: 0.05 }, '활 잘 쏘는 이의 이름이 깃든 활.'),
  gear('bow6', 'weapon', 'mythic', 20, 100000, '해모수의 천궁', { attack: 52, critChance: 0.12, attackSpeed: 0.18, accuracy: 0.08 }, '해를 품은 듯 스스로 빛나는 활.'),
  // 상점에 늘 있는 이름난 장궁. 레벨이 모자라도 미리 사 둘 수 있다
  gear('longbow1', 'weapon', 'common', 1, 40, '초보자 장궁', { attack: 2, accuracy: 0.02 }, '활을 처음 잡는 이에게 알맞은 가벼운 활.'),
  gear('longbow15', 'weapon', 'uncommon', 15, 2100, '산적 토벌 장궁', { attack: 14, critChance: 0.03 }, '관아에서 산적을 치러 가는 군졸에게 내준 활.'),
  gear('longbow25', 'weapon', 'uncommon', 25, 6200, '안개 계곡 장궁', { attack: 21, critChance: 0.03, accuracy: 0.03 }, '안개 속에서도 살이 곧게 나간다.'),
  gear('longbow40', 'weapon', 'rare', 40, 30000, '산군의 장궁', { attack: 40, critChance: 0.05, attackSpeed: 0.03 }, '산군의 숲을 지키던 포수가 남긴 활.'),
  gear('longbow50', 'weapon', 'rare', 50, 52000, '나찰의 장궁', { attack: 50, critChance: 0.05, attackSpeed: 0.04 }, '나찰의 뿔로 활고자를 깎았다.'),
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
  // 이름난 장비
  gear('flameBow', 'weapon', 'hero', 24, 26000, '폭염의 장궁', { attack: 38, critChance: 0.05, attackSpeed: 0.06 }, '꺼지지 않는 불씨를 품어 활대가 늘 타오른다.', { appearanceId: 'flameBow', weaponEffect: 'flameBurst' }),
  // 준보스와 보스의 고유 장비
  gear('beastTusk', 'necklace', 'rare', 8, 1800, '광폭한 엄니 목걸이', { attack: 6, critChance: 0.03, maxHp: 30 }, '부러진 뒤에도 뜨거운 엄니를 꿰었다.', { unique: true }),
  gear('lordNecklace', 'necklace', 'legend', 18, 38000, '원혼의 목걸이', { attack: 14, maxMp: 60, mpRegen: 2, critChance: 0.06 }, '들판의 우왕이 목에 걸고 있던, 원혼이 서린 차가운 구슬.', { unique: true }),
  gear('venomGloves', 'gloves', 'hero', 26, 21000, '독안개 비갑', { attack: 12, attackSpeed: 0.13, critChance: 0.05, defense: 8 }, '계곡의 독안개가 배어 푸르게 빛난다.', { unique: true }),
  gear('whiteTigerBow', 'weapon', 'legend', 36, 92000, '백호의 장궁', { attack: 72, critChance: 0.12, attackSpeed: 0.1, accuracy: 0.05 }, '산군이 지키던 흰 범의 뼈로 만든 활.', { unique: true, appearanceId: 'tigerBow', weaponEffect: 'tigerFang' }),
  gear('rakshasaArmor', 'armor', 'legend', 44, 98000, '나찰의 갑옷', { defense: 48, maxHp: 420, attack: 14 }, '산채 두목이 보물로 숨겨 둔 갑옷. 나찰의 붉은 비늘이 스스로 아문다.', { unique: true }),
  gear('guardianRing', 'ring', 'mythic', 48, 240000, '수호자의 반지', { attack: 34, critChance: 0.12, penetration: 0.12, defense: 20, maxHp: 200 }, '산적이 폐사찰에서 훔쳐 낸, 수호령의 반지.', { unique: true }),
  gear('spurRing', 'ring', 'rare', 6, 1300, '싸움닭의 며느리발톱', { attack: 5, critChance: 0.04 }, '닳을수록 날카로워지는 발톱을 고리에 끼웠다.', { unique: true }),
  gear('invaderHelm', 'helmet', 'legend', 58, 150000, '왜장의 투구', { defense: 24, maxHp: 260, critChance: 0.04 }, '물리친 왜구 대장에게서 거둔 전리품.', { unique: true }),
  gear('mourningBeads', 'necklace', 'legend', 68, 210000, '곡소리 염주', { attack: 18, maxMp: 160, mpRegen: 5, critChance: 0.07 }, '굴릴 때마다 먼 곡소리가 들린다.', { unique: true }),
  gear('miasmaBoots', 'shoes', 'legend', 78, 290000, '독안개 짚신', { moveSpeed: 0.12, evasion: 0.07, defense: 16 }, '신으면 발소리가 안개에 묻힌다.', { unique: true }),
  gear('foxQuiver', 'quiver', 'legend', 88, 400000, '구미호 꼬리 전통', { attack: 36, attackSpeed: 0.13, accuracy: 0.08 }, '아홉 꼬리털로 엮은 화살통.', { unique: true }),
  gear('rakshasaCrown', 'helmet', 'legend', 98, 540000, '나찰왕의 뿔관', { defense: 40, maxHp: 440, attack: 22 }, '부러진 뿔에서 아직 열기가 난다.', { unique: true }),
  // 사냥터의 보스만 떨어뜨리는 유니크
  gear('uForestBow', 'weapon', 'unique', 10, 24000, '숲지기의 뿔활', { attack: 28, critChance: 0.08, attackSpeed: 0.1 }, '검은 염소의 뿔로 만들어 숲이 주인을 알아본다.', { unique: true }),
  gear('uFieldArmor', 'armor', 'unique', 21, 52000, '우왕의 가죽 갑주', { defense: 26, maxHp: 250, attack: 6 }, '어떤 뿔도 뚫지 못한 우왕의 가죽.', { unique: true }),
  gear('uValleyGloves', 'gloves', 'unique', 31, 88000, '안개 표범의 발톱', { attackSpeed: 0.15, critChance: 0.08, attack: 16, defense: 8 }, '안개처럼 다가가 번개처럼 할퀸다.', { unique: true }),
  gear('uBlackwoodHelm', 'helmet', 'unique', 41, 130000, '산군의 두개 투구', { defense: 24, maxHp: 240, critChance: 0.05 }, '쓰면 뭇짐승이 길을 비킨다.', { unique: true }),
  gear('uStrongholdCharm', 'necklace', 'unique', 51, 190000, '녹림의 호부', { attack: 22, maxMp: 130, mpRegen: 4, critChance: 0.09 }, '녹림을 호령하던 총두령의 신표.', { unique: true }),
  gear('uCoastQuiver', 'quiver', 'unique', 61, 260000, '승전의 전통', { attack: 32, attackSpeed: 0.13, accuracy: 0.08, critChance: 0.03 }, '적장을 물리친 궁수에게만 내리는 화살통.', { unique: true }),
  gear('uGravesShoes', 'shoes', 'unique', 71, 340000, '수호령의 철혜', { moveSpeed: 0.13, evasion: 0.06, defense: 24, maxHp: 160 }, '무덤을 지키며 천 년을 걸은 쇠신.', { unique: true }),
  gear('uValeRing', 'ring', 'unique', 81, 450000, '이무기의 여의주', { attack: 38, critChance: 0.1, penetration: 0.09 }, '승천하지 못한 한이 푸르게 맺혔다.', { unique: true }),
  gear('uGhostwoodBow', 'weapon', 'unique', 90, 620000, '도깨비 대왕의 요술활', { attack: 172, critChance: 0.12, attackSpeed: 0.12, accuracy: 0.06 }, '쏠 때마다 도깨비불이 터진다.', { unique: true, appearanceId: 'flameBow', weaponEffect: 'flameBurst' }),
  gear('uHellBow', 'weapon', 'unique', 100, 900000, '명부의 심판', { attack: 196, critChance: 0.15, attackSpeed: 0.13, penetration: 0.08 }, '원귀의 군주가 지옥문을 열 때 쓰던 활.', { unique: true, appearanceId: 'tigerBow', weaponEffect: 'tigerFang' }),
];

/** 옛 11레벨부터의 장비는 사냥터 단계와 등급으로 능력치를 정한다. 단계를 늘리면 장비도 함께 늘어난다 */
/** level은 옛 레벨. 요구 레벨은 gear가 바꾼다 */
const TIERS = [
  { id: 't2', level: 12, name: '도깨비골', price: 900 }, { id: 't3', level: 22, name: '안개골', price: 3200 },
  { id: 't4', level: 32, name: '흑림', price: 8500 }, { id: 't5', level: 42, name: '산사', price: 18000 },
  { id: 't6', level: 52, name: '수군', price: 30000 }, { id: 't7', level: 62, name: '왕릉', price: 46000 }, { id: 't8', level: 72, name: '귀문', price: 66000 },
  { id: 't9', level: 82, name: '귀곡', price: 90000 }, { id: 't10', level: 92, name: '명부', price: 120000 },
];
const TIER_GRADES: { grade: Grade; prefix: string; power: number; price: number; delay: number }[] = [
  { grade: 'common', prefix: '낡은', power: 1, price: 0.3, delay: 0 }, { grade: 'uncommon', prefix: '단단한', power: 1.25, price: 0.6, delay: 1 },
  { grade: 'rare', prefix: '정교한', power: 1.6, price: 1.7, delay: 2 }, { grade: 'hero', prefix: '명장의', power: 2.1, price: 5, delay: 4 }, { grade: 'legend', prefix: '천하제일', power: 2.7, price: 14, delay: 6 },
  { grade: 'mythic', prefix: '하늘이 내린', power: 3.6, price: 40, delay: 8 },
];
/** level 단계의 일반 등급 능력치 */
const TIER_SLOTS: Record<EquipSlot, { noun: string; stats: (level: number) => Partial<Stats> }> = {
  weapon: { noun: '각궁', stats: (l) => ({ attack: 3 + l * 0.55, critChance: 0.02 }) },
  quiver: { noun: '전통', stats: (l) => ({ attack: 1 + l * 0.12, accuracy: 0.025, attackSpeed: 0.03 }) },
  helmet: { noun: '투구', stats: (l) => ({ defense: 1 + l * 0.12, maxHp: 6 + l * 1.3 }) },
  armor: { noun: '찰갑', stats: (l) => ({ defense: 2 + l * 0.22, maxHp: 10 + l * 2.2 }) },
  gloves: { noun: '비갑', stats: (l) => ({ attackSpeed: 0.04, critChance: 0.015, defense: 1 + l * 0.05 }) },
  shoes: { noun: '목화', stats: (l) => ({ moveSpeed: 0.035, evasion: 0.015, defense: 1 + l * 0.05 }) },
  necklace: { noun: '목걸이', stats: (l) => ({ maxMp: 6 + l * 0.8, mpRegen: 0.2 + l * 0.02, attack: l * 0.05 }) },
  ring: { noun: '가락지', stats: (l) => ({ critChance: 0.025, attack: 1 + l * 0.1, penetration: 0.015 }) },
};
const RATE_STATS: ReadonlySet<string> = new Set(['attackSpeed', 'accuracy', 'critChance', 'moveSpeed', 'evasion', 'penetration']);
const TIER_EQUIPMENT = TIERS.flatMap((tier) => TIER_GRADES.flatMap(({ grade, prefix, power, price, delay }) => EQUIP_SLOTS.map((slot) => {
  const { noun, stats } = TIER_SLOTS[slot];
  const level = tier.level + delay;
  const scaled = Object.fromEntries(Object.entries(stats(tier.level)).map(([k, v]) => [k, RATE_STATS.has(k) ? Math.round(v * power * 1000) / 1000 : Math.max(1, Math.round(v * power))]));
  if (scaled.mpRegen) scaled.mpRegen = Math.round(stats(tier.level).mpRegen! * power * 10) / 10;
  const cost = Math.round((tier.price * price * (slot === 'weapon' || slot === 'armor' ? 1.3 : 1)) / 10) * 10;
  return gear(`${tier.id}_${slot}_${grade}`, slot, grade, level, cost, `${prefix} ${tier.name} ${noun}`, scaled, `${tier.name}에서 쓰이던 ${noun}.`);
})));

/**
 * 활과 화살통마다 짝이 되는 검과 칼집. [짝이 되는 궁수 장비, 새 이름표, 이름, 설명]
 * 능력치와 값, 등급, 레벨은 짝을 따르므로 드롭과 상점의 균형이 직업마다 같다.
 */
const SWORD_NAMES: [from: string, id: string, name: string, description: string][] = [
  ['bow1', 'sword1', '무쇠 환도', '대장간에서 흔히 벼리는 무쇠 칼.'],
  ['bow2', 'sword2', '흑피 환도', '검은 물소 가죽으로 자루를 감았다.'],
  ['bow3', 'sword3', '백전노장의 환도', '수많은 싸움을 치른 무관이 물려준 칼.'],
  ['bow4', 'sword4', '범 이빨 장검', '칼코등이에 큰 범의 송곳니를 박았다.'],
  ['bow5', 'sword5', '척준경의 검', '홀로 적진을 가른 무장의 이름이 깃든 검.'],
  ['bow6', 'sword6', '해모수의 용광검', '해를 품은 듯 스스로 빛나는 검.'],
  ['longbow1', 'longsword1', '초보자 장검', '칼을 처음 잡는 이에게 알맞은 가벼운 검.'],
  ['longbow15', 'longsword15', '산적 토벌 장검', '관아에서 산적을 치러 가는 군졸에게 내준 검.'],
  ['longbow25', 'longsword25', '안개 계곡 장검', '안개를 베어 길을 연다.'],
  ['longbow40', 'longsword40', '산군의 장검', '산군의 숲을 지키던 검객이 남긴 검.'],
  ['longbow50', 'longsword50', '나찰의 장검', '나찰의 뿔로 자루를 깎았다.'],
  ['quiver1', 'scabbard1', '가죽 칼집', '거친 소가죽으로 만든 칼집.'],
  ['quiver2', 'scabbard2', '자작나무 칼집', '가볍고 물에 젖지 않는다.'],
  ['quiver3', 'scabbard3', '어피 칼집', '상어 껍질을 입혀 칼이 매끄럽게 뽑힌다.'],
  ['quiver4', 'scabbard4', '번개 맞은 대추나무 칼집', '벼락 맞은 나무는 삿된 것을 쫓는다.'],
  ['flameBow', 'flameSword', '폭염의 장검', '꺼지지 않는 불씨를 품어 칼날이 늘 타오른다.'],
  ['whiteTigerBow', 'whiteTigerSword', '백호의 장검', '산군이 지키던 흰 범의 뼈로 만든 검.'],
  ['foxQuiver', 'foxScabbard', '구미호 꼬리 칼집', '아홉 꼬리털로 엮은 칼집.'],
  ['uForestBow', 'uForestSword', '숲지기의 뿔검', '검은 염소의 뿔로 만들어 숲이 주인을 알아본다.'],
  ['uCoastQuiver', 'uCoastScabbard', '승전의 칼집', '적장을 물리친 검객에게만 내리는 칼집.'],
  ['uGhostwoodBow', 'uGhostwoodSword', '도깨비 대왕의 요술검', '벨 때마다 도깨비불이 터진다.'],
  ['uHellBow', 'uHellSword', '명부의 단죄', '원귀의 군주가 지옥문을 열 때 쓰던 검.'],
];
const SWORD_LOOK: Partial<Record<AppearanceId, AppearanceId>> = { rareBow: 'rareSword', heroBow: 'heroSword', legendBow: 'legendSword', flameBow: 'flameSword', tigerBow: 'tigerSword' };
const TIER_SWORDS = TIER_EQUIPMENT.filter((i) => i.kind).map((i): [string, string, string, string] => {
  const bow = i.kind === 'bow';
  const [from, to] = bow ? ['각궁', '환도'] : ['전통', '칼집'];
  const slot = bow ? 'weapon' : 'quiver';
  return [i.id, i.id.replace(slot, bow ? 'sword' : 'scabbard'), i.name.replace(from, to), i.description.replaceAll(from, to)];
});
const SWORD_PAIRS = [...SWORD_NAMES, ...TIER_SWORDS];
const ARCHER_GEAR = new Map([...EQUIPMENT, ...TIER_EQUIPMENT].map((i) => [i.id, i]));
const SWORDS: EquipmentItem[] = SWORD_PAIRS.map(([from, id, name, description]) => {
  const bow = ARCHER_GEAR.get(from)!;
  return { ...bow, id, name, description, stats: { ...bow.stats }, kind: bow.kind === 'bow' ? 'sword' : 'scabbard', appearanceId: bow.appearanceId && (SWORD_LOOK[bow.appearanceId] ?? null) };
});

/**
 * 신화 무기. 겉모습과 기본 공격의 이펙트만 남다르고, 능력치는 이미 있는 신화 검(해모수의 용광검)과 똑같다.
 * 얻는 길은 아직 정하지 않았다. unique라 상점, 봇짐장수, 전리품 어디에도 나오지 않고 개발자 상점과 관리자 상점에서만 꺼낼 수 있다.
 */
const MYTHIC_SWORDS: EquipmentItem[] = SWORDS.filter((i) => i.id === 'sword6').map((i) => ({
  ...i, id: 'chiljido', name: '칠지도', description: '일곱 갈래 날에 백제 왕실의 기운이 서린 검. 베는 자리마다 청금색 빛이 남는다.', stats: { ...i.stats }, appearanceId: 'chiljido', unique: true,
}));
/** 궁수의 신화 무기. 칠지도와 같은 원칙으로, 능력치는 이미 있는 신화 활(해모수의 천궁)과 똑같다. */
const MYTHIC_BOWS: EquipmentItem[] = EQUIPMENT.filter((i) => i.id === 'bow6').map((i) => ({
  ...i, id: 'taejoBow', name: '태조의 궁', description: '금빛 용을 새기고 청옥을 물린 각궁. 나라를 연 임금의 기개가 화살마다 금빛으로 이어진다.', stats: { ...i.stats }, appearanceId: 'taejoBow', unique: true,
}));

/** 드롭과 상점의 목록은 궁수를 기준으로 적고, 다른 직업에게는 짝이 되는 것으로 바꿔 준다. 확률은 바뀌지 않는다 */
const COUNTERPARTS: Partial<Record<ClassId, ReadonlyMap<string, string>>> = {
  swordsman: new Map([
    ...SWORD_PAIRS.map(([from, id]): [string, string] => [from, id]),
    ...(Object.entries({
      heavyShot: 'flash', volley: 'chainBlade', waterGuard: 'ironWall', calmMind: 'swordAura', skyStep: 'ironWall', insight: 'swordAura',
      fullMoon: 'crescent', arhat: 'crescent', swiftHand: 'muhyeong', armorBreak: 'chainBlade',
    }) as [SkillId, SkillId][]).map(([from, to]): [string, string] => [`book_${from}`, `book_${to}`]),
  ]),
};
export const itemFor = (id: string, classId: ClassId): string => COUNTERPARTS[classId]?.get(id) ?? id;

/** 그 직업이 착용하거나 익힐 수 있는지. 약과 재료, 주문서는 누구나 쓴다 */
export function usableBy(def: ItemDef, classId: ClassId): boolean {
  if (def.type === 'book') return SKILLS[def.skill].category === classId;
  if (def.type !== 'equipment' || !def.kind) return true;
  const cls = CLASSES[classId];
  return cls.playable && Object.values(cls.gear).includes(def.kind);
}
/** 그 물건을 쓰는 직업의 이름. 누구나 쓰면 null */
export function classOnly(def: ItemDef): string | null {
  const users = Object.values(CLASSES).filter((c) => c.playable && usableBy(def, c.id));
  return users.length === Object.values(CLASSES).filter((c) => c.playable).length ? null : users.map((c) => c.name).join(', ');
}
/** 무기 칸과 보조 칸은 직업에 따라 부르는 이름이 다르다 */
export function slotLabel(slot: EquipSlot, classId: ClassId): string {
  const cls = CLASSES[classId];
  return cls.playable && (slot === 'weapon' || slot === 'quiver') ? cls.slotLabel[slot] : SLOT_LABEL[slot];
}
/** 장비가 들어가는 칸의 이름. 칼집은 화살통이 아니라 칼집이라고 적는다 */
export const gearLabel = (def: EquipmentItem): string => {
  const owner = Object.values(CLASSES).find((c) => c.playable && def.kind !== null && Object.values(c.gear).includes(def.kind));
  return owner ? slotLabel(def.slot, owner.id) : SLOT_LABEL[def.slot];
};

const BOOK: Record<SkillId, { price: number; grade: Grade }> = {
  heavyShot: { price: 90, grade: 'common' }, volley: { price: 130, grade: 'common' }, waterGuard: { price: 160, grade: 'common' }, calmMind: { price: 180, grade: 'common' },
  skyStep: { price: 420, grade: 'uncommon' }, insight: { price: 460, grade: 'uncommon' }, fullMoon: { price: 700, grade: 'rare' }, arhat: { price: 850, grade: 'rare' },
  swiftHand: { price: 1600, grade: 'rare' }, armorBreak: { price: 2400, grade: 'rare' },
  flash: { price: 90, grade: 'common' }, chainBlade: { price: 130, grade: 'common' }, ironWall: { price: 160, grade: 'uncommon' }, swordAura: { price: 460, grade: 'rare' }, crescent: { price: 700, grade: 'rare' }, muhyeong: { price: 1600, grade: 'rare' },
};
const BOOKS: BookItem[] = SKILL_IDS.map((skill) => ({
  id: `book_${skill}`, type: 'book', maxStack: 99, skill, ...BOOK[skill], level: SKILLS[skill].unlockCondition.level,
  name: `${SKILLS[skill].skillName} 비법서`, description: `펼쳐 읽으면 ${withObject(SKILLS[skill].skillName)} 영구히 익힌다.`,
}));

/** 스텟 초기화 아이템 */
export const RESET_ITEM = 'resetPill';
const potion = (id: string, stat: 'hp' | 'mp', rate: number, level: number, price: number, name: string, description: string): ConsumableItem => ({
  id, type: 'consumable', grade: level > 1 ? 'uncommon' : 'common', level, price, name, maxStack: 999, restore: { stat, rate }, description: `${description} 최대 ${stat.toUpperCase()}의 ${Math.round(rate * 100)}%를 채운다.`,
});
const CONSUMABLES: ConsumableItem[] = [
  potion('hpPotion', 'hp', 0.4, 1, 12, 'HP 회복약', '약초를 달인 탕약.'),
  potion('mpPotion', 'mp', 0.5, 1, 14, 'MP 회복약', '솔잎과 이슬로 빚었다.'),
  potion('hpPotion2', 'hp', 0.7, 191, 60, '산삼탕', '깊은 산의 삼을 오래 고았다.'),
  potion('mpPotion2', 'mp', 0.85, 191, 66, '백화 청명주', '백 가지 꽃으로 빚은 맑은 술.'),
  {
    id: RESET_ITEM, type: 'consumable', grade: 'rare', level: 1, price: 20000, name: '환골탈태단', maxStack: 999, restore: null,
    description: '몸의 기운을 처음으로 되돌리는 단약. 투자한 스텟 포인트를 모두 돌려받는다.',
  },
];
const material = (id: string, grade: Grade, price: number, name: string, description: string, keep = false): MaterialItem => ({ id, type: 'material', grade, level: 1, price, name, description, keep, maxStack: 9999 });
const MATERIALS: MaterialItem[] = [
  material('hide', 'common', 12, '짐승 가죽', '질기고 따뜻한 가죽. 상점에 팔 수 있다.'),
  material('soulBead', 'common', 22, '원혼의 구슬', '차가운 빛이 맴돈다. 상점에 팔 수 있다.'),
  material('horn', 'uncommon', 48, '도깨비 뿔 조각', '두드리면 맑은 소리가 난다. 상점에 팔 수 있다.'),
  material('starIron', 'rare', 380, '운철 조각', TOWN_OPEN ? '하늘에서 떨어진 쇠. 대장간에서 장비를 강화할 때 쓴다. 팔 수 없다.' : '하늘에서 떨어진 쇠. 훗날 장비 강화에 쓰이므로 팔 수 없다.', true),
  material('banditTag', 'common', 30, '산적의 호패', '이름이 긁혀 나간 나무패. 상점에 팔 수 있다.'),
  material('venomSac', 'common', 60, '독주머니', '약재상이 비싸게 쳐준다. 상점에 팔 수 있다.'),
  material('fiendClaw', 'uncommon', 110, '흉수의 발톱', '쇠도 가르는 발톱. 상점에 팔 수 있다.'),
  material('templeShard', 'uncommon', 170, '금 간 풍경', '바람이 없어도 울린다. 상점에 팔 수 있다.'),
  material('softFur', 'common', 7, '작은 짐승의 털', '솜 대신 옷에 넣는다. 상점에 팔 수 있다.'),
  material('feather', 'common', 26, '날카로운 깃털', '화살 깃으로 쓴다. 상점에 팔 수 있다.'),
  material('wakoTag', 'common', 72, '왜구의 목패', '관아에 가져가면 토벌의 증거가 된다. 상점에 팔 수 있다.'),
  material('foxBead', 'uncommon', 260, '여우 구슬', '손에 쥐면 달콤한 목소리가 들린다. 상점에 팔 수 있다.'),
  material('deathScroll', 'uncommon', 320, '명부 조각', '누군가의 이름이 반쯤 지워져 있다. 상점에 팔 수 있다.'),
  material('beastCore', 'rare', 520, '준보스의 정수', '강한 기운이 엉긴 구슬. 비싸게 팔 수 있다.'),
  material('lordCore', 'hero', 2600, '주인의 정수', '사냥터의 주인이 남긴 기운. 아주 비싸게 팔 수 있다.'),
];

/** 사냥터마다 한 가지씩, 그곳의 보스와 이어진 주문서 */
export const scrollId = (zone: ZoneId): string => `scroll_${zone}`;
const SCROLLS: ScrollItem[] = ZONES.map((z) => ({
  id: scrollId(z.id), type: 'scroll', maxStack: 99, grade: 'hero', level: z.level[0], price: 1000 + z.level[1] * 12, keep: true, zone: z.id, boss: z.lord.type,
  name: `보스소환주문서: ${z.name}`, description: `${z.name}에서 펼치면 ${withObject(MONSTERS[z.lord.type].name)} 불러낸다. 한 장에 한 번만 쓸 수 있다.`,
}));

export const ITEMS: ReadonlyMap<string, ItemDef> = new Map([...EQUIPMENT, ...TIER_EQUIPMENT, ...SWORDS, ...MYTHIC_SWORDS, ...MYTHIC_BOWS, ...BOOKS, ...CONSUMABLES, ...SCROLLS, ...MATERIALS].map((i) => [i.id, i]));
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
/**
 * 여러 개를 한꺼번에 팔 때의 구분.
 * - normal: 일반과 고급. 전체 선택에 들어간다.
 * - precious: 희귀 이상과 비법서, 강화한 장비. 따로 허용해야 고를 수 있고, 팔기 전에 한 번 더 확인한다.
 * - never: 주요 재료나 관리자 상점의 지급품처럼 어떤 방법으로도 팔 수 없는 것.
 */
export const bulkSellKind = (def: ItemDef, enhancementLevel = 0, granted = false): 'normal' | 'precious' | 'never' => (def.keep || granted ? 'never' : enhancementLevel > 0 || isPrecious(def) ? 'precious' : 'normal');

/** 가방의 칸 수 */
export const BAG_SIZE = 300;
