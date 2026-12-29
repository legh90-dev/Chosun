import type { ItemStack } from '../../characters/Inventory';
import { EQUIP_SLOTS, GRADES, ITEM_TYPE_LABEL, SLOT_LABEL, type Grade, type ItemDef, type ItemType } from '../../data/items';
import { play } from '../../systems/AudioManager';
import { MAX_GRANT, searchItems, type AdminGrantResult, type ItemFilter } from '../../systems/adminShop';
import { itemIcon } from '../icons';
import { h } from './dom';
import type { TownHost } from './townHost';

const FAIL: Record<Exclude<AdminGrantResult, 'ok'>, string> = {
  denied: '관리자 계정이 아니어서 받을 수 없습니다', invalid: '받을 수 없는 아이템이나 수량입니다', full: '가방에 자리가 모자랍니다',
};
const TYPES: ItemType[] = ['equipment', 'book', 'consumable', 'scroll', 'material'];

/** 관리자 상점. 받는 일은 서버가 하며, 관리자인지도 서버가 받을 때마다 확인한다. 여기서는 고르기만 한다. */
export class AdminShopView {
  private readonly filter: ItemFilter = { text: '', grade: null, type: null, slot: null };
  private item = '';
  private count = 1;
  private busy = false;
  /** 글자를 치는 동안 새로 만들면 입력이 끊기므로 한 번만 만든다 */
  private box: HTMLInputElement | null = null;
  private readonly list = h('div', { id: 'admin-list', class: 'list' });
  private readonly side = h('div', { class: 'info' });

  constructor(private readonly host: TownHost) {}

  private async take(def: ItemDef): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const count = def.type === 'equipment' ? 1 : this.count;
    this.fill();
    try {
      const { result } = await this.host.town.grant!(def.id, count);
      if (result === 'ok') play('ui-item');
      this.host.say(result === 'ok' ? `${def.name} ${count.toLocaleString()}개를 받았습니다` : FAIL[result]);
    } catch {
      this.host.say('서버의 답을 받지 못했습니다. 두 번 지급되지는 않습니다. 가방을 확인해 주세요');
    }
    this.busy = false;
    this.host.render();
  }

  private select<T extends string>(id: string, label: string, options: readonly (readonly [T, string])[], now: T | null, set: (v: T | null) => void): HTMLElement {
    const box = h('select', { id }, ...[['', label] as const, ...options].map(([v, name]) => {
      const option = h('option', {}, name);
      option.value = v;
      option.selected = v === (now ?? '');
      return option;
    }));
    box.setAttribute('aria-label', label);
    box.addEventListener('change', () => {
      set((box.value || null) as T | null);
      box.blur();
      this.host.render();
    });
    return box;
  }

  view(): HTMLElement[] {
    const { filter } = this;
    this.box ??= this.host.search('admin-search', '아이템 이름 검색', (text) => {
      filter.text = text;
      this.fill();
    });
    this.fill();
    return [
      h('div', { class: 'filters' }, this.box,
        this.select('admin-grade', '모든 등급', (Object.keys(GRADES) as Grade[]).map((g) => [g, GRADES[g].name] as const), filter.grade, (v) => (filter.grade = v)),
        this.select('admin-type', '모든 종류', TYPES.map((t) => [t, ITEM_TYPE_LABEL[t]] as const), filter.type, (v) => { filter.type = v; if (v !== 'equipment') filter.slot = null; }),
        this.select('admin-slot', '모든 부위', EQUIP_SLOTS.map((s) => [s, s === 'weapon' ? '무기' : s === 'quiver' ? '화살통, 칼집' : SLOT_LABEL[s]] as const), filter.slot, (v) => { filter.slot = v; if (v) filter.type = 'equipment'; })),
      h('div', { class: 'body' }, this.list, this.side),
    ];
  }

  /** 검색하는 동안 글자를 치던 자리를 잃지 않도록 목록과 설명만 다시 그린다. */
  private fill(): void {
    const { player } = this.host.world;
    const found = searchItems(this.filter);
    const picked = found.find((i) => i.id === this.item) ?? found[0];
    this.item = picked?.id ?? '';
    const top = this.list.scrollTop;
    this.list.replaceChildren(h('h3', { id: 'admin-count' }, `아이템 ${found.length}개`), h('div', { class: 'grid' }, ...found.map((def) =>
      h('button', { id: `admin-${def.id}`, class: `cell${def === picked ? ' on' : ''}`, style: `--grade:${GRADES[def.grade].color}`, onClick: () => { if (this.busy) return; this.item = def.id; this.count = 1; this.fill(); } },
        this.host.img(itemIcon(def)), h('em', { class: player.level < def.level ? '' : 'fit' }, `Lv.${def.level}`)))));
    this.list.scrollTop = top;
    this.side.replaceChildren(...(picked ? this.info(picked) : [h('p', { class: 'dim' }, '조건에 맞는 아이템이 없습니다.')]));
  }

  private info(def: ItemDef): (HTMLElement | string)[] {
    const { inventory } = this.host.world.player;
    const preview: ItemStack = { uid: 0, itemId: def.id, count: 1, enhancementLevel: 0 };
    const counter = def.type !== 'equipment' && this.host.counter(MAX_GRANT, this.count, (n) => (this.count = n)).row;
    return [
      ...this.host.head(def), ...this.host.details(def, preview),
      h('p', { id: 'admin-note', class: 'warn' }, '지급품은 이 캐릭터만 쓸 수 있습니다. 팔거나 창고에 넣을 수 없고, 가방에서 버릴 수 있습니다.'),
      h('p', { class: 'dim' }, `가진 수량 ${inventory.countOf(def.id).toLocaleString()}개. 값은 받지 않으며 받은 기록이 서버에 남습니다.`),
      h('div', { class: 'actions stack grant' }, counter, h('button', { id: 'admin-take', class: 'main', disabled: this.busy, onClick: () => void this.take(def) }, this.busy ? '받는 중' : '가방에 받기')),
    ];
  }
}
