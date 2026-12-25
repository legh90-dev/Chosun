import type Phaser from 'phaser';
import type { ItemStack } from '../../characters/Inventory';
import type { UiKey } from '../../assets/manifest/ui';
import {
  BAG_SIZE, EQUIP_SLOTS, GRADES, ITEM_TYPE_LABEL, SLOT_LABEL, isPrecious, itemDef, sellPrice,
  type EquipSlot, type ItemDef, type ItemType,
} from '../../data/items';
import { notableDrops } from '../../data/loot';
import { MONSTERS, RANK_LABEL, type MonsterType } from '../../data/monsters';
import { expToNext } from '../../data/player';
import type { ShopTab } from '../../data/shop';
import {
  MASTERY_LEVELS, PRACTICE_LABEL, SKILLS, SKILL_IDS, SKILL_MODE_LABEL, SKILL_SLOTS, SKILL_TYPE_LABEL, masteryLevel, type SkillId, type SkillMode,
} from '../../data/skills';
import { STAT_KEYS, STAT_LABEL, combatPower, formatStat } from '../../data/stats';
import { WEAPON_EFFECTS } from '../../data/weaponEffects';
import { ZONES, levelGap, recommendedZone, zoneDef, type ZoneDef, type ZoneId } from '../../data/zones';
import { equipSkill, takeOff, unequipSkill, useItem, type UseResult } from '../../systems/actions';
import { snapshot } from '../../systems/save';
import { SellSelection } from '../../systems/SellSelection';
import type { BuyResult, Offer } from '../../systems/Shop';
import { withDirection, withObject } from '../../systems/text';
import type { World } from '../../systems/World';
import { SKILL_ICON, SLOT_ICON, iconUrl, itemIcon } from '../icons';
import { gearLines, skillLines } from './describe';
import { h } from './dom';
import './menu.css';

export type MenuTab = 'character' | 'skill' | 'bag' | 'shop' | 'zone';
const TABS: [MenuTab, string][] = [['character', '캐릭터'], ['skill', '무공'], ['bag', '인벤토리'], ['shop', '상점'], ['zone', '사냥터']];
const SKILL_TABS = Object.entries(SKILL_MODE_LABEL) as [SkillMode, string][];
const BAG_TABS: ItemType[] = ['equipment', 'book', 'consumable', 'material'];
const SHOP_TABS: [ShopTab | 'sell', string][] = [['equipment', '장비'], ['book', '무공비법서'], ['goods', '잡화'], ['sell', '판매']];
const WIDTH = 640;
/** 아이템을 이만큼(ms) 누르고 있으면 여러 개를 고르는 상태가 된다 */
const LONG_PRESS = 500;
/** 누른 채 이만큼(px) 움직이면 목록을 미는 것으로 본다 */
const PRESS_SLOP = 10;

const FAIL: Record<Exclude<UseResult | BuyResult, 'ok'>, string> = {
  level: '레벨이 모자랍니다', learned: '이미 익힌 무공입니다', useless: '이미 가득 차 있습니다', full: '가방에 빈칸이 없습니다',
  dead: '쓰러져 있어 쓸 수 없습니다', invalid: '지금은 할 수 없습니다', gold: '골드가 모자랍니다', sold: '이미 팔린 상품입니다', unlearned: '아직 익히지 않은 무공입니다',
};

/** 캐릭터, 무공, 인벤토리, 상점, 사냥터 창. 화면 오른쪽에 붙으며 열려 있는 동안에도 게임은 계속된다. */
export class GameMenu {
  private readonly root = h('div');
  private readonly note = h('div', { class: 'note' });
  private tab: MenuTab = 'character';
  private bagTab: ItemType = 'equipment';
  private shopTab: ShopTab | 'sell' = 'equipment';
  private slot: EquipSlot = 'weapon';
  private skillTabId: SkillMode = 'active';
  /** 탭마다 고른 무공 */
  private readonly skill: Record<SkillMode, SkillId> = { active: 'heavyShot', passive: 'insight' };
  private zone: ZoneId | null = null;
  private uid = 0;
  private offer = '';
  private dialog: HTMLElement | null = null;
  private drawn = '';
  private pressing = false;
  private readonly picking = new SellSelection();
  /** 길게 누른 뒤 손을 뗄 때 생기는 클릭을 한 번 흘려보낸다 */
  private swallowClick = false;
  private nextCheck = 0;
  private noteTimer = 0;
  /** 메뉴를 연 화면 프레임. 여는 터치가 곧바로 닫기로 처리되지 않게 한다 */
  openedFrame = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    /** 아이템이나 골드가 바뀐 직후 */
    private readonly onChange: () => void,
    private readonly onTravel: (to: ZoneId) => void,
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
    this.watchLongPress();
  }

  /** 가방의 칸을 길게 누르면 선택 모드로 들어가며 그 칸을 고른다. 칸을 다시 그려도 되도록 창 전체에서 듣는다. */
  private watchLongPress(): void {
    let timer = 0;
    let from = { x: 0, y: 0 };
    const cancel = () => clearTimeout(timer);
    this.root.addEventListener('pointerdown', (e) => {
      cancel();
      this.swallowClick = false;
      const cell = (e.target as Element).closest<HTMLElement>('.cell[data-uid]');
      if (!cell || this.picking.active || this.dialog || e.button !== 0) return;
      from = { x: e.clientX, y: e.clientY };
      timer = window.setTimeout(() => {
        const stack = this.world.player.inventory.find(Number(cell.dataset.uid));
        if (!stack || !this.isOpen || this.dialog) return;
        this.swallowClick = true;
        navigator.vibrate?.(15);
        this.picking.start();
        this.pick(stack);
      }, LONG_PRESS);
    });
    this.root.addEventListener('pointermove', (e) => {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > PRESS_SLOP) cancel();
    });
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, cancel);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('click', (e) => {
      if (!this.swallowClick) return;
      this.swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    }, { capture: true });
  }

  get isOpen(): boolean {
    return this.root.classList.contains('open');
  }

  open(tab: MenuTab): void {
    this.tab = tab;
    this.dialog = null;
    this.picking.stop();
    this.zone = null;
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
    this.picking.stop();
  }

  /** 작은 화면에서도 글자와 단추가 너무 작아지지 않게 게임 화면과 따로 배율을 정한다. */
  layout(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    const k = Math.min(1.8, Math.max(0.8, height / 720));
    this.root.style.width = `${Math.min(WIDTH, (w / k) * 0.97)}px`;
    this.root.style.height = `${height / k}px`;
    this.root.style.transform = `scale(${k})`;
    this.root.classList.toggle('short', height / k < 600);
  }

  /** 매 프레임 호출한다. 내용이 바뀌었을 때만 다시 그린다. */
  update(now: number): void {
    if (!this.isOpen || this.pressing || now < this.nextCheck) return;
    this.nextCheck = now + 250;
    if (this.state() !== this.drawn) this.render();
  }

  private state(): string {
    return JSON.stringify([snapshot(this.world), this.world.player.stats, this.minutesLeft, this.world.player.alive, this.world.bosses?.active?.type]);
  }

  private get minutesLeft(): number {
    return Math.max(1, Math.ceil((this.world.shop.nextRefresh - Date.now()) / 60000));
  }

  private render(): void {
    const { player } = this.world;
    const scroll = [...this.root.querySelectorAll('.list, .info')].map((e) => e.scrollTop);
    const key = this.root.dataset.view;
    this.root.dataset.view = [this.tab, this.bagTab, this.shopTab, this.skillTabId].join();
    const body = { character: () => this.characterTab(), skill: () => this.skillTab(), bag: () => this.bagTabView(), shop: () => this.shopTabView(), zone: () => this.zoneTab() }[this.tab]();
    this.root.replaceChildren(
      h('header', {}, ...TABS.map(([id, label]) => h('button', { id: `tab-${id}`, class: id === this.tab ? 'on' : '', onClick: () => { this.tab = id; this.dialog = null; this.picking.stop(); this.render(); } }, label)),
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
        h('table', {}, h('tr', {}, ...['', '기본', '장비', '무공', '최종'].map((t) => h('th', {}, t))), ...rows)),
      h('div', { class: 'info' }, ...(stack
        ? [...this.itemHead(itemDef(stack.itemId)), ...this.gearInfo(stack, null), h('div', { class: 'actions' }, h('button', { id: 'takeoff', onClick: () => this.done(takeOff(player, this.slot), '장비를 해제했습니다') }, '해제'))]
        : [h('h3', {}, SLOT_LABEL[this.slot]), h('p', { class: 'dim' }, '장착한 장비가 없습니다.'), h('div', { class: 'actions' }, h('button', { id: 'go-bag', onClick: () => { this.tab = 'bag'; this.bagTab = 'equipment'; this.render(); } }, '인벤토리에서 고르기'))]))),
    ];
  }

  // --- 무공 ---

  private skillTab(): HTMLElement[] {
    const { skills } = this.world.player;
    const mode = this.skillTabId;
    const equipped = mode === 'passive' ? skills.passiveSlots : skills.slots;
    const pick = (id: SkillId) => {
      this.skill[mode] = id;
      this.render();
    };
    const slots = equipped.map((id, i) => h('button', { id: `equipped-${i}`, onClick: () => id && pick(id) },
      this.img(id ? SKILL_ICON[id] : 'skEmpty'), h('span', {}, id ? SKILLS[id].skillName : `${i + 1}번 칸`)));
    const entries = SKILL_IDS.filter((id) => SKILLS[id].mode === mode).map((id) => {
      const s = skills.states[id];
      const mark = skills.isEquipped(id) ? '장착' : s.isLearned ? '습득' : '미습득';
      return h('button', { id: `skill-${id}`, class: `entry${id === this.skill[mode] ? ' on' : ''}${s.isLearned ? '' : ' off'}`, onClick: () => pick(id) },
        this.img(SKILL_ICON[id]), h('span', {}, SKILLS[id].skillName, h('small', {}, s.isLearned ? `${MASTERY_LEVELS[skills.masteryLevel(id)].name} ${s.mastery.toFixed(1)}%` : SKILL_TYPE_LABEL[SKILLS[id].skillType])),
        h('small', {}, mark));
    });
    const count = (m: SkillMode) => (m === 'passive' ? skills.passiveSlots : skills.slots).filter(Boolean).length;
    return [
      this.tabs('mode', SKILL_TABS.map(([id, label]) => [id, `${label} ${count(id)}/${SKILL_SLOTS}`] as const), mode, (id) => (this.skillTabId = id)),
      h('div', { class: `body mode-${mode}` }, h('div', { class: 'list' }, h('div', { class: 'slots' }, ...slots), ...entries), this.skillInfo(this.skill[mode])),
    ];
  }

  private skillInfo(id: SkillId): HTMLElement {
    const { player } = this.world;
    const { skills, inventory } = player;
    const s = skills.states[id];
    const def = SKILLS[id];
    const head = [
      h('h3', {}, `${def.skillName} `, h('span', { class: `badge ${def.mode}` }, SKILL_MODE_LABEL[def.mode])),
      h('p', { style: `font-size:15px;color:${GRADES[def.grade].color}` }, `${GRADES[def.grade].name} ${SKILL_TYPE_LABEL[def.skillType]} 무공`),
      h('p', { class: 'dim' }, def.description),
      def.mode === 'active' ? h('div', { class: 'line' }, h('span', {}, `MP ${def.mpCost}`), h('span', {}, `재사용 ${def.cooldown}초`)) : h('p', { class: 'dim' }, '장착한 동안 늘 적용됩니다.'),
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
      def.practice && h('p', { class: 'dim' }, `장착하고 ${PRACTICE_LABEL[def.practice.trigger]} 숙련도가 오릅니다`),
      ...lines, h('div', { class: 'actions' }, def.mode === 'active' && h('button', { id: 'auto', onClick: toggleAuto }, `자동 사용  ${s.autoUseEnabled ? '켜짐' : '꺼짐'}`),
      skills.isEquipped(id)
        ? h('button', { id: 'unequip', onClick: () => this.done(unequipSkill(player, id), `${withObject(def.skillName)} 해제했습니다`) }, '장착 해제')
        : h('div', { class: 'row' }, ...skills.slotsFor(id).map((old, i) => h('button', {
          id: `equip-${i}`, class: 'main', onClick: () => this.done(equipSkill(player, id, i), `${withObject(def.skillName)} ${i + 1}번 칸에 장착했습니다`),
        }, old ? `${i + 1}번 교체` : `${i + 1}번 장착`)))));
  }

  // --- 인벤토리 ---

  private itemHead(def: ItemDef): HTMLElement[] {
    const { name, color } = GRADES[def.grade];
    const kind = def.type === 'equipment' ? SLOT_LABEL[def.slot] : ITEM_TYPE_LABEL[def.type];
    const low = this.world.player.level < def.level;
    return [
      h('h3', { style: `color:${color}` }, def.name), h('p', { style: `color:${color};font-size:15px` }, `${name} ${kind}`),
      h('p', { class: 'dim' }, def.description), h('p', { id: 'need-level', class: low ? 'warn' : 'dim' }, `${def.type === 'equipment' ? '착용' : '사용'} 가능 레벨 ${def.level}${low ? ` (지금 ${this.world.player.level})` : ''}`),
    ];
  }

  /** 레벨이 모자라 아직 쓸 수 없는 아이템의 안내 */
  private levelNote(def: ItemDef): HTMLElement | null {
    const short = def.level - this.world.player.level;
    return short > 0 ? h('p', { id: 'level-note', class: 'warn' }, `${short}레벨을 더 올리면 ${def.type === 'equipment' ? '착용' : '사용'}할 수 있습니다`) : null;
  }

  private gearInfo(stack: ItemStack, current: ItemStack | null): HTMLElement[] {
    const compare = stack !== current && current !== null;
    const def = itemDef(stack.itemId);
    const effect = def.type === 'equipment' && def.weaponEffect ? WEAPON_EFFECTS[def.weaponEffect] : null;
    const lines = gearLines(stack, current).map((l) => h('div', { class: 'line' }, h('span', { class: 'dim' }, l.label),
      h('span', {}, l.value, compare && Math.abs(l.diff) > 1e-6 && h('span', { class: l.diff > 0 ? 'up' : 'down' }, ` (${l.diffText})`))));
    if (effect) lines.push(h('div', { id: 'effect', class: 'effect' }, h('b', {}, `특수 효과: ${effect.name}`), h('span', {}, effect.description)));
    return lines;
  }

  /** 지금 낀 장비와 비교한 능력치 */
  private details(def: ItemDef, stack: ItemStack): HTMLElement[] {
    if (def.type === 'book') return skillLines(def.skill, 0).map(([a, b]) => h('div', { class: 'line' }, h('span', { class: 'dim' }, a), h('span', {}, b)));
    if (def.type !== 'equipment') return [];
    const worn = this.world.player.inventory.equipped[def.slot];
    return [...this.gearInfo(stack, worn), h('p', { class: 'dim' }, worn ? `장착 중: ${itemDef(worn.itemId).name}` : '이 자리에 장착한 장비가 없습니다')];
  }

  /** list는 화면에 보이는 순서. Shift로 범위를 고를 때 쓴다 */
  private grid(items: ItemStack[], voids: number): HTMLElement {
    const { picking } = this;
    return h('div', { class: `grid${picking.active ? ' picking' : ''}` }, ...items.map((i) => {
      const def = itemDef(i.itemId);
      const barred = picking.active && picking.check(i) !== 'ok';
      const mark = picking.active ? (picking.has(i.uid) ? ' picked' : barred ? ' barred' : '') : i.uid === this.uid ? ' on' : '';
      const low = def.type === 'equipment' && this.world.player.level < def.level;
      const click = (e: MouseEvent) => {
        // PC에서는 Ctrl이나 Shift를 누른 채 클릭해도 여러 개를 고른다.
        const many = e.ctrlKey || e.metaKey || e.shiftKey;
        if (many && !picking.active) picking.start();
        if (picking.active) this.pick(i, e.shiftKey ? items : null);
        else { this.uid = i.uid; this.render(); }
      };
      const cell = h('button', { id: `item-${i.itemId}`, class: `cell${mark}`, style: `--grade:${GRADES[def.grade].color}`, onClick: click },
        this.img(itemIcon(def)), i.count > 1 && h('i', {}, i.count), low && h('em', {}, `Lv.${def.level}`),
        picking.active && h('b', { class: 'tick' }, picking.has(i.uid) ? '✓' : barred ? (def.keep ? '보호' : '잠금') : ''));
      cell.dataset.uid = `${i.uid}`;
      return cell;
    }), ...Array.from({ length: voids }, () => h('div', { class: 'void' })));
  }

  // --- 여러 개 고르기 ---

  private pick(stack: ItemStack, range: ItemStack[] | null = null): void {
    const result = range ? this.picking.extend(range, stack) : this.picking.toggle(stack);
    if (result === 'protected') this.say('주요 재료와 주문서는 팔 수 없습니다');
    else if (result === 'locked') this.say("희귀 이상과 비법서는 '희귀 이상 허용'을 켜야 고를 수 있습니다");
    this.render();
  }

  /** 고르는 동안 설명 대신 보이는 합계와 단추. items는 지금 탭에 보이는 것 */
  private pickInfo(items: ItemStack[]): HTMLElement {
    const { picking } = this;
    const bag = this.world.player.inventory.items;
    const { picks, count, gold, precious } = picking.summary(bag);
    const act = (run: () => void) => () => {
      run();
      this.render();
    };
    return h('div', { class: 'info' },
      h('h3', {}, '여러 개 팔기'),
      h('div', { class: 'line' }, h('span', { class: 'dim' }, '선택'), h('b', { id: 'pick-count' }, `${picks.length}칸, ${count}개`)),
      h('div', { class: 'line' }, h('span', { class: 'dim' }, '예상 판매 금액'), h('b', { id: 'pick-gold', style: 'color:#ffd97c' }, `${gold.toLocaleString()}냥`)),
      precious.length > 0 && h('p', { class: 'warn' }, `희귀 이상이나 비법서 ${precious.length}칸이 들어 있습니다.`),
      h('p', { class: 'dim' }, '칸을 눌러 고르거나 뺍니다. 전체 선택은 이 탭의 일반과 고급만 고릅니다. 장착 중인 장비는 가방에 없으므로 팔리지 않습니다.'),
      h('div', { class: 'actions pick' },
        h('div', { class: 'row' }, h('button', { id: 'pick-all', onClick: act(() => picking.selectAll(items)) }, '전체 선택'), h('button', { id: 'pick-none', disabled: picks.length === 0, onClick: act(() => picking.clear()) }, '선택 해제')),
        h('div', { class: 'row' }, h('button', { id: 'pick-precious', class: picking.allowPrecious ? 'on' : '', onClick: act(() => picking.setAllowPrecious(!picking.allowPrecious, bag)) }, `희귀 이상 ${picking.allowPrecious ? '허용됨' : '허용'}`), h('button', { id: 'pick-end', onClick: act(() => picking.stop()) }, '선택 종료')),
        h('button', { id: 'pick-sell', class: 'main', disabled: picks.length === 0, onClick: () => this.confirmSellMany() }, '선택 아이템 판매')));
  }

  private confirmSellMany(): void {
    const { picks, count, gold, precious } = this.picking.summary(this.world.player.inventory.items);
    if (picks.length === 0) return;
    const names = precious.slice(0, 4).map((i) => itemDef(i.itemId).name).join(', ');
    const sell = () => {
      const sold = this.world.shop.sellMany(picks, precious.length > 0);
      this.picking.clear();
      this.done(sold ? 'ok' : 'invalid', `${sold?.count}개를 팔아 ${sold?.gold.toLocaleString()}냥을 받았습니다`);
    };
    const body = (warning: string | null) => [warning && h('p', { class: 'warn' }, warning), h('p', {}, `${picks.length}칸 ${count}개, 받을 금액 `, h('b', { style: 'color:#ffd97c' }, `${gold.toLocaleString()}냥`))];
    const last = () => this.confirm('정말 팔까요?', body(`${names}${precious.length > 4 ? ` 외 ${precious.length - 4}칸` : ''}. 희귀 이상과 비법서는 판 뒤에 되돌릴 수 없습니다.`), '귀한 아이템도 판매', sell);
    this.confirm('선택 아이템 판매', body(precious.length ? `희귀 이상이나 비법서가 ${precious.length}칸 있습니다. 다음 화면에서 한 번 더 확인합니다.` : null), precious.length ? '다음' : '판매', precious.length ? last : sell);
  }

  private bagTabView(): HTMLElement[] {
    const { player } = this.world;
    const { inventory } = player;
    const items = inventory.items.filter((i) => itemDef(i.itemId).type === this.bagTab);
    const picked = items.find((i) => i.uid === this.uid) ?? items[0];
    this.uid = picked?.uid ?? 0;
    const info: (HTMLElement | null | false)[] = [];
    if (picked) {
      const def = itemDef(picked.itemId);
      const use = { equipment: ['장착', `${withObject(def.name)} 장착했습니다`], book: ['사용', '새 무공을 익혔습니다. 무공 창에서 장착하세요'], consumable: ['사용', `${withObject(def.name)} 썼습니다`], material: null }[def.type];
      info.push(...this.itemHead(def), ...this.details(def, picked), h('div', { class: 'actions' }, h('p', { class: 'dim' }, def.keep ? `보유 ${picked.count}개, 팔 수 없는 아이템` : `보유 ${picked.count}개, 판매가 ${sellPrice(def)}냥`),
        this.levelNote(def),
        h('div', { class: 'row' }, use && h('button', { id: 'use', class: 'main', disabled: player.level < def.level, onClick: () => this.done(useItem(player, picked.uid), use[1]) }, use[0]), !def.keep && h('button', { id: 'sell', onClick: () => this.confirmSell(picked) }, '판매')),
        h('button', { id: 'pick-start', onClick: () => { this.picking.start(); this.render(); } }, '여러 개 팔기')));
    }
    return [
      this.tabs('bag', BAG_TABS.map((t) => [t, ITEM_TYPE_LABEL[t]] as const), this.bagTab, (t) => (this.bagTab = t)),
      h('div', { class: 'body' }, h('div', { class: 'list' }, this.grid(items, inventory.freeSlots)),
        this.picking.active ? this.pickInfo(items) : h('div', { class: 'info' }, ...(picked ? info : [h('p', { class: 'dim' }, '이 탭에는 아이템이 없습니다. 몬스터를 사냥하거나 상점에서 구해 보세요.')]))),
    ];
  }

  // --- 상점 ---

  private shopTabView(): HTMLElement[] {
    const { player, shop } = this.world;
    const tabs = this.tabs('shop', SHOP_TABS, this.shopTab, (t) => {
      this.shopTab = t;
      this.picking.stop();
    });
    if (this.shopTab === 'sell') {
      const { items } = player.inventory;
      const picked = items.find((i) => i.uid === this.uid) ?? items[0];
      this.uid = picked?.uid ?? 0;
      return [tabs, h('div', { class: 'body' }, h('div', { class: 'list' }, this.grid(items, 0)),
        this.picking.active ? this.pickInfo(items) : h('div', { class: 'info' }, ...(picked
          ? [...this.itemHead(itemDef(picked.itemId)), ...this.details(itemDef(picked.itemId), picked), h('div', { class: 'actions' }, h('p', {}, itemDef(picked.itemId).keep ? '팔 수 없는 아이템입니다' : `보유 ${picked.count}개, 한 개에 ${sellPrice(itemDef(picked.itemId))}냥`),
            h('button', { id: 'sell', class: 'main', disabled: itemDef(picked.itemId).keep, onClick: () => this.confirmSell(picked) }, '판매'), h('button', { id: 'pick-start', onClick: () => { this.picking.start(); this.render(); } }, '여러 개 팔기'))]
          : [h('p', { class: 'dim' }, '팔 수 있는 아이템이 없습니다. 장착 중인 장비는 먼저 해제해야 팔 수 있습니다.')])))];
    }
    const { fixed, random } = shop.offers(this.shopTab);
    const name = (o: Offer) => `${o.index ?? 'f'}:${o.itemId}`;
    const picked = [...fixed, ...random].find((o) => name(o) === this.offer) ?? fixed[0];
    this.offer = name(picked);
    const entry = (o: Offer) => {
      const def = itemDef(o.itemId);
      const status = shop.check(o);
      return h('button', { id: `offer-${name(o)}`, class: `entry${o === picked ? ' on' : ''}${['sold', 'learned'].includes(status) ? ' off' : ''}`, onClick: () => { this.offer = name(o); this.render(); } },
        this.img(itemIcon(def)), h('span', { style: `color:${GRADES[def.grade].color}` }, def.name, h('small', {}, status === 'sold' ? '품절' : status === 'learned' ? '습득 완료' : GRADES[def.grade].name, h('span', { class: `need${player.level < def.level ? ' low' : ''}` }, ` Lv.${def.level}부터`))), h('b', {}, `${o.price.toLocaleString()}냥`));
    };
    const def = itemDef(picked.itemId);
    const status = shop.check(picked);
    const preview: ItemStack = { uid: 0, itemId: def.id, count: 1, enhancementLevel: 0 };
    return [tabs, h('div', { class: 'body' },
      h('div', { class: 'list' }, h('h3', {}, `오늘의 귀한 물건 (${this.minutesLeft}분 뒤 바뀜)`), ...random.map(entry), h('h3', {}, '늘 있는 물건'), ...fixed.map(entry)),
      h('div', { class: 'info' }, ...this.itemHead(def), ...this.details(def, preview), h('div', { class: 'actions' }, h('p', { class: 'dim' }, `가진 수량 ${player.inventory.countOf(def.id)}개`), status !== 'ok' && h('p', { class: 'warn' }, FAIL[status]), this.levelNote(def),
        h('button', { id: 'buy', class: 'main', disabled: status !== 'ok', onClick: () => this.confirmBuy(picked) }, `${picked.price.toLocaleString()}냥에 구매`))))];
  }

  // --- 사냥터 ---

  private zoneTab(): HTMLElement[] {
    const { world } = this;
    const { level } = world.player;
    const best = recommendedZone(level);
    const picked = zoneDef(this.zone ?? world.zone!.id);
    const entries = ZONES.map((z) => {
      const here = z === world.zone;
      const locked = level < z.entryLevel;
      return h('button', { id: `zone-${z.id}`, class: `entry zone${z === picked ? ' on' : ''}${locked ? ' off' : ''}`, style: `--zone:${z.look.map[0]}`, onClick: () => { this.zone = z.id; this.render(); } },
        h('i', { class: 'swatch' }), h('span', {}, z.name, h('small', {}, `추천 레벨 ${z.level[0]}~${z.level[1]}`)),
        h('span', { class: 'marks' }, here && h('small', { class: 'mark here' }, '현재'), z === best && h('small', { class: 'mark best' }, '추천'), locked && h('small', { class: 'mark' }, `${z.entryLevel}레벨부터`)));
    });
    return [h('div', { class: 'body' }, h('div', { class: 'list' }, ...entries), this.zoneInfo(picked))];
  }

  private zoneInfo(z: ZoneDef): HTMLElement {
    const { world } = this;
    const { level } = world.player;
    const gap = levelGap(z, level);
    const status = world.canTravel(z.id);
    const types = z.monsters.map((m) => m.type);
    const defs = types.map((t) => MONSTERS[t]);
    const span = (values: number[]) => `${Math.min(...values).toLocaleString()}~${Math.max(...values).toLocaleString()}`;
    const bosses: MonsterType[] = z.lord ? [z.midBoss.type, z.lord.type] : [z.midBoss.type];
    const active = z === world.zone ? world.bosses?.active : null;
    const row = (label: string, value: string, tone = '') => h('div', { class: 'line' }, h('span', { class: 'dim' }, label), h('span', { class: tone }, value));
    const progress = world.progress[z.id];
    const back = world.previousZone && world.previousZone !== world.zone?.id ? zoneDef(world.previousZone) : null;
    return h('div', { class: 'info' },
      h('h3', {}, z.name), h('p', { class: 'dim' }, z.description),
      row('추천 레벨', `${z.level[0]}~${z.level[1]}`),
      row('내 레벨과의 차이', gap === 0 ? '알맞음' : gap < 0 ? `${-gap} 모자람` : `${gap} 넘음`, gap === 0 ? 'up' : gap < 0 ? 'down' : ''),
      row('입장', level >= z.entryLevel ? '가능' : `레벨 ${z.entryLevel}부터`, level >= z.entryLevel ? 'up' : 'down'),
      row('한 마리의 경험치', span(defs.map((d) => d.exp))), row('한 마리의 골드', `${span(defs.flatMap((d) => d.gold))}냥`),
      h('h3', {}, '주요 보상'),
      h('div', { class: 'drops' }, ...notableDrops([...bosses, ...types], 6).map((id) => {
        const def = itemDef(id);
        return h('span', { style: `color:${GRADES[def.grade].color}` }, this.img(itemIcon(def)), def.name);
      })),
      h('h3', {}, '몬스터'), ...defs.map((d) => row(d.name, `Lv.${d.level}`)),
      h('h3', {}, '준보스와 주인'),
      ...bosses.map((t) => h('div', { class: 'line' }, h('span', { class: 'boss' }, `${RANK_LABEL[MONSTERS[t].rank]} ${MONSTERS[t].name}`), h('span', { class: active?.type === t ? 'down' : 'dim' }, active?.type === t ? '출현 중' : `Lv.${MONSTERS[t].level}`))),
      h('p', { class: 'dim' }, `사냥하다 보면 준보스가 나타납니다.${z.lord ? ` 준보스를 ${z.lord.midBossKills}번 물리치면 주인이 나타납니다 (${Math.min(progress.towardLord, z.lord.midBossKills)}/${z.lord.midBossKills}).` : ''}`),
      row('지금까지 처치', `${progress.kills.toLocaleString()}마리, 준보스 ${progress.bossKills}번`),
      h('div', { class: 'actions' },
        h('button', { id: 'travel', class: 'main', disabled: status !== 'ok', onClick: () => this.onTravel(z.id) }, { ok: `${withDirection(z.name)} 이동`, same: '지금 있는 곳', level: `레벨 ${z.entryLevel}부터 입장`, dead: '쓰러져 있습니다' }[status]),
        back && back !== z && world.canTravel(back.id) === 'ok' && h('button', { id: 'travel-back', onClick: () => this.onTravel(back.id) }, `이전: ${back.name}`)));
  }

  private confirmBuy(offer: Offer): void {
    const { shop, player } = this.world;
    const def = itemDef(offer.itemId);
    let max = 1;
    if (def.type === 'consumable') while (max < 99 && shop.check(offer, max + 1) === 'ok') max++;
    const short = player.level < def.level;
    this.ask(def.name, '구매', offer.price, max, short ? `레벨 ${def.level}부터 ${def.type === 'equipment' ? '착용' : '사용'}할 수 있습니다. 지금은 가방에 보관만 됩니다.` : null, (n) => this.done(shop.buy(offer, n), `${def.name} ${n}개를 샀습니다. 남은 골드 ${(player.gold).toLocaleString()}냥`));
  }

  private confirmSell(stack: ItemStack): void {
    const def = itemDef(stack.itemId);
    this.ask(def.name, '판매', sellPrice(def), stack.count, isPrecious(def) ? `${GRADES[def.grade].name} ${ITEM_TYPE_LABEL[def.type]}입니다. 판 아이템은 되돌릴 수 없습니다.` : null, (n) => {
      const earned = this.world.shop.sell(stack.uid, n);
      this.done(earned > 0 ? 'ok' : 'invalid', `${def.name} ${n}개를 팔아 ${earned.toLocaleString()}냥을 받았습니다`);
    });
  }

  /** 내용을 보여 주고 확인을 받는다. 확인은 한 번만 처리된다. */
  private confirm(title: string, body: (Node | string | null | false)[], verb: string, act: () => void): void {
    const finish = (ok: boolean) => {
      if (!this.dialog) return;
      this.dialog.remove();
      this.dialog = null;
      if (ok) act();
    };
    this.dialog?.remove();
    this.dialog = h('div', { id: 'dialog', class: 'dialog' }, h('div', {}, h('h3', { style: 'margin:0' }, title), ...body,
      h('div', { class: 'row' }, h('button', { id: 'cancel', onClick: () => finish(false) }, '취소'), h('button', { id: 'ok', class: 'main', onClick: () => finish(true) }, verb))));
    this.root.append(this.dialog);
  }

  /** 수량을 고르고 확인을 받는다. */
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
    this.confirm(`${name} ${verb}`, [
      warning && h('p', { class: 'warn' }, warning),
      max > 1 && h('div', { class: 'row', style: 'justify-content:center' }, step('minus', '-', () => count - 1), number, step('plus', '+', () => count + 1), step('max', '최대', () => max)),
      h('p', {}, verb === '구매' ? '낼 금액 ' : '받을 금액 ', total),
    ], verb, () => act(count));
  }
}
