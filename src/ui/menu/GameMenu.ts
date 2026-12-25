import type Phaser from 'phaser';
import type { ItemStack } from '../../characters/Inventory';
import type { UiKey } from '../../assets/manifest/ui';
import {
  BAG_SIZE, EQUIP_SLOTS, GRADES, ITEM_TYPE_LABEL, SLOT_LABEL, isPrecious, itemDef, sellPrice,
  type EquipSlot, type ItemDef, type ItemType,
} from '../../data/items';
import { expToNext } from '../../data/player';
import type { ShopTab } from '../../data/shop';
import { MASTERY_LEVELS, SKILLS, SKILL_IDS, SKILL_TYPE_LABEL, masteryLevel, type SkillId } from '../../data/skills';
import { STAT_KEYS, STAT_LABEL, combatPower, formatStat } from '../../data/stats';
import { takeOff, useItem, type UseResult } from '../../systems/actions';
import { snapshot } from '../../systems/save';
import type { BuyResult, Offer } from '../../systems/Shop';
import { withObject } from '../../systems/text';
import type { World } from '../../systems/World';
import { SKILL_ICON, SLOT_ICON, iconUrl, itemIcon } from '../icons';
import { gearLines, skillLines } from './describe';
import { h } from './dom';
import './menu.css';

export type MenuTab = 'character' | 'skill' | 'bag' | 'shop';
const TABS: [MenuTab, string][] = [['character', '캐릭터'], ['skill', '무공'], ['bag', '인벤토리'], ['shop', '상점']];
const BAG_TABS: ItemType[] = ['equipment', 'book', 'consumable', 'material'];
const SHOP_TABS: [ShopTab | 'sell', string][] = [['equipment', '장비'], ['book', '무공비법서'], ['goods', '잡화'], ['sell', '판매']];
const WIDTH = 640;

const FAIL: Record<Exclude<UseResult | BuyResult, 'ok'>, string> = {
  level: '레벨이 모자랍니다', learned: '이미 익힌 무공입니다', useless: '이미 가득 차 있습니다', full: '가방에 빈칸이 없습니다',
  dead: '쓰러져 있어 쓸 수 없습니다', invalid: '지금은 할 수 없습니다', gold: '골드가 모자랍니다', sold: '이미 팔린 상품입니다',
};

/** 캐릭터, 무공, 인벤토리, 상점 창. 화면 오른쪽에 붙으며 열려 있는 동안에도 게임은 계속된다. */
export class GameMenu {
  private readonly root = h('div');
  private readonly note = h('div', { class: 'note' });
  private tab: MenuTab = 'character';
  private bagTab: ItemType = 'equipment';
  private shopTab: ShopTab | 'sell' = 'equipment';
  private slot: EquipSlot = 'weapon';
  private skill: SkillId = 'heavyShot';
  private uid = 0;
  private offer = '';
  private dialog: HTMLElement | null = null;
  private drawn = '';
  private pressing = false;
  private nextCheck = 0;
  private noteTimer = 0;
  /** 메뉴를 연 화면 프레임. 여는 터치가 곧바로 닫기로 처리되지 않게 한다 */
  openedFrame = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    /** 아이템이나 골드가 바뀐 직후 */
    private readonly onChange: () => void,
  ) {
    this.root.id = 'menu';
    const parent = document.getElementById('game')!;
    parent.append(this.root);
    // 누르고 있는 단추가 갱신으로 사라지면 클릭이 취소되므로, 누르는 동안에는 다시 그리지 않는다.
    let timer = 0;
    this.root.addEventListener('pointerdown', () => {
      clearTimeout(timer);
      this.pressing = true;
    });
    const release = () => (timer = window.setTimeout(() => (this.pressing = false)));
    // Phaser는 창 전체의 누름을 받으므로, 막지 않으면 메뉴에 가려진 공격과 무공 단추까지 눌린다.
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  }

  get isOpen(): boolean {
    return this.root.classList.contains('open');
  }

  open(tab: MenuTab): void {
    this.tab = tab;
    this.dialog = null;
    this.openedFrame = this.scene.game.loop.frame;
    this.root.classList.add('open');
    this.layout();
    this.render();
  }

  toggle(tab: MenuTab): void {
    if (this.isOpen && this.tab === tab) this.close();
    else this.open(tab);
  }

  close(): void {
    this.root.classList.remove('open');
    this.dialog = null;
  }

  /** 작은 화면에서도 글자와 단추가 너무 작아지지 않게 게임 화면과 따로 배율을 정한다. */
  layout(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    const k = Math.min(1.8, Math.max(0.8, height / 720));
    this.root.style.width = `${Math.min(WIDTH, (w / k) * 0.97)}px`;
    this.root.style.height = `${height / k}px`;
    this.root.style.transform = `scale(${k})`;
  }

  /** 매 프레임 호출한다. 내용이 바뀌었을 때만 다시 그린다. */
  update(now: number): void {
    if (!this.isOpen || this.pressing || now < this.nextCheck) return;
    this.nextCheck = now + 250;
    if (this.state() !== this.drawn) this.render();
  }

  private state(): string {
    return JSON.stringify([snapshot(this.world), this.world.player.stats, this.minutesLeft]);
  }

  private get minutesLeft(): number {
    return Math.max(1, Math.ceil((this.world.shop.nextRefresh - Date.now()) / 60000));
  }

  private render(): void {
    const { player } = this.world;
    const scroll = [...this.root.querySelectorAll('.list, .info')].map((e) => e.scrollTop);
    const key = this.root.dataset.view;
    this.root.dataset.view = [this.tab, this.bagTab, this.shopTab].join();
    const body = { character: () => this.characterTab(), skill: () => this.skillTab(), bag: () => this.bagTabView(), shop: () => this.shopTabView() }[this.tab]();
    this.root.replaceChildren(
      h('header', {}, ...TABS.map(([id, label]) => h('button', { id: `tab-${id}`, class: id === this.tab ? 'on' : '', onClick: () => { this.tab = id; this.dialog = null; this.render(); } }, label)),
        h('button', { id: 'close', class: 'close', onClick: () => this.close() }, '✕')),
      h('div', { class: 'purse' }, h('span', {}, `Lv.${player.level}  전투력 ${combatPower(player.stats).toLocaleString()}`), h('span', {}, `가방 ${player.inventory.items.length}/${BAG_SIZE}`), h('b', { id: 'gold' }, `${player.gold.toLocaleString()}냥`)),
      ...body,
      this.note,
    );
    if (this.dialog) this.root.append(this.dialog);
    if (key === this.root.dataset.view) this.root.querySelectorAll('.list, .info').forEach((e, i) => (e.scrollTop = scroll[i] ?? 0));
    this.drawn = this.state();
  }

  private say(message: string): void {
    this.note.textContent = message;
    this.note.classList.add('show');
    clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => this.note.classList.remove('show'), 1600);
  }

  /** 결과를 알리고 저장한 뒤 다시 그린다. */
  private done(result: UseResult | BuyResult, success: string): void {
    this.say(result === 'ok' ? success : FAIL[result]);
    if (result === 'ok') this.onChange();
    this.render();
  }

  private img(key: UiKey): HTMLImageElement {
    const img = h('img');
    img.src = iconUrl(this.scene, key);
    img.alt = '';
    img.draggable = false;
    return img;
  }

  private tabs<T extends string>(prefix: string, list: readonly (readonly [T, string])[], current: T, select: (id: T) => void): HTMLElement {
    return h('div', { class: 'tabs' }, ...list.map(([id, label]) => h('button', { id: `${prefix}-${id}`, class: id === current ? 'on' : '', onClick: () => { select(id); this.render(); } }, label)));
  }

  // --- 캐릭터 ---

  private characterTab(): HTMLElement[] {
    const { player } = this.world;
    const { equipped } = player.inventory;
    const base = player.baseStats;
    const gear = player.inventory.bonus();
    const stack = equipped[this.slot];
    const cells = EQUIP_SLOTS.map((slot) => {
      const worn = equipped[slot];
      const grade = worn ? `--grade:${GRADES[itemDef(worn.itemId).grade].color}` : '';
      return h('button', { id: `slot-${slot}`, class: `cell${worn ? '' : ' empty'}${slot === this.slot ? ' on' : ''}`, style: grade, onClick: () => { this.slot = slot; this.render(); } }, this.img(SLOT_ICON[slot]));
    });
    const rows = STAT_KEYS.map((k) => {
      const buff = player.stats[k] - base[k] - (gear[k] ?? 0);
      const plus = (v: number) => (Math.abs(v) < 1e-6 ? '-' : `${v > 0 ? '+' : '-'}${formatStat(k, Math.abs(v))}`);
      return h('tr', { id: `stat-${k}` }, h('td', {}, STAT_LABEL[k]), h('td', {}, formatStat(k, base[k])), h('td', { class: 'up' }, plus(gear[k] ?? 0)), h('td', { class: 'up' }, plus(buff)), h('td', {}, formatStat(k, player.stats[k])));
    });
    return [h('div', { class: 'body' },
      h('div', { class: 'list' },
        h('div', { class: 'line' }, h('span', {}, '궁수'), h('span', { class: 'dim' }, `경험치 ${player.exp} / ${expToNext(player.level)}`)),
        h('h3', {}, '장비'), h('div', { class: 'grid' }, ...cells),
        h('h3', {}, '능력치'),
        h('table', {}, h('tr', {}, ...['', '기본', '장비', '버프', '최종'].map((t) => h('th', {}, t))), ...rows)),
      h('div', { class: 'info' }, ...(stack
        ? [...this.itemHead(itemDef(stack.itemId)), ...this.gearInfo(stack, null), h('div', { class: 'actions' }, h('button', { id: 'takeoff', onClick: () => this.done(takeOff(player, this.slot), '장비를 해제했습니다') }, '해제'))]
        : [h('h3', {}, SLOT_LABEL[this.slot]), h('p', { class: 'dim' }, '장착한 장비가 없습니다.'), h('div', { class: 'actions' }, h('button', { id: 'go-bag', onClick: () => { this.tab = 'bag'; this.bagTab = 'equipment'; this.render(); } }, '인벤토리에서 고르기'))]))),
    ];
  }

  // --- 무공 ---

  private skillTab(): HTMLElement[] {
    const { skills } = this.world.player;
    const slots = skills.slots.map((id, i) => h('button', { id: `equipped-${i}`, onClick: () => { if (id) this.skill = id; this.render(); } },
      this.img(id ? SKILL_ICON[id] : 'skEmpty'), h('span', {}, id ? SKILLS[id].skillName : `${i + 1}번 칸`)));
    const entries = SKILL_IDS.map((id) => {
      const s = skills.states[id];
      const mark = skills.isEquipped(id) ? '장착' : s.isLearned ? '습득' : '미습득';
      return h('button', { id: `skill-${id}`, class: `entry${id === this.skill ? ' on' : ''}${s.isLearned ? '' : ' off'}`, onClick: () => { this.skill = id; this.render(); } },
        this.img(SKILL_ICON[id]), h('span', {}, SKILLS[id].skillName, h('small', {}, s.isLearned ? `${MASTERY_LEVELS[skills.masteryLevel(id)].name} ${s.mastery.toFixed(1)}%` : SKILL_TYPE_LABEL[SKILLS[id].skillType])),
        h('small', {}, mark));
    });
    return [h('div', { class: 'body' }, h('div', { class: 'list' }, h('div', { class: 'slots' }, ...slots), ...entries), this.skillInfo(this.skill))];
  }

  private skillInfo(id: SkillId): HTMLElement {
    const { player } = this.world;
    const { skills, inventory } = player;
    const s = skills.states[id];
    const def = SKILLS[id];
    const head = [
      h('h3', {}, `${def.skillName} `, h('span', { class: 'dim' }, SKILL_TYPE_LABEL[def.skillType])),
      h('p', { class: 'dim' }, def.description),
      h('div', { class: 'line' }, h('span', {}, `MP ${def.mpCost}`), h('span', {}, `재사용 ${def.cooldown}초`)),
    ];
    const now = skillLines(id, s.mastery);
    const master = skillLines(id, 100);
    const lines = now.map(([label, value], i) => h('div', { class: 'line' }, h('span', { class: 'dim' }, label), h('span', {}, value, master[i][1] !== value && h('small', { class: 'dim' }, ` → 대성 ${master[i][1].replace(/^.*의 /, '')}`))));
    if (!s.isLearned) {
      const book = inventory.items.find((i) => i.itemId === `book_${id}`);
      return h('div', { class: 'info' }, ...head, ...lines, h('div', { class: 'actions' }, h('p', { class: 'warn' }, `습득 조건: 레벨 ${def.unlockCondition.level}, ${def.skillName} 비법서`),
        book ? h('button', { id: 'learn', class: 'main', onClick: () => this.done(useItem(player, book.uid), `${withObject(def.skillName)} 익혔습니다`) }, '비법서 사용') : h('p', { class: 'dim' }, '비법서는 상점이나 몬스터에게서 얻을 수 있습니다.')));
    }
    const level = masteryLevel(s.mastery);
    const next = MASTERY_LEVELS[level + 1];
    const toggleAuto = () => {
      s.autoUseEnabled = !s.autoUseEnabled;
      this.onChange();
      this.render();
    };
    return h('div', { class: 'info' }, ...head,
      h('div', { class: 'line' }, h('span', { id: 'mastery' }, `숙련도 ${s.mastery.toFixed(2)}%`), h('b', { style: 'color:#ffd97c' }, MASTERY_LEVELS[level].name)),
      h('div', { class: 'gauge' }, h('i', { style: `width:${s.mastery}%` })),
      h('p', { class: 'dim' }, next ? `${next.name}까지 ${(next.from - s.mastery).toFixed(2)}% 남음` : '더 오를 곳이 없는 경지입니다'),
      ...lines, h('div', { class: 'actions' }, h('button', { id: 'auto', onClick: toggleAuto }, `자동 사용  ${s.autoUseEnabled ? '켜짐' : '꺼짐'}`),
      skills.isEquipped(id)
        ? h('button', { id: 'unequip', onClick: () => { skills.unequip(id); this.done('ok', `${withObject(def.skillName)} 해제했습니다`); } }, '장착 해제')
        : h('div', { class: 'row' }, ...skills.slots.map((old, i) => h('button', {
          id: `equip-${i}`, class: 'main', onClick: () => { skills.equip(id, i); this.done('ok', `${withObject(def.skillName)} ${i + 1}번 칸에 장착했습니다`); },
        }, old ? `${i + 1}번 교체` : `${i + 1}번 장착`)))));
  }

  // --- 인벤토리 ---

  private itemHead(def: ItemDef): HTMLElement[] {
    const { name, color } = GRADES[def.grade];
    const kind = def.type === 'equipment' ? SLOT_LABEL[def.slot] : ITEM_TYPE_LABEL[def.type];
    const low = this.world.player.level < def.level;
    return [
      h('h3', { style: `color:${color}` }, def.name), h('p', { style: `color:${color};font-size:15px` }, `${name} ${kind}`),
      h('p', { class: 'dim' }, def.description), h('p', { class: low ? 'warn' : 'dim' }, `필요 레벨 ${def.level}`),
    ];
  }

  private gearInfo(stack: ItemStack, current: ItemStack | null): HTMLElement[] {
    const compare = stack !== current && current !== null;
    return gearLines(stack, current).map((l) => h('div', { class: 'line' }, h('span', { class: 'dim' }, l.label),
      h('span', {}, l.value, compare && Math.abs(l.diff) > 1e-6 && h('span', { class: l.diff > 0 ? 'up' : 'down' }, ` (${l.diffText})`))));
  }

  /** 지금 낀 장비와 비교한 능력치 */
  private details(def: ItemDef, stack: ItemStack): HTMLElement[] {
    if (def.type === 'book') return skillLines(def.skill, 0).map(([a, b]) => h('div', { class: 'line' }, h('span', { class: 'dim' }, a), h('span', {}, b)));
    if (def.type !== 'equipment') return [];
    const worn = this.world.player.inventory.equipped[def.slot];
    return [...this.gearInfo(stack, worn), h('p', { class: 'dim' }, worn ? `장착 중: ${itemDef(worn.itemId).name}` : '이 자리에 장착한 장비가 없습니다')];
  }

  private grid(items: ItemStack[], voids: number): HTMLElement {
    return h('div', { class: 'grid' }, ...items.map((i) => {
      const def = itemDef(i.itemId);
      return h('button', { id: `item-${i.itemId}`, class: `cell${i.uid === this.uid ? ' on' : ''}`, style: `--grade:${GRADES[def.grade].color}`, onClick: () => { this.uid = i.uid; this.render(); } },
        this.img(itemIcon(def)), i.count > 1 && h('i', {}, i.count));
    }), ...Array.from({ length: voids }, () => h('div', { class: 'void' })));
  }

  private bagTabView(): HTMLElement[] {
    const { player } = this.world;
    const { inventory } = player;
    const items = inventory.items.filter((i) => itemDef(i.itemId).type === this.bagTab);
    const picked = items.find((i) => i.uid === this.uid) ?? items[0];
    this.uid = picked?.uid ?? 0;
    const info: (HTMLElement | false)[] = [];
    if (picked) {
      const def = itemDef(picked.itemId);
      const use = { equipment: ['장착', `${withObject(def.name)} 장착했습니다`], book: ['사용', '새 무공을 익혔습니다. 무공 창에서 장착하세요'], consumable: ['사용', `${withObject(def.name)} 썼습니다`], material: null }[def.type];
      info.push(...this.itemHead(def), ...this.details(def, picked), h('div', { class: 'actions' }, h('p', { class: 'dim' }, `보유 ${picked.count}개, 판매가 ${sellPrice(def)}냥`),
        h('div', { class: 'row' }, use && h('button', { id: 'use', class: 'main', onClick: () => this.done(useItem(player, picked.uid), use[1]) }, use[0]), h('button', { id: 'sell', onClick: () => this.confirmSell(picked) }, '판매'))));
    }
    return [
      this.tabs('bag', BAG_TABS.map((t) => [t, ITEM_TYPE_LABEL[t]] as const), this.bagTab, (t) => (this.bagTab = t)),
      h('div', { class: 'body' }, h('div', { class: 'list' }, this.grid(items, inventory.freeSlots)),
        h('div', { class: 'info' }, ...(picked ? info : [h('p', { class: 'dim' }, '이 탭에는 아이템이 없습니다. 몬스터를 사냥하거나 상점에서 구해 보세요.')]))),
    ];
  }

  // --- 상점 ---

  private shopTabView(): HTMLElement[] {
    const { player, shop } = this.world;
    const tabs = this.tabs('shop', SHOP_TABS, this.shopTab, (t) => (this.shopTab = t));
    if (this.shopTab === 'sell') {
      const { items } = player.inventory;
      const picked = items.find((i) => i.uid === this.uid) ?? items[0];
      this.uid = picked?.uid ?? 0;
      return [tabs, h('div', { class: 'body' }, h('div', { class: 'list' }, this.grid(items, 0)),
        h('div', { class: 'info' }, ...(picked
          ? [...this.itemHead(itemDef(picked.itemId)), ...this.details(itemDef(picked.itemId), picked), h('div', { class: 'actions' }, h('p', {}, `보유 ${picked.count}개, 한 개에 ${sellPrice(itemDef(picked.itemId))}냥`),
            h('button', { id: 'sell', class: 'main', onClick: () => this.confirmSell(picked) }, '판매'))]
          : [h('p', { class: 'dim' }, '팔 수 있는 아이템이 없습니다. 장착 중인 장비는 먼저 해제해야 팔 수 있습니다.')])))];
    }
    const { fixed, random } = shop.offers(this.shopTab);
    const name = (o: Offer) => `${o.index ?? 'f'}:${o.itemId}`;
    const picked = [...fixed, ...random].find((o) => name(o) === this.offer) ?? fixed[0];
    this.offer = name(picked);
    const entry = (o: Offer) => {
      const def = itemDef(o.itemId);
      const status = shop.check(o);
      return h('button', { id: `offer-${name(o)}`, class: `entry${o === picked ? ' on' : ''}${['sold', 'learned', 'level'].includes(status) ? ' off' : ''}`, onClick: () => { this.offer = name(o); this.render(); } },
        this.img(itemIcon(def)), h('span', { style: `color:${GRADES[def.grade].color}` }, def.name, h('small', {}, status === 'sold' ? '품절' : status === 'learned' ? '습득 완료' : `${GRADES[def.grade].name}, 레벨 ${def.level}`)), h('b', {}, `${o.price.toLocaleString()}냥`));
    };
    const def = itemDef(picked.itemId);
    const status = shop.check(picked);
    const preview: ItemStack = { uid: 0, itemId: def.id, count: 1, enhancementLevel: 0 };
    return [tabs, h('div', { class: 'body' },
      h('div', { class: 'list' }, h('h3', {}, `오늘의 귀한 물건 (${this.minutesLeft}분 뒤 바뀜)`), ...random.map(entry), h('h3', {}, '늘 있는 물건'), ...fixed.map(entry)),
      h('div', { class: 'info' }, ...this.itemHead(def), ...this.details(def, preview), h('div', { class: 'actions' }, h('p', { class: 'dim' }, `가진 수량 ${player.inventory.countOf(def.id)}개`), status !== 'ok' && h('p', { class: 'warn' }, FAIL[status]),
        h('button', { id: 'buy', class: 'main', disabled: status !== 'ok', onClick: () => this.confirmBuy(picked) }, `${picked.price.toLocaleString()}냥에 구매`))))];
  }

  private confirmBuy(offer: Offer): void {
    const { shop, player } = this.world;
    const def = itemDef(offer.itemId);
    let max = 1;
    if (def.type === 'consumable') while (max < 99 && shop.check(offer, max + 1) === 'ok') max++;
    this.ask(def.name, '구매', offer.price, max, null, (n) => this.done(shop.buy(offer, n), `${def.name} ${n}개를 샀습니다. 남은 골드 ${(player.gold).toLocaleString()}냥`));
  }

  private confirmSell(stack: ItemStack): void {
    const def = itemDef(stack.itemId);
    this.ask(def.name, '판매', sellPrice(def), stack.count, isPrecious(def) ? `${GRADES[def.grade].name} ${ITEM_TYPE_LABEL[def.type]}입니다. 판 아이템은 되돌릴 수 없습니다.` : null, (n) => {
      const earned = this.world.shop.sell(stack.uid, n);
      this.done(earned > 0 ? 'ok' : 'invalid', `${def.name} ${n}개를 팔아 ${earned.toLocaleString()}냥을 받았습니다`);
    });
  }

  /** 수량을 고르고 확인을 받는다. 확인은 한 번만 처리된다. */
  private ask(name: string, verb: string, price: number, max: number, warning: string | null, act: (count: number) => void): void {
    let count = 1;
    const number = h('span', { id: 'count', class: 'count' });
    const total = h('b', { style: 'color:#ffd97c' });
    const set = (n: number) => {
      count = Math.min(max, Math.max(1, n));
      number.textContent = `${count}`;
      total.textContent = `${(price * count).toLocaleString()}냥`;
    };
    set(1);
    const step = (id: string, label: string, n: () => number) => h('button', { id, onClick: () => set(n()) }, label);
    const finish = (ok: boolean) => {
      if (!this.dialog) return;
      this.dialog.remove();
      this.dialog = null;
      if (ok) act(count);
    };
    this.dialog?.remove();
    this.dialog = h('div', { id: 'dialog', class: 'dialog' }, h('div', {},
      h('h3', { style: 'margin:0' }, `${name} ${verb}`), warning && h('p', { class: 'warn' }, warning),
      max > 1 && h('div', { class: 'row', style: 'justify-content:center' }, step('minus', '-', () => count - 1), number, step('plus', '+', () => count + 1), step('max', '최대', () => max)),
      h('p', {}, verb === '구매' ? '낼 금액 ' : '받을 금액 ', total),
      h('div', { class: 'row' }, h('button', { id: 'cancel', onClick: () => finish(false) }, '취소'), h('button', { id: 'ok', class: 'main', onClick: () => finish(true) }, verb))));
    this.root.append(this.dialog);
  }
}
