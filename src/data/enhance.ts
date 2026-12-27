import type { ItemStack } from '../characters/Inventory';
import { itemDef } from './items';
import type { StatKey } from './stats';

/**
 * 장비 강화의 규칙. 서버 함수와 화면이 함께 쓴다. 값을 정한 까닭은 docs/v0.14.0-stage4.md에 있다.
 * 실패해도 장비가 부서지거나 단계가 내려가지 않는다. 골드와 운철만 사라진다.
 */
export interface EnhanceStep {
  /** 성공할 확률 */
  chance: number;
  /** 이 단계의 장비에 더해지는 능력치의 비율. 앞 단계의 것까지 더한 값이다 */
  bonus: number;
  /** 장비의 기준 가격에 곱하는 골드 */
  gold: number;
  iron: number;
}
/** n번째가 +n+1로 올리는 시도다 */
export const ENHANCE: readonly EnhanceStep[] = [
  { chance: 1, bonus: 0.03, gold: 0.03, iron: 1 }, { chance: 1, bonus: 0.06, gold: 0.04, iron: 1 }, { chance: 1, bonus: 0.09, gold: 0.05, iron: 2 },
  { chance: 0.7, bonus: 0.12, gold: 0.07, iron: 3 }, { chance: 0.7, bonus: 0.15, gold: 0.09, iron: 3 }, { chance: 0.7, bonus: 0.18, gold: 0.11, iron: 4 },
  { chance: 0.4, bonus: 0.22, gold: 0.14, iron: 5 }, { chance: 0.4, bonus: 0.26, gold: 0.17, iron: 6 }, { chance: 0.4, bonus: 0.3, gold: 0.2, iron: 7 },
  { chance: 0.2, bonus: 0.4, gold: 0.3, iron: 10 },
];
export const MAX_ENHANCE = ENHANCE.length;
export const ENHANCE_ITEM = 'starIron';
/** 강화로 오르는 능력치. 확률과 속도까지 오르면 여덟 칸이 곱해져 전투의 균형이 무너진다 */
export const ENHANCED_STATS: ReadonlySet<StatKey> = new Set<StatKey>(['attack', 'defense', 'maxHp', 'maxMp', 'mpRegen']);
/** 골드의 최솟값은 목표 단계마다 이만큼 */
const LEAST_GOLD = 50;

export const enhanceBonus = (level: number): number => (level > 0 ? ENHANCE[Math.min(level, MAX_ENHANCE) - 1].bonus : 0);
/** 운철이 나오는 양이 사냥터마다 다르므로 장비의 레벨에 맞춘다 */
const ironRate = (level: number): number => (level <= 300 ? 0.5 : level <= 700 ? 1 : 1.5);

export interface EnhanceQuote { to: number; chance: number; gold: number; iron: number }
/** 다음 단계로 올리는 데 드는 것. 더 올릴 수 없으면 null */
export function enhanceQuote({ itemId, enhancementLevel }: Pick<ItemStack, 'itemId' | 'enhancementLevel'>): EnhanceQuote | null {
  const def = itemDef(itemId);
  const step = ENHANCE[enhancementLevel];
  if (def.type !== 'equipment' || !step || enhancementLevel >= def.enhancementMaxLevel) return null;
  const to = enhancementLevel + 1;
  return { to, chance: step.chance, gold: Math.max(LEAST_GOLD * to, Math.round(def.price * step.gold)), iron: Math.ceil(step.iron * ironRate(def.level)) };
}
/** 강화로 오를 능력치가 있는 장비인지 */
export function enhanceable(itemId: string): boolean {
  const def = itemDef(itemId);
  return def.type === 'equipment' && (Object.keys(def.stats) as StatKey[]).some((k) => ENHANCED_STATS.has(k));
}
/** '+3 흑각궁'처럼 단계를 붙인 이름 */
export const stackName = ({ itemId, enhancementLevel }: Pick<ItemStack, 'itemId' | 'enhancementLevel'>): string => `${enhancementLevel > 0 ? `+${enhancementLevel} ` : ''}${itemDef(itemId).name}`;
