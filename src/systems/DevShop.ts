import type { Player } from '../characters/Player';
import { EQUIP_SLOTS, ITEMS, itemDef, type EquipSlot, type Grade, type ItemDef, type ItemType } from '../data/items';
import type { Authority } from './authority';

export interface DevFilter {
  text: string;
  grade: Grade | null;
  type: ItemType | null;
  slot: EquipSlot | null;
}
/** 한 번에 받을 수 있는 수 */
export const MAX_GRANT = 9999;
export type GrantResult = 'ok' | 'full' | 'denied' | 'invalid';

/**
 * 개발자 상점. 모든 아이템을 값을 받지 않고 내준다.
 * 일반 상점(Shop)의 진열이나 드롭 테이블은 읽지도 바꾸지도 않는다. 권한이 없으면 아무것도 하지 않는다.
 */
export class DevShop {
  /** 레벨 제한을 무시하고 장착해 보는 시험용 설정. 저장하지 않으므로 새로 시작하면 늘 꺼져 있다 */
  private bypass = false;

  constructor(
    private readonly authority: Authority,
    private readonly player: Player,
  ) {}

  get available(): boolean {
    return this.authority.can('devShop');
  }

  /** 권한을 잃으면 켜 두었더라도 곧바로 효력이 없다 */
  get ignoreLevel(): boolean {
    return this.bypass && this.available;
  }

  setIgnoreLevel(on: boolean): void {
    this.bypass = on && this.available;
    if (!this.ignoreLevel) this.enforceLevel();
  }

  /** 조건에 맞는 아이템 전부. 등급이나 레벨로 숨기지 않는다. */
  search({ text, grade, type, slot }: DevFilter): ItemDef[] {
    if (!this.available) return [];
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return [...ITEMS.values()].filter((i) =>
      (!grade || i.grade === grade) && (!type || i.type === type) && (!slot || (i.type === 'equipment' && i.slot === slot))
      && words.every((w) => i.name.toLowerCase().includes(w) || i.id.toLowerCase().includes(w)));
  }

  grant(itemId: string, count = 1): GrantResult {
    if (!this.available) return 'denied';
    if (!ITEMS.has(itemId) || !Number.isInteger(count) || count < 1 || count > MAX_GRANT) return 'invalid';
    return this.player.inventory.add(itemId, count) ? 'ok' : 'full';
  }

  /** 레벨이 모자란 채 낀 장비를 가방으로 돌려보낸다. 가방이 가득 차면 잃지 않도록 그대로 둔다. */
  enforceLevel(): void {
    enforceLevel(this.player);
  }
}

export function enforceLevel(player: Player): void {
  const { inventory } = player;
  let changed = false;
  for (const slot of EQUIP_SLOTS) {
    const worn = inventory.equipped[slot];
    if (worn && itemDef(worn.itemId).level > player.level && inventory.unequip(slot)) changed = true;
  }
  if (changed) player.refreshStats();
}
