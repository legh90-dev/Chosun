import { ITEMS, type ConsumableItem } from './items';

/** 자동 물약이 채우는 두 가지 */
export type Vital = 'hp' | 'mp';
export const VITALS: readonly Vital[] = ['hp', 'mp'];

/** 이 비율 이하로 떨어지면 자동으로 마신다 */
export const POTION_BELOW: Record<Vital, number> = { hp: 0.5, mp: 0.3 };
/** 같은 종류의 물약을 다시 마시기까지의 시간(초). HP와 MP는 따로 센다. 가방에서 직접 마시는 것은 막지 않는다 */
export const POTION_COOLDOWN = 5;
/** 남은 수가 이만큼이 되면 미리 알린다 */
export const POTION_LOW = 10;

export interface PotionSetting {
  on: boolean;
  /** 자동으로 마실 물약의 이름표 */
  item: string;
}
export type PotionConfig = Record<Vital, PotionSetting>;
/** 물약을 뜻하지 않게 쓰지 않도록, 플레이어가 켜기 전에는 꺼 둔다 */
export const potionDefaults = (): PotionConfig => ({ hp: { on: false, item: 'hpPotion' }, mp: { on: false, item: 'mpPotion' } });

/** 그 종류를 채우는 물약 */
export const potionsFor = (stat: Vital): ConsumableItem[] => [...ITEMS.values()].filter((i): i is ConsumableItem => i.type === 'consumable' && i.restore?.stat === stat);
