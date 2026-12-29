import type { ItemStack } from '../../characters/Inventory';
import { GRADES, itemDef } from '../../data/items';
import { checkPedlar, type PedlarGood, type PedlarResult, type PedlarView as Shelf } from '../../data/pedlar';
import { play } from '../../systems/AudioManager';
import { itemIcon } from '../icons';
import { h } from './dom';
import type { TownHost } from './townHost';

const FAIL: Record<Exclude<PedlarResult, 'ok'>, string> = {
  closed: '새 물건이 들어왔습니다. 목록을 새로 불러왔습니다', sold_out: '남은 물건이 없습니다', limit: '이번 입고에는 더 살 수 없습니다', gold: '골드가 모자랍니다', full: '가방에 빈칸이 없습니다', changed: '값이 바뀌었습니다. 다시 확인해 주세요',
};
/** 열어 두는 동안 남은 수를 다시 묻는 간격(ms) */
const AGAIN = 15_000;
const two = (n: number): string => `${n}`.padStart(2, '0');

/** 보따리상. 상품과 남은 수는 모든 이용자가 같으며 서버가 정한다. */
export class PedlarView {
  private shelf: Shelf | null = null;
  /** 서버 시각 - 기기 시각 */
  private skew = 0;
  private slot = 0;
  private state: 'loading' | 'ready' | 'buying' | 'failed' = 'loading';
  private asked = 0;
  private clock = h('b', { id: 'pedlar-left' });

  constructor(private readonly host: TownHost) {}

  open(): void {
    if (this.state !== 'buying') void this.load();
  }

  private take(shelf: Shelf): void {
    this.shelf = shelf;
    this.skew = shelf.now - Date.now();
    this.state = 'ready';
  }

  private async load(quiet = false): Promise<void> {
    this.asked = Date.now();
    if (!quiet) {
      this.state = 'loading';
      this.host.render();
    }
    try {
      this.take((await this.host.town.pedlar(null)).pedlar);
    } catch {
      if (this.state === 'loading') this.state = 'failed';
    }
    this.host.render();
  }

  private async buy(good: PedlarGood, count: number): Promise<void> {
    if (this.state !== 'ready' || !this.shelf) return;
    this.state = 'buying';
    this.host.render();
    try {
      const { result, pedlar } = await this.host.town.pedlar({ period: this.shelf.period, slot: good.slot, count, price: good.price });
      this.take(pedlar);
      if (result === 'ok') play('ui-buy');
      this.host.say(result === 'ok' ? `${itemDef(good.itemId).name}${count > 1 ? ` ${count}개` : ''}: 샀습니다` : FAIL[result]);
    } catch {
      this.state = 'failed';
      this.host.say('연결이 끊겨 산 결과를 확인하지 못했습니다');
    }
    this.host.render();
  }

  /** 열려 있는 동안 자주 부른다. 남은 시간을 줄이고, 때가 되면 다시 묻는다. */
  tick(): void {
    if (!this.shelf) return;
    const left = Math.max(0, Math.ceil((this.shelf.next - Date.now() - this.skew) / 1000));
    this.clock.textContent = `${Math.floor(left / 3600)}시간 ${two(Math.floor(left / 60) % 60)}분 ${two(left % 60)}초`;
    if (this.state === 'ready' && Date.now() - this.asked > (left === 0 ? 2000 : AGAIN)) void this.load(true);
  }

  view(): HTMLElement[] {
    const { shelf } = this;
    this.tick();
    if (!shelf) return [h('div', { class: 'body' }, h('div', { class: 'info' }, h('p', { class: 'dim' }, this.state === 'failed' ? '보따리상의 물건을 불러오지 못했습니다' : '물건을 펼치는 중입니다'), ...this.retry()))];
    const at = new Date(shelf.next);
    const picked = shelf.goods.find((g) => g.slot === this.slot) ?? shelf.goods[0];
    this.slot = picked?.slot ?? 0;
    const entry = (g: PedlarGood) => {
      const def = itemDef(g.itemId);
      return h('button', { id: `pedlar-${g.slot}`, class: `entry${g === picked ? ' on' : ''}${g.left === 0 ? ' off' : ''}`, onClick: () => { this.slot = g.slot; this.host.render(); } },
        this.host.img(itemIcon(def)), h('span', { style: `color:${GRADES[def.grade].color}` }, def.name, h('small', {}, `${GRADES[def.grade].name}${def.type === 'equipment' ? ` Lv.${def.level}` : ''} · ${g.left > 0 ? `남은 수 ${g.left}/${g.total}` : '품절'}`)), h('b', {}, `${g.price.toLocaleString()}냥`));
    };
    return [
      h('div', { class: 'store-title' }, h('span', {}, '다음 입고까지 ', this.clock), h('small', { id: 'pedlar-next', class: 'dim' }, `${at.getMonth() + 1}월 ${at.getDate()}일 ${two(at.getHours())}:${two(at.getMinutes())} 입고 · ${this.host.town.local ? '시험판이라 이 기기에서만 보입니다' : '모든 이용자가 같은 물건을 봅니다'}`)),
      h('div', { class: 'body' }, h('div', { id: 'pedlar-list', class: 'list' }, ...shelf.goods.map(entry)), h('div', { class: 'info' }, ...(picked ? this.info(picked) : [h('p', { class: 'dim' }, '팔 물건이 없습니다')]))),
    ];
  }

  private retry(): HTMLElement[] {
    return this.state === 'failed' ? [h('button', { id: 'pedlar-retry', class: 'main', onClick: () => void this.load() }, '다시 불러오기')] : [];
  }

  private info(good: PedlarGood): (HTMLElement | string)[] {
    const { player } = this.host.world;
    const def = itemDef(good.itemId);
    const preview: ItemStack = { uid: 0, itemId: def.id, count: 1, enhancementLevel: 0 };
    const why = checkPedlar(player, good, 1, good.price);
    const row = (id: string, label: string, value: string) => h('div', { id, class: 'line' }, h('span', { class: 'dim' }, label), h('b', {}, value));
    const ask = () => {
      let max = 1;
      while (checkPedlar(player, good, max + 1, good.price) === 'ok') max++;
      const total = h('b', { style: 'color:#ffd97c' });
      const counter = this.host.counter(max, 1, (n) => (total.textContent = `${(good.price * n).toLocaleString()}냥`));
      this.host.confirm(`${def.name} 구매`, [player.level < def.level && def.type === 'equipment' && h('p', { class: 'warn' }, `레벨 ${def.level}부터 착용할 수 있습니다. 지금은 가방에 보관만 됩니다.`), counter.row, h('p', {}, '낼 금액 ', total)], '구매', () => void this.buy(good, counter.count()));
    };
    return [
      ...this.host.head(def), ...this.host.details(def, preview),
      row('pedlar-stock', '남은 수', good.left > 0 ? `${good.left} / ${good.total}` : '품절'), row('pedlar-mine', '이번 입고에 산 수', `${good.mine} / ${good.each}`),
      h('div', { class: 'actions' }, why !== 'ok' && h('p', { class: 'warn' }, FAIL[why]), ...this.retry(),
        h('button', { id: 'pedlar-buy', class: 'main', disabled: this.state !== 'ready' || why !== 'ok', onClick: ask }, this.state === 'buying' ? '사는 중' : `${good.price.toLocaleString()}냥에 구매`)),
    ];
  }
}
