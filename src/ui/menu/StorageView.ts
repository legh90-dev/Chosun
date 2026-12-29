import { play } from '../../systems/AudioManager';
import type { ItemStack } from '../../characters/Inventory';
import { BAG_SIZE, GRADES, ITEM_TYPE_LABEL, itemDef, type ItemDef, type ItemType } from '../../data/items';
import type { StorageAnswer } from '../../online/PlayLink';
import { MAX_MOVES, STORAGE_SIZE, type MoveResult, type StorageMove, type StoredItem } from '../../online/storage';
import { withObject } from '../../systems/text';
import type { World } from '../../systems/World';
import type { UiKey } from '../../assets/manifest/ui';
import { itemIcon } from '../icons';
import { h } from './dom';
import { plusMark } from './townHost';

/** 창고 화면이 메뉴에서 빌려 쓰는 것 */
export interface StorageHost {
  world: World;
  move(moves: readonly StorageMove[]): Promise<StorageAnswer>;
  img(key: UiKey): HTMLElement;
  head(def: ItemDef, enhancementLevel?: number): HTMLElement[];
  details(def: ItemDef, stack: ItemStack): HTMLElement[];
  say(message: string): void;
  render(): void;
  askCount(title: string, verb: string, max: number, act: (count: number) => void): void;
  search(id: string, label: string, input: (text: string) => void): HTMLInputElement;
}
type Side = 'out' | 'in';
type Order = 'recentIn' | 'recentOut' | 'grade' | 'type' | 'name';
const ORDERS: [Order, string][] = [['recentIn', '최근 보관 순'], ['recentOut', '최근 출금 순'], ['grade', '등급별'], ['type', '종류별'], ['name', '이름순']];
const TYPES = Object.entries(ITEM_TYPE_LABEL) as [ItemType, string][];
const GRADE_KEYS = Object.keys(GRADES);
const FAIL: Record<Exclude<MoveResult, 'ok'>, string> = {
  missing: '그 아이템이 이제 없습니다. 목록을 새로 불러왔습니다', worn: '장착 중인 장비입니다. 먼저 해제해 주세요', count: '수량이 바뀌었습니다. 다시 골라 주세요',
  granted: '관리자 상점의 지급품은 창고에 넣을 수 없습니다', listed: '판매 등록 중인 아이템은 옮길 수 없습니다', storage_full: '창고에 빈칸이 없습니다', bag_full: '가방에 빈칸이 없습니다',
};
/** 가방과 창고의 칸을 같은 모양으로 다룬다 */
interface Cell { key: string; stack: ItemStack; inAt: number; outAt: number; listed: boolean }

/** 계정 공유 창고. 옮기는 일은 모두 서버가 하며, 여기서는 고르고 결과를 보여 준다. */
export class StorageView {
  private side: Side = 'out';
  private order: Order = 'recentIn';
  private type: ItemType | null = null;
  private text = '';
  private items: StoredItem[] = [];
  private state: 'loading' | 'ready' | 'moving' | 'failed' = 'loading';
  private key = '';
  private many = false;
  private readonly picked = new Set<string>();
  private readonly search: HTMLInputElement;
  private list = h('div');
  private info = h('div');

  constructor(private readonly host: StorageHost) {
    this.search = host.search('store-search', '창고 아이템 이름 검색', (text) => {
      this.text = text;
      this.fill();
    });
  }

  /** 탭을 열 때마다 다시 묻는다. 다른 기기나 캐릭터가 바꾸었을 수 있다. */
  open(): void {
    this.many = false;
    this.picked.clear();
    if (this.state !== 'moving') void this.ask([]);
  }

  private async ask(moves: readonly StorageMove[]): Promise<void> {
    if (this.state === 'moving') return;
    this.state = moves.length ? 'moving' : 'loading';
    this.host.render();
    try {
      const { result, storage } = await this.host.move(moves);
      this.items = storage;
      this.state = 'ready';
      if (result === 'ok') {
        this.picked.clear();
        if (moves.length) {
          play('ui-item');
          this.host.say(this.told(moves));
        }
      } else this.host.say(FAIL[result]);
    } catch {
      this.state = 'failed';
      this.host.say(moves.length ? '연결이 끊겨 옮긴 결과를 확인하지 못했습니다' : '창고를 불러오지 못했습니다');
    }
    this.host.render();
  }

  private message = '';
  private told(moves: readonly StorageMove[]): string {
    return moves.length > 1 ? `${moves.length}칸을 ${moves[0][0] === 'in' ? '창고에 넣었습니다' : '가방으로 꺼냈습니다'}` : this.message;
  }

  private cells(): Cell[] {
    const all: Cell[] = this.side === 'in'
      ? this.host.world.player.inventory.items.map((stack) => ({ key: `${stack.uid}`, stack, inAt: 0, outAt: 0, listed: false }))
      : this.items.map((i) => ({ key: i.id, stack: { uid: 0, itemId: i.itemId, count: i.count, enhancementLevel: i.enhancementLevel, id: i.id, bound: i.bound }, inAt: i.inAt, outAt: i.outAt, listed: i.listed }));
    const text = this.text.trim().replace(/\s/g, '');
    const by: Record<Order, (a: Cell, b: Cell) => number> = {
      recentIn: (a, b) => b.inAt - a.inAt, recentOut: (a, b) => b.outAt - a.outAt || b.inAt - a.inAt,
      grade: (a, b) => GRADE_KEYS.indexOf(itemDef(b.stack.itemId).grade) - GRADE_KEYS.indexOf(itemDef(a.stack.itemId).grade),
      type: (a, b) => TYPES.findIndex(([t]) => t === itemDef(a.stack.itemId).type) - TYPES.findIndex(([t]) => t === itemDef(b.stack.itemId).type),
      name: (a, b) => itemDef(a.stack.itemId).name.localeCompare(itemDef(b.stack.itemId).name, 'ko'),
    };
    return all.filter(({ stack }) => {
      const def = itemDef(stack.itemId);
      return (!this.type || def.type === this.type) && def.name.replace(/\s/g, '').includes(text);
    }).sort(by[this.order]);
  }

  private select<T extends string>(id: string, label: string, options: readonly (readonly [T | '', string])[], now: T | '', set: (v: T | '') => void): HTMLElement {
    const box = h('select', { id }, ...options.map(([v, name]) => {
      const option = h('option', {}, name);
      option.value = v;
      option.selected = v === now;
      return option;
    }));
    box.setAttribute('aria-label', label);
    box.addEventListener('change', () => {
      set(box.value as T | '');
      box.blur();
      this.host.render();
    });
    return box;
  }

  view(): HTMLElement[] {
    const { world } = this.host;
    const free = STORAGE_SIZE - this.items.length;
    const go = (side: Side) => () => {
      this.side = side;
      this.many = false;
      this.picked.clear();
      this.host.render();
    };
    this.list = h('div', { id: 'store-list', class: 'list' });
    this.info = h('div', { class: 'info' });
    this.fill();
    const known = this.state !== 'loading' || this.items.length > 0;
    return [
      h('div', { class: 'store-title' }, h('b', {}, '계정 공유 창고'), h('span', { id: 'store-count', class: known && free === 0 ? 'warn' : '' }, known ? `보관 ${this.items.length}/${STORAGE_SIZE}칸, 빈칸 ${free}` : '불러오는 중'), h('small', { class: 'dim' }, '이 계정의 모든 캐릭터가 함께 씁니다')),
      h('div', { class: 'tabs' }, h('button', { id: 'store-out', class: this.side === 'out' ? 'on' : '', onClick: go('out') }, `창고에서 꺼내기 ${this.items.length}`), h('button', { id: 'store-in', class: this.side === 'in' ? 'on' : '', onClick: go('in') }, `가방에서 넣기 ${world.player.inventory.items.length}/${BAG_SIZE}`)),
      h('div', { class: 'filters' }, this.search,
        this.select('store-type', '종류', [['', '모든 종류'], ...TYPES], this.type ?? '', (v) => (this.type = v || null)),
        this.select('store-order', '정렬', ORDERS, this.order, (v) => (this.order = v || 'recentIn'))),
      h('div', { class: 'body' }, this.list, this.info),
    ];
  }

  /** 검색하는 동안 글자를 치던 자리를 잃지 않도록 목록과 설명만 다시 그린다. */
  private fill(): void {
    const { side, many, picked } = this;
    const cells = this.cells();
    const now = cells.find((c) => c.key === this.key) ?? cells[0];
    this.key = now?.key ?? '';
    for (const key of [...picked]) if (!cells.some((c) => c.key === key)) picked.delete(key);
    const top = this.list.scrollTop;
    const { player } = this.host.world;
    const filtered = this.type !== null || this.text.trim() !== '';
    const voids = filtered ? 0 : side === 'out' ? STORAGE_SIZE - this.items.length : Math.min(player.inventory.freeSlots, 4);
    this.list.replaceChildren(h('div', { class: `grid${many ? ' picking' : ''}` }, ...cells.map((c) => {
      const def = itemDef(c.stack.itemId);
      const click = () => {
        if (!many) this.key = c.key;
        else if (picked.has(c.key)) picked.delete(c.key);
        else if (!c.listed && !c.stack.granted && picked.size < MAX_MOVES) picked.add(c.key);
        this.fill();
      };
      return h('button', { id: `store-${c.stack.itemId}`, class: `cell${many ? (picked.has(c.key) ? ' picked' : '') : c === now ? ' on' : ''}`, style: `--grade:${GRADES[def.grade].color}`, onClick: click },
        this.host.img(itemIcon(def)), plusMark(c.stack.enhancementLevel), c.stack.count > 1 && h('i', {}, c.stack.count.toLocaleString()), player.level < def.level && def.type === 'equipment' && h('em', {}, `Lv.${def.level}`), many && h('b', { class: 'tick' }, picked.has(c.key) ? '✓' : ''));
    }), ...Array.from({ length: voids }, () => h('div', { class: 'void' }))));
    this.list.scrollTop = top;
    this.info.replaceChildren(...(many ? this.manyInfo(cells) : now ? this.cellInfo(now) : [h('p', { class: 'dim' }, this.empty(filtered)), ...this.retry()]));
  }

  private empty(filtered: boolean): string {
    if (this.state === 'loading') return '창고를 불러오고 있습니다';
    if (filtered) return '조건에 맞는 아이템이 없습니다.';
    return this.side === 'out' ? "창고가 비어 있습니다. '가방에서 넣기'를 눌러 아이템을 보관하세요." : '가방에 아이템이 없습니다. 장착 중인 장비는 먼저 해제해야 넣을 수 있습니다.';
  }

  private retry(): HTMLElement[] {
    return this.state === 'failed' ? [h('p', { class: 'warn' }, '서버의 답을 받지 못했습니다. 다시 불러오면 실제로 보관된 상태를 보여 줍니다.'), h('button', { id: 'store-retry', class: 'main', onClick: () => void this.ask([]) }, '다시 불러오기')] : [];
  }

  private cellInfo({ key, stack, listed }: Cell): (HTMLElement | string)[] {
    const def = itemDef(stack.itemId);
    const into = this.side === 'in';
    const verb = into ? '넣기' : '꺼내기';
    const go = () => this.host.askCount(`${def.name} ${verb}`, verb, stack.count, (n) => {
      this.message = `${withObject(def.name)}${stack.count > 1 ? ` ${n.toLocaleString()}개` : ''} ${into ? '창고에 넣었습니다' : '가방으로 꺼냈습니다'}`;
      void this.ask([into ? ['in', stack.uid, n] : ['out', key, n]]);
    });
    return [
      ...this.host.head(def, stack.enhancementLevel), ...(stack.granted ? [h('p', { id: 'store-granted', class: 'warn' }, FAIL.granted)] : stack.bound ? [h('p', { class: 'warn' }, '귀속된 아이템')] : []), ...this.host.details(def, stack),
      h('div', { class: 'actions' }, h('p', { class: 'dim' }, `${into ? '가방에' : '창고에'} ${stack.count.toLocaleString()}개${listed ? ', 판매 등록 중' : ''}`), ...this.retry(),
        h('button', { id: 'store-go', class: 'main', disabled: this.state !== 'ready' || listed || stack.granted === true, onClick: go }, this.state === 'moving' ? '옮기는 중' : into ? '창고에 넣기' : '가방으로 꺼내기'),
        h('button', { id: 'store-many', disabled: this.state !== 'ready', onClick: () => { this.many = true; this.fill(); } }, '여러 칸 고르기')),
    ];
  }

  private manyInfo(cells: readonly Cell[]): HTMLElement[] {
    const { picked } = this;
    const into = this.side === 'in';
    const act = (run: () => void) => () => {
      run();
      this.fill();
    };
    const go = () => void this.ask(cells.filter((c) => picked.has(c.key)).map((c): StorageMove => (into ? ['in', c.stack.uid, c.stack.count] : ['out', c.key, c.stack.count])));
    const { inventory } = this.host.world.player;
    return [
      h('h3', {}, into ? '여러 칸 넣기' : '여러 칸 꺼내기'),
      h('div', { class: 'line' }, h('span', { class: 'dim' }, '고른 칸'), h('b', { id: 'store-picked' }, `${picked.size}칸`)),
      h('div', { class: 'line' }, h('span', { class: 'dim' }, into ? '창고 빈칸' : '가방 빈칸'), h('span', {}, `${into ? STORAGE_SIZE - this.items.length : BAG_SIZE - inventory.items.length}칸`)),
      h('p', { class: 'dim' }, '칸마다 있는 수량을 모두 옮깁니다. 들어갈 자리가 모자라면 하나도 옮기지 않습니다.'),
      h('div', { class: 'actions pick' },
        h('div', { class: 'row' }, h('button', { id: 'store-all', onClick: act(() => cells.filter((c) => !c.listed && !c.stack.granted).slice(0, MAX_MOVES).forEach((c) => picked.add(c.key))) }, '전체 선택'), h('button', { id: 'store-none', disabled: picked.size === 0, onClick: act(() => picked.clear()) }, '선택 해제')),
        h('div', { class: 'row' }, h('button', { id: 'store-end', onClick: act(() => { this.many = false; picked.clear(); }) }, '선택 종료'),
          h('button', { id: 'store-go', class: 'main', disabled: picked.size === 0 || this.state !== 'ready', onClick: go }, this.state === 'moving' ? '옮기는 중' : into ? '고른 것 넣기' : '고른 것 꺼내기'))),
    ];
  }
}
