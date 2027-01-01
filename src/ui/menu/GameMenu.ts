import type Phaser from 'phaser';
import type { ItemStack } from '../../characters/Inventory';
import type { UiKey } from '../../assets/manifest/ui';
import {
  BAG_SIZE, EQUIP_SLOTS, GRADES, ITEM_TYPE_LABEL, SLOT_LABEL, classOnly, gearLabel, isPrecious, itemDef, sellPrice, slotLabel, usableBy,
  type EquipSlot, type Grade, type ItemDef, type ItemType, type ScrollItem,
} from '../../data/items';
import { ATTRIBUTES, ATTRIBUTE_KEYS, SPECIALTY, effectivePoints, nextEfficiency, noAttributes, recommend, spentPoints, type AttributeKey, type Attributes } from '../../data/attributes';
import { CLASSES, CLASS_IDS, classDef, isPlayable, type ClassId } from '../../data/classes';
import { stackName } from '../../data/enhance';
import { notableDrops, scrollChance } from '../../data/loot';
import { MONSTERS, RANK_LABEL, dangerOf, type MonsterType } from '../../data/monsters';
import { MAX_LEVEL, expToNext } from '../../data/levels';
import type { ShopTab } from '../../data/shop';
import { ARTS, ART_OPEN, ART_STAGES, artStage } from '../../data/mastery';
import {
  DISCIPLINES, MASTERY_LEVELS, PRACTICE_LABEL, SKILLS, SKILL_MODE_LABEL, SKILL_SLOTS, SKILL_TYPE_LABEL, mastered, masteryLevel, skillsOf, stageOf, type SkillId, type SkillMode,
} from '../../data/skills';
import { STAT_KEYS, STAT_LABEL, combatPower, formatStat } from '../../data/stats';
import { WEAPON_EFFECTS } from '../../data/weaponEffects';
import { PREVIEW, TOWN_OPEN } from '../../data/features';
import { TOWN_ID, TOWNS, type PlaceId } from '../../data/town';
import type { SoundId } from '../../data/sounds';
import { play } from '../../systems/AudioManager';
import { ZONES, expShare, levelGap, recommendedZone, zoneAdvice, zoneDef, type ZoneDef, type ZoneId } from '../../data/zones';
import { levelFree } from '../../systems/adminShop';
import { discard, equipSkill, investAttributes, resetAttributes, sortBag, takeOff, unequipSkill, useItem, type UseResult } from '../../systems/actions';
import { snapshot } from '../../systems/save';
import { SellSelection } from '../../systems/SellSelection';
import type { BuyResult, Offer } from '../../systems/Shop';
import { withDirection, withObject } from '../../systems/text';
import { fareText, rideFare, rideQuestion, rideShort } from '../rideAsk';
import { MAX_GRANT, type DevFilter, type GrantResult } from '../../systems/DevShop';
import type { ScrollResult, World } from '../../systems/World';
import { SKILL_ICON, SLOT_ICON, iconUrl, itemIcon } from '../icons';
import type { RankRow, Ranking } from '../../online/OnlineGame';
import type { StorageAnswer } from '../../online/PlayLink';
import type { StorageMove } from '../../online/storage';
import type { TownServices } from '../../systems/localTown';
import { ArtsView } from './ArtsView';
import { AdminShopView } from './AdminShopView';
import { BoardView } from './BoardView';
import { ForgeView } from './ForgeView';
import { PedlarView } from './PedlarView';
import { StorageView } from './StorageView';
import { plusMark, type TownHost } from './townHost';
import { gearLines, skillLines } from './describe';
import { previewNotice } from '../previewBadge';
import { FIRST_TIPS, type FirstTip } from '../../data/guide';
import { firstTime } from '../../systems/tips';
import { h } from './dom';
import './menu.css';

export type MenuTab = 'character' | 'skill' | 'bag' | 'shop' | 'zone' | 'storage' | 'rank' | 'dev' | 'admin' | 'forge' | 'pedlar' | 'board';
/** 다른 탭과 섞지 않고 따로 여는 창과 그 제목 */
/** 탭마다 물음표를 누르면 펼칠 가이드의 항목 */
const HELP: Partial<Record<MenuTab, string>> = {
  character: 'attributes', skill: 'art-how', bag: 'keep-gear', shop: 'shop', zone: 'zones', storage: 'storage', forge: 'forge-rate', pedlar: 'shop',
};
const ALONE: Partial<Record<MenuTab, string>> = { rank: '캐릭터 랭킹', forge: '대장간 · 장비 강화', pedlar: '보따리상 · 공통 입고 상품', board: '청운마을 게시판' };
const TABS: [MenuTab, string][] = [['character', '캐릭터'], ['skill', '무공'], ['bag', '인벤토리'], ['shop', '상점'], ['zone', '사냥터'], ['storage', '창고'], ['dev', '개발자 상점'], ['admin', '관리자 상점']];
const SKILL_TABS = Object.entries(SKILL_MODE_LABEL) as [SkillMode, string][];
const BAG_TABS: ItemType[] = ['equipment', 'book', 'consumable', 'scroll', 'material'];
const SHOP_TABS: [ShopTab | 'sell', string][] = [['equipment', '장비'], ['book', '무공비법서'], ['goods', '잡화'], ['sell', '판매']];
const WIDTH = 640;
/** 가방 한 쪽에 보이는 칸. 300칸을 한꺼번에 그리지 않는다 */
const PAGE_SIZE = 60;
/** 빈칸이 이만큼 남으면 미리 알린다 */
const BAG_LOW = 15;
/** 아이템을 이만큼(ms) 누르고 있으면 여러 개를 고르는 상태가 된다 */
const LONG_PRESS = 500;
/** 누른 채 이만큼(px) 움직이면 목록을 미는 것으로 본다 */
const PRESS_SLOP = 10;

/** 랭킹 한 쪽의 줄 수(DB 함수 ranking과 같다)와, 다시 묻지 않고 보여 주는 시간(ms) */
const RANK_PAGE = 50;
const RANK_KEEP = 60_000;
/** 새로고침을 다시 누를 수 있을 때까지(ms) */
const RANK_AGAIN = 5000;

type Result = UseResult | BuyResult | ScrollResult | GrantResult;
const FAIL: Record<Exclude<Result, 'ok'>, string> = {
  class: '지금 직업으로는 쓸 수 없습니다', cooldown: '아직 다시 마실 수 없습니다',
  zone: '이 주문서에 적힌 사냥터에서만 쓸 수 있습니다', busy: '이미 준보스나 보스가 있어 쓸 수 없습니다', noRoom: '보스가 나타날 자리가 없습니다. 넓은 곳으로 옮겨 주세요', denied: '개발자 계정만 쓸 수 있습니다',
  level: '레벨이 모자랍니다', learned: '이미 익힌 무공입니다', useless: '이미 가득 차 있습니다', full: '가방에 빈칸이 없습니다',
  dead: '쓰러져 있어 쓸 수 없습니다', invalid: '지금은 할 수 없습니다', gold: '골드가 모자랍니다', sold: '이미 팔린 상품입니다', unlearned: '아직 익히지 않은 무공입니다', storage: '저장하지 못해 되돌렸습니다', unspent: '되돌릴 스텟 투자가 없습니다',
};

const formatRate = (rate: number): string => `${Math.round(rate * 1000) / 10}%`;

/** 캐릭터, 무공, 인벤토리, 상점, 사냥터 창. 화면 오른쪽에 붙으며 열려 있는 동안에도 게임은 계속된다. */
export class GameMenu {
  private readonly root = h('div');
  private readonly note = h('div', { class: 'note' });
  private tab: MenuTab = 'character';
  private bagTab: ItemType = 'equipment';
  private shopTab: ShopTab | 'sell' = 'equipment';
  private slot: EquipSlot = 'weapon';
  private sheet: 'gear' | 'attributes' = 'gear';
  /** 아직 확정하지 않은 투자 */
  private plan: Attributes = noAttributes();
  private skillTabId: SkillMode = 'active';
  /** 탭마다 고른 무공 */
  private readonly skill: Record<SkillMode, SkillId>;
  private zone: ZoneId | null = null;
  /** 쪽마다 받아 둔 랭킹. 열쇠는 직업과 그 쪽의 첫 순위 */
  private readonly ranks = new Map<string, { at: number; data: Ranking }>();
  private readonly store: StorageView | null;
  /** 마을의 화면. 마을을 켜지 않았으면 없다 */
  private readonly townViews: { forge: ForgeView; pedlar: PedlarView; board: BoardView; admin: AdminShopView | null; arts: ArtsView | null } | null = null;
  /** 관리자 상점과 개발자 상점에서 보고 있는 갈래 */
  private staffTab: 'items' | 'arts' = 'items';
  private rankFrom = 1;
  /** 직업별 랭킹. null이면 전체 */
  private rankClass: ClassId | null = null;
  private rankState: 'ok' | 'loading' | 'failed' | 'slow' = 'ok';
  /** 늦게 온 앞의 답을 버리기 위한 번호 */
  private rankAsk = 0;
  private uid = 0;
  /** 가방에서 보고 있는 쪽. 0부터 센다 */
  private page = 0;
  private offer = '';
  private readonly dev: DevFilter = { text: '', grade: null, type: null, slot: null };
  private devItem = '';
  private devCount = 1;
  /** 글자를 치는 동안 새로 만들면 입력이 끊기므로 한 번만 만든다 */
  private devSearch: HTMLInputElement | null = null;
  private dialog: HTMLElement | null = null;
  private drawn = '';
  private pressing = false;
  private readonly picking = new SellSelection();
  /** 길게 누른 뒤 손을 뗄 때 생기는 클릭을 한 번 흘려보낸다 */
  private swallowClick = false;
  private nextCheck = 0;
  private noteTimer = 0;
  /** 창을 없앨 때 함께 거두는 이벤트 */
  private readonly listeners = new AbortController();
  /** 메뉴를 연 화면 프레임. 여는 터치가 곧바로 닫기로 처리되지 않게 한다 */
  openedFrame = -1;

  /** 게임 가이드의 한 항목을 연다. 열린 창은 그대로 두어 가이드를 닫으면 돌아온다 */
  onGuide: ((article: string) => void) | null = null;
  /** 삯을 내고 사냥터로 바로 떠난다 */
  onRide: ((to: ZoneId, price: number, by: 'menu') => void) | null = null;
  /** 이번에 처음 연 창. 한 줄 안내를 보인다 */
  private firstOpen: FirstTip | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    /** 아이템이나 골드가 바뀐 직후 저장한다. 저장했으면 true */
    private readonly onChange: () => boolean,
    private readonly onTravel: (to: PlaceId) => void,
    /** 저장하고 캐릭터 선택 화면으로 나간다. 저장하지 못했으면 나가지 않고 false를 돌려준다 */
    private readonly onSwitch: (force: boolean) => Promise<boolean>,
    /** 서버에 저장하는 온라인 게임인지 */
    private readonly remote = false,
    /** 서버의 랭킹을 묻는다. 온라인이 아니면 없고, 랭킹 탭도 보이지 않는다 */
    private readonly askRanking: ((from: number, classId: ClassId | null) => Promise<Ranking>) | null = null,
    /** 계정 공유 창고를 보거나 옮긴다. 온라인이 아니면 없고, 창고 탭도 보이지 않는다 */
    moveStorage: ((moves: readonly StorageMove[]) => Promise<StorageAnswer>) | null = null,
    town: TownServices | null = null,
    /** 팔도 지도를 편다. 마을을 켠 빌드에서만 쓴다 */
    private readonly onWorld: () => void = () => undefined,
    /** 관리자가 고른 무공의 단계를 보여 준다 */
    onPreview: (skill: SkillId, stage: number) => void = () => undefined,
  ) {
    this.store = moveStorage && new StorageView({
      world, move: moveStorage, img: (key) => this.img(key), head: (def, level) => this.itemHead(def, level), details: (def, stack) => this.details(def, stack),
      say: (message) => this.say(message), render: () => { if (this.isOpen && this.tab === 'storage') this.render(); },
      askCount: (title, verb, max, act) => this.askCount(title, verb, max, act), search: (id, label, input) => this.searchBox(id, label, input),
    });
    if (TOWN_OPEN && town) {
      const host: TownHost = {
        world, town, img: (key) => this.img(key), head: (def, level) => this.itemHead(def, level), details: (def, stack) => this.details(def, stack), say: (message) => this.say(message),
        render: () => { if (this.isOpen && (this.tab === 'dev' || this.tab in this.townViews!)) this.render(); },
        confirm: (title, body, verb, act) => this.confirm(title, body, verb, act), counter: (max, n, changed) => this.counter(max, n, changed), search: (id, label, input) => this.searchBox(id, label, input),
        ranking: askRanking && { view: () => this.rankTab(), show: () => this.showRanking() },
      };
      this.townViews = { forge: new ForgeView(host), pedlar: new PedlarView(host), board: new BoardView(host), admin: town.grant ? new AdminShopView(host) : null, arts: town.arts ? new ArtsView(host, onPreview) : null };
    }
    const first = (mode: SkillMode) => skillsOf(world.player.classId).find((id) => SKILLS[id].mode === mode)!;
    this.skill = { active: first('active'), passive: first('passive') };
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
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, release, { signal: this.listeners.signal });
    // 첫 안내는 자리를 차지하므로 창을 쓰기 시작하면 거둔다. 좁은 화면에서 아래 단추가 밀려나지 않는다.
    this.root.addEventListener('click', (e) => { if (!(e.target as Element).closest('.first-tip, header')) this.firstOpen = null; }, { capture: true });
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
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, cancel, { signal: this.listeners.signal });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('click', (e) => {
      if (!this.swallowClick) return;
      this.swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    }, { capture: true });
  }

  destroy(): void {
    this.listeners.abort();
    this.root.remove();
  }

  get isOpen(): boolean {
    return this.root.classList.contains('open');
  }

  open(tab: MenuTab): void {
    if (!this.has(tab)) return;
    this.tab = tab;
    this.page = 0;
    this.dialog = null;
    this.picking.stop();
    this.zone = null;
    this.openedFrame = this.scene.game.loop.frame;
    this.root.classList.add('open');
    play('ui-open');
    this.layout();
    this.show();
  }

  /** 관리자 상점이나 개발자 상점을 보던 갈래 그대로 다시 연다 */
  openStaff(): void {
    this.open(this.has('admin') ? 'admin' : 'dev');
  }

  /** 상점의 정한 갈래를 연다 */
  openShop(tab: ShopTab | 'sell'): void {
    this.shopTab = tab;
    this.open('shop');
  }

  /** 지금 보고 있는 탭 */
  get showing(): MenuTab {
    return this.tab;
  }

  has(tab: MenuTab): boolean {
    if (tab === 'dev') return this.world.devShop.available;
    if (tab === 'admin') return !!this.townViews?.admin;
    if (tab === 'forge' || tab === 'pedlar' || tab === 'board') return this.townViews !== null;
    if (this.shut(tab)) return true;
    return tab === 'rank' ? this.askRanking !== null : tab !== 'storage' || this.store !== null;
  }

  /** 시험판에서 서버가 없어 안내만 보이는 창 */
  private shut(tab: MenuTab): boolean {
    return PREVIEW && (tab === 'rank' || tab === 'storage');
  }

  /** 지금 탭을 그린다. 랭킹이면 받아 둔 것이 오래되었을 때만 서버에 묻는다. */
  private show(): void {
    this.firstOpen = null;
    if (this.shut(this.tab)) return this.render();
    if (this.tab in FIRST_TIPS && firstTime(this.tab as FirstTip)) this.firstOpen = this.tab as FirstTip;
    if (this.tab === 'storage') this.store!.open();
    if (this.tab === 'rank') return this.showRanking();
    if ((this.tab === 'dev' || this.tab === 'admin') && this.staffTab === 'arts') this.townViews?.arts?.open();
    if (this.tab === 'forge' || this.tab === 'pedlar' || this.tab === 'board') this.townViews![this.tab].open();
    this.render();
  }

  /** 랭킹을 그리고 있는지. 게시판 안에서도 볼 수 있다 */
  private get showsRank(): boolean {
    return this.isOpen && (this.tab === 'rank' || this.tab === 'board');
  }

  private get rankKey(): string {
    return `${this.rankClass ?? ''}/${this.rankFrom}`;
  }

  private showRanking(): void {
    const kept = this.ranks.get(this.rankKey);
    if (kept && Date.now() - kept.at < RANK_KEEP) {
      this.rankState = 'ok';
      this.render();
    } else void this.loadRanking();
  }

  toggle(tab: MenuTab): void {
    if (this.isOpen && this.tab === tab) this.close();
    else this.open(tab);
  }

  close(): void {
    this.plan = noAttributes();
    this.firstOpen = null;
    this.root.classList.remove('open');
    this.dialog = null;
    this.picking.stop();
  }

  /** 맨 위에 뜬 것 하나를 닫는다. 확인 창이 있으면 그것만 취소하고, 없으면 메뉴를 닫는다. 닫을 것이 없으면 false */
  back(): boolean {
    if (!this.isOpen) return false;
    if (this.dialog) {
      this.dialog.remove();
      this.dialog = null;
    } else this.close();
    return true;
  }

  /** 작은 화면에서도 글자와 단추가 너무 작아지지 않게 게임 화면과 따로 배율을 정한다. */
  layout(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    // 세로 화면에서는 폭을 다 쓰고, 목록과 설명을 위아래로 나눈다.
    const tall = w < height;
    const k = tall ? Math.min(1.5, Math.max(0.78, w < 600 ? w / 480 : w / WIDTH)) : Math.min(1.8, Math.max(0.8, height / 720));
    this.root.classList.toggle('narrow', tall && w / k < 600);
    this.root.style.width = `${Math.min(WIDTH, (w / k) * (tall ? 1 : 0.97))}px`;
    this.root.style.height = `${height / k}px`;
    this.root.style.transform = `scale(${k})`;
    this.root.classList.toggle('short', height / k < 600);
  }

  /** 매 프레임 호출한다. 내용이 바뀌었을 때만 다시 그린다. */
  update(now: number): void {
    if (!this.isOpen || this.pressing || now < this.nextCheck || document.activeElement?.closest('.filters, .form')) return;
    this.nextCheck = now + 250;
    if (this.tab === 'pedlar') this.townViews?.pedlar.tick();
    // 게시판은 내 소지품과 상관없고, 글을 쓰는 중에 다시 그리면 글자가 끊긴다.
    if (this.tab === 'board') return;
    if (this.state() !== this.drawn) this.render();
  }

  private state(): string {
    return JSON.stringify([snapshot(this.world), this.world.player.stats, this.minutesLeft, this.world.player.alive, this.world.bosses?.active?.type, this.world.devShop.available, this.world.devShop.ignoreLevel]);
  }

  private get minutesLeft(): number {
    return Math.max(1, Math.ceil((this.world.shop.nextRefresh - this.world.shop.now()) / 60000));
  }

  /** 다른 탭과 섞지 않고 따로 여는 창의 제목 */
  private aloneHead(title: string): HTMLElement[] {
    return [h('header', { class: 'alone' }, h('b', {}, title), this.helpButton(), h('button', { id: 'close', class: 'close', onClick: () => this.close() }, '✕'))];
  }

  private helpButton(): HTMLElement | false {
    const article = HELP[this.tab];
    if (!article || !this.onGuide) return false;
    const b = h('button', { id: 'help', class: 'help', onClick: () => this.onGuide!(article) }, '?');
    b.setAttribute('aria-label', '이 화면의 도움말');
    return b;
  }

  private firstTip(): HTMLElement | null {
    if (!this.firstOpen || this.firstOpen !== this.tab) return null;
    const { text, article } = FIRST_TIPS[this.firstOpen];
    return h('div', { class: 'first-tip' }, h('span', {}, text), h('button', { id: 'tip-more', onClick: () => this.onGuide?.(article) }, '자세히'),
      h('button', { id: 'tip-ok', onClick: () => { this.firstOpen = null; this.render(); } }, '확인'));
  }

  private render(): void {
    const { player, devShop } = this.world;
    // 권한을 잃으면 열려 있던 개발자 상점도 곧바로 닫는다.
    if (this.tab === 'dev' && !devShop.available) this.tab = 'shop';
    const free = player.inventory.freeSlots;
    const scroll = [...this.root.querySelectorAll('.list, .info')].map((e) => e.scrollTop);
    const key = this.root.dataset.view;
    this.root.dataset.view = [this.tab, this.bagTab, this.shopTab, this.skillTabId, this.page, this.rankKey].join();
    const body = this.shut(this.tab) ? [previewNotice()] : { character: () => this.characterTab(), skill: () => this.skillTab(), bag: () => this.bagTabView(), shop: () => this.shopTabView(), zone: () => this.zoneTab(), storage: () => this.store!.view(), rank: () => this.rankTab(), dev: () => this.staff(() => this.devTab()), forge: () => this.townViews!.forge.view(), pedlar: () => this.townViews!.pedlar.view(), board: () => this.townViews!.board.view(), admin: () => this.staff(() => this.townViews!.admin!.view()) }[this.tab]();
    const purse = h('div', { class: 'purse' }, h('span', {}, `Lv.${player.level}  전투력 ${combatPower(player.stats).toLocaleString()}`), h('span', { id: 'bag-count', class: free <= BAG_LOW ? 'warn' : '' }, `가방 ${player.inventory.items.length}/${BAG_SIZE}${free === 0 ? ' 가득 참' : free <= BAG_LOW ? ` (빈칸 ${free})` : ''}`), h('b', { id: 'gold' }, `${player.gold.toLocaleString()}냥`), !ALONE[this.tab] && this.helpButton());
    const alone = ALONE[this.tab];
    this.root.replaceChildren(
      ...(alone ? [...this.aloneHead(alone), ...(this.tab === 'forge' || this.tab === 'pedlar' ? [purse] : [])] : [
        h('header', {}, ...TABS.filter(([id]) => this.has(id)).map(([id, label]) => h('button', { id: `tab-${id}`, class: id === this.tab ? 'on' : '', onClick: () => { this.tab = id; this.page = 0; this.dialog = null; this.picking.stop(); this.show(); } }, label)),
          h('button', { id: 'close', class: 'close', onClick: () => this.close() }, '✕')),
        purse,
      ]),
      ...[this.firstTip()].filter((e) => e !== null),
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
  private done(result: Result, success: string, sound: SoundId = 'ui-item'): void {
    if (result === 'ok') play(sound);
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

  /** 관리자 상점과 개발자 상점. 아이템을 받는 화면과 무공을 시험하는 화면으로 나뉜다 */
  private staff(items: () => HTMLElement[]): HTMLElement[] {
    const arts = this.townViews?.arts;
    if (!arts) return items();
    const pick = (id: 'items' | 'arts') => {
      this.staffTab = id;
      if (id === 'arts') arts.open();
    };
    return [this.tabs('staff', [['items', '아이템'], ['arts', '무공 시험']] as const, this.staffTab, pick), ...(this.staffTab === 'arts' ? arts.view() : items())];
  }

  // --- 캐릭터 ---

  private characterTab(): HTMLElement[] {
    const { pointsLeft } = this.world.player;
    const tabs = this.tabs('sheet', [['gear', '장비와 능력치'], ['attributes', `스텟 투자${pointsLeft > 0 ? ` (${pointsLeft.toLocaleString()})` : ''}`]] as const, this.sheet, (id) => (this.sheet = id));
    return [tabs, ...(this.sheet === 'gear' ? this.gearSheet() : this.attributeSheet())];
  }

  /** 포인트를 얼마나 어디에 쓸지 고르고, 확정하기 전에 능력치가 어떻게 바뀌는지 보여 준다. */
  private attributeSheet(): HTMLElement[] {
    const { player } = this.world;
    const { plan } = this;
    const planned = spentPoints(plan);
    const left = player.pointsLeft - planned;
    const main = SPECIALTY[player.classId];
    const shift = (k: AttributeKey, by: number) => () => {
      const room = player.pointsLeft - spentPoints(this.plan);
      this.plan = { ...this.plan, [k]: Math.max(0, this.plan[k] + Math.min(by, room)) };
      this.render();
    };
    const rows = ATTRIBUTE_KEYS.map((k) => {
      const total = player.attributes[k] + plan[k];
      const step = (id: string, label: string, by: number, disabled: boolean) => h('button', { id: `${id}-${k}`, disabled, onClick: shift(k, by) }, label);
      return h('div', { id: `attr-${k}`, class: `attr${k === main ? ' main' : ''}` },
        h('div', { class: 'line' }, h('b', {}, ATTRIBUTES[k].name, k === main && h('small', { class: 'mark best' }, '특화')),
          h('span', {}, player.attributes[k].toLocaleString(), plan[k] > 0 && h('span', { class: 'up' }, ` +${plan[k].toLocaleString()}`))),
        h('div', { class: 'line' }, h('small', { class: 'dim' }, ATTRIBUTES[k].note), h('small', { class: 'dim' }, `유효 ${(Math.round(effectivePoints(total, k === main) * 10) / 10).toLocaleString()}, 효율 ${nextEfficiency(total)}%`)),
        h('div', { class: 'row' }, step('sub10', '-10', -10, plan[k] === 0), step('sub1', '-1', -1, plan[k] === 0), step('add1', '+1', 1, left === 0), step('add10', '+10', 10, left === 0), step('max', '최대', Infinity, left === 0)));
    });
    const now = player.stats;
    const next = planned > 0 ? player.computeStats({ ...player.attributes, ...Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, player.attributes[k] + plan[k]])) }) : now;
    const line = (id: string, label: string, a: string, b: string) => h('div', { id, class: 'line' }, h('span', { class: 'dim' }, label), h('span', {}, a, a !== b && h('span', { class: 'up' }, ` → ${b}`)));
    return [h('div', { class: 'body' },
      h('div', { class: 'list' }, h('div', { class: 'line' }, h('span', {}, '남은 포인트'), h('b', { id: 'points-left', style: 'color:#ffd97c' }, left.toLocaleString())), ...rows),
      h('div', { class: 'info' }, h('h3', {}, planned > 0 ? '투자한 뒤의 능력치' : '지금 능력치'),
        line('next-power', '전투력', combatPower(now).toLocaleString(), combatPower(next).toLocaleString()),
        ...STAT_KEYS.filter((k) => k !== 'moveSpeed').map((k) => line(`next-${k}`, STAT_LABEL[k], formatStat(k, now[k]), formatStat(k, next[k]))),
        h('p', { class: 'dim' }, '한 스텟에 많이 투자할수록 효율이 낮아집니다. 확정한 투자는 환골탈태단으로만 되돌릴 수 있습니다.'),
        h('div', { class: 'actions stack' },
          h('div', { class: 'row' }, h('button', { id: 'plan-auto', disabled: left === 0, onClick: () => { const more = recommend(player.classId, left, Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, player.attributes[k] + plan[k]])) as Attributes); for (const k of ATTRIBUTE_KEYS) more[k] += plan[k]; this.plan = more; this.render(); } }, '추천 배분'),
            h('button', { id: 'plan-cancel', disabled: planned === 0, onClick: () => { this.plan = noAttributes(); this.render(); } }, '취소')),
          h('button', { id: 'plan-ok', class: 'main', disabled: planned === 0, onClick: () => this.confirmPlan() }, planned > 0 ? `${planned.toLocaleString()}포인트 확정` : '확정')))),
    ];
  }

  private confirmPlan(): void {
    const plan = { ...this.plan };
    const list = ATTRIBUTE_KEYS.filter((k) => plan[k] > 0).map((k) => `${ATTRIBUTES[k].name} +${plan[k].toLocaleString()}`).join(', ');
    this.confirm('스텟에 투자할까요?', [h('p', {}, list), h('p', { class: 'dim' }, '확정한 투자는 환골탈태단으로만 되돌릴 수 있습니다.')], '확정', () => {
      const result = investAttributes(this.world.player, plan, this.onChange);
      if (result === 'ok') this.plan = noAttributes();
      this.say(result === 'ok' ? '스텟에 투자했습니다' : FAIL[result]);
      this.render();
    });
  }

  private confirmReset(uid: number): void {
    const { player } = this.world;
    const spent = spentPoints(player.attributes);
    if (spent === 0) return this.say(FAIL.unspent);
    this.confirm('스텟을 초기화할까요?', [h('p', {}, `투자한 ${spent.toLocaleString()}포인트를 모두 돌려받습니다.`), h('p', { class: 'dim' }, '환골탈태단 하나가 사라집니다.')], '초기화', () => {
      const result = resetAttributes(player, uid, this.onChange);
      this.say(result === 'ok' ? '스텟을 초기화했습니다. 캐릭터 창에서 다시 투자하세요' : FAIL[result]);
      this.render();
    });
  }

  private gearSheet(): HTMLElement[] {
    const { player } = this.world;
    const { equipped } = player.inventory;
    const { name, look } = classDef(player.classId);
    const base = player.baseStats;
    const gear = player.inventory.bonus();
    const stack = equipped[this.slot];
    const cells = EQUIP_SLOTS.map((slot) => {
      const worn = equipped[slot];
      const grade = worn ? `--grade:${GRADES[itemDef(worn.itemId).grade].color}` : '';
      return h('button', { id: `slot-${slot}`, class: `cell${worn ? '' : ' empty'}${slot === this.slot ? ' on' : ''}`, style: grade, onClick: () => { this.slot = slot; this.render(); } }, this.img(worn ? itemIcon(itemDef(worn.itemId)) : slot === 'weapon' ? look.weaponIcon : slot === 'quiver' ? look.offhandIcon : SLOT_ICON[slot]), plusMark(worn?.enhancementLevel ?? 0));
    });
    const rows = STAT_KEYS.map((k) => {
      const buff = player.stats[k] - base[k] - (gear[k] ?? 0);
      const plus = (v: number) => (Math.abs(v) < 1e-6 ? '-' : `${v > 0 ? '+' : '-'}${formatStat(k, Math.abs(v))}`);
      return h('tr', { id: `stat-${k}` }, h('td', {}, STAT_LABEL[k]), h('td', {}, formatStat(k, base[k])), h('td', { class: 'up' }, plus(gear[k] ?? 0)), h('td', { class: 'up' }, plus(buff)), h('td', {}, formatStat(k, player.stats[k])));
    });
    return [h('div', { class: 'body' },
      h('div', { class: 'list' },
        h('div', { class: 'line' }, h('span', { id: 'who' }, `${player.name} `, h('small', { style: `color:${look.color}` }, name)), h('span', { class: 'dim' }, player.level >= MAX_LEVEL ? '최고 레벨' : `경험치 ${player.exp.toLocaleString()} / ${expToNext(player.level).toLocaleString()}`)),
        ...mastered(player.classId, player.skills).map((id) => h('div', { id: 'honor', class: 'stage mastered' }, `${SKILLS[id].skillName} 대성`)),
        h('button', { id: 'switch', class: 'wide', onClick: () => this.switchCharacter(false) }, '저장하고 다른 캐릭터로 바꾸기'),
        h('h3', {}, '장비'), h('div', { class: 'grid' }, ...cells),
        h('h3', {}, '능력치'),
        h('table', {}, h('tr', {}, ...['', '기본', '장비', '무공', '최종'].map((t) => h('th', {}, t))), ...rows)),
      h('div', { class: 'info' }, ...(stack
        ? [...this.itemHead(itemDef(stack.itemId), stack.enhancementLevel), ...this.gearInfo(stack, null), h('div', { class: 'actions' }, h('button', { id: 'takeoff', onClick: () => this.done(takeOff(player, this.slot), '장비를 해제했습니다') }, '해제'))]
        : [h('h3', {}, slotLabel(this.slot, player.classId)), h('p', { class: 'dim' }, '장착한 장비가 없습니다.'), h('div', { class: 'actions' }, h('button', { id: 'go-bag', onClick: () => { this.tab = 'bag'; this.bagTab = 'equipment'; this.render(); } }, '인벤토리에서 고르기'))]))),
    ];
  }

  private switchCharacter(force: boolean): void {
    void this.onSwitch(force).then((left) => {
      if (left) return;
      this.confirm('저장하지 못했습니다', [h('p', { class: 'warn' }, '지금 나가면 마지막으로 저장한 뒤의 진행 상황이 사라집니다.'), h('p', { class: 'dim' }, this.remote ? '인터넷 연결을 확인한 뒤 다시 해 보세요.' : '브라우저의 저장 공간을 비운 뒤 다시 해 보세요.')], '그래도 나가기', () => this.switchCharacter(true));
    });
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
    const entries = skillsOf(this.world.player.classId).filter((id) => SKILLS[id].mode === mode).map((id) => {
      const s = skills.states[id];
      const mark = skills.isEquipped(id) ? '장착' : s.isLearned ? '습득' : '미습득';
      return h('button', { id: `skill-${id}`, class: `entry${id === this.skill[mode] ? ' on' : ''}${s.isLearned ? '' : ' off'}`, onClick: () => pick(id) },
        this.img(SKILL_ICON[id]), h('span', {}, SKILLS[id].skillName, h('small', {}, s.isLearned ? DISCIPLINES[id] ? `${skills.masteryLevel(id) + 1}단계 ${DISCIPLINES[id][skills.masteryLevel(id)].name}` : `${MASTERY_LEVELS[skills.masteryLevel(id)].name} ${s.mastery.toFixed(1)}%` : SKILL_TYPE_LABEL[SKILLS[id].skillType])),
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
    const grown = [...this.artInfo(id), ...(DISCIPLINES[id] ? this.stageInfo(id) : [
      h('div', { class: 'line' }, h('span', { id: 'mastery' }, `숙련도 ${s.mastery.toFixed(2)}%`), h('b', { style: 'color:#ffd97c' }, MASTERY_LEVELS[level].name)),
      h('div', { class: 'gauge' }, h('i', { style: `width:${s.mastery}%` })),
      h('p', { class: 'dim' }, next ? `${next.name}까지 ${(next.from - s.mastery).toFixed(2)}% 남음` : '더 오를 곳이 없는 경지입니다'),
    ])];
    return h('div', { class: 'info' }, ...head, ...grown,
      def.practice && h('p', { class: 'dim' }, `장착하고 ${PRACTICE_LABEL[def.practice.trigger]} 숙련도가 오릅니다`),
      // 수련하는 무공의 공격력은 위에서 단계와 함께 보여 준다.
      ...(DISCIPLINES[id] ? lines.slice(1) : lines), h('div', { class: 'actions' }, def.mode === 'active' && h('button', { id: 'auto', onClick: toggleAuto }, `자동 사용  ${s.autoUseEnabled ? '켜짐' : '꺼짐'}`),
      skills.isEquipped(id)
        ? h('button', { id: 'unequip', onClick: () => this.done(unequipSkill(player, id), `${withObject(def.skillName)} 해제했습니다`) }, '장착 해제')
        : h('div', { class: 'row' }, ...skills.slotsFor(id).map((old, i) => h('button', {
          id: `equip-${i}`, class: 'main', onClick: () => this.done(equipSkill(player, id, i), `${withObject(def.skillName)} ${i + 1}번 칸에 장착했습니다`),
        }, old ? `${i + 1}번 교체` : `${i + 1}번 장착`)))));
  }

  /** 액티브 무공의 열 단계 숙련 */
  private artInfo(id: SkillId): (HTMLElement | null)[] {
    const art = ARTS[id];
    if (!art) return [];
    const { art: uses } = this.world.player.skills.states[id];
    // 아직 열지 않은 무공에는 단계를 적지 않는다. 관리자가 시험으로 올려 둔 것은 보인다.
    if (!ART_OPEN.has(id) && !uses) return [];
    const { index, gained, need } = artStage(id, uses);
    const row = (key: string, label: string, value: string) => h('div', { id: key, class: 'line' }, h('span', { class: 'dim' }, label), h('span', {}, value));
    const more = (i: number) => `+${Math.round((art.rate[i] - 1) * 1000) / 10}%`;
    const label = art.power && { damage: '피해', absorb: '흡수량', heal: '회복량' }[art.power];
    return [
      h('div', { id: 'art', class: 'stage' }, `숙련 ${index + 1}단계 / ${ART_STAGES}단계`),
      row('art-uses', '다음 단계까지', need ? `${gained.toLocaleString()} / ${need.toLocaleString()}회` : '끝까지 익힘'),
      h('div', { class: 'gauge' }, h('i', { style: `width:${need ? (gained / need) * 100 : 100}%` })),
      ...(label ? [row('art-rate', `단계가 더하는 ${label}`, need ? `${more(index)} (다음 ${more(index + 1)})` : more(index))] : []),
      h('p', { id: 'art-note', class: 'dim' }, DISCIPLINES[id] ? '이 숙련과 아래의 수련 가운데 높은 단계 하나의 공격력을 씁니다.'
        : '새로 생긴 숙련이라 누구나 1단계부터 자랍니다. 아래의 숙련도(%)와 그 위력은 그대로이며, 단계의 위력은 거기에 더해집니다.'),
    ];
  }

  /** 쓴 횟수로 자라는 무공의 단계와 수련 */
  private stageInfo(id: SkillId): HTMLElement[] {
    const stages = DISCIPLINES[id]!;
    const { skills } = this.world.player;
    const { uses, hits, drill } = skills.states[id];
    const { index, gained } = stageOf(stages, drill);
    const [now, next] = [stages[index], stages[index + 1]];
    const row = (key: string, label: string, value: string) => h('div', { id: key, class: 'line' }, h('span', { class: 'dim' }, label), h('span', {}, value));
    const rate = (r: number) => `${Math.round(r * 100)}%`;
    return [
      h('div', { id: 'stage', class: `stage${next ? '' : ' mastered'}` }, `${index + 1}단계 · ${now.name}`, !next && h('small', {}, '무형검을 대성했습니다. 발밑에 금빛 팔괘가 돕니다')),
      row('stage-drill', '현재 숙련도', next ? `${gained.toLocaleString()} / ${now.need.toLocaleString()}` : '끝까지 수련함'),
      h('div', { class: 'gauge' }, h('i', { style: `width:${next ? (gained / now.need) * 100 : 100}%` })),
      ...(next ? [row('stage-next', '다음 단계', `${index + 2}단계 · ${next.name}`)] : []),
      // 앞의 수련과 열 단계 숙련 가운데 높은 단계 하나의 공격력을 쓴다.
      row('stage-rate', '현재 공격력', rate(skills.damageRate(id))), ...(next && next.rate > skills.damageRate(id) ? [row('stage-next-rate', '다음 단계 공격력', rate(next.rate))] : []),
      row('stage-uses', '누적 사용 횟수', `${uses.toLocaleString()}회`), row('stage-hits', '누적 명중 횟수', `${hits.toLocaleString()}회`),
      h('p', { class: 'dim' }, '사냥하며 적에게 쏠수록 깊어집니다. 허공에 쏜 것은 사용 횟수에만 들어갑니다.'),
    ];
  }

  // --- 랭킹 ---

  private async loadRanking(): Promise<void> {
    const ask = ++this.rankAsk;
    const [from, key] = [this.rankFrom, this.rankKey];
    this.rankState = 'loading';
    this.render();
    let state: GameMenu['rankState'] = 'ok';
    try {
      this.ranks.set(key, { at: Date.now(), data: await this.askRanking!(from, this.rankClass) });
    } catch (e) {
      state = (e as { code?: string }).code === 'slow' ? 'slow' : 'failed';
    }
    if (ask !== this.rankAsk) return;
    this.rankState = state;
    if (this.showsRank) this.render();
  }

  private goRank(from: number): void {
    this.rankFrom = Math.max(1, from);
    this.showRanking();
  }

  private refreshRanking(): void {
    const kept = this.ranks.get(this.rankKey);
    if (this.rankState === 'loading' || (kept && Date.now() - kept.at < RANK_AGAIN)) return this.say('방금 새로 고쳤습니다');
    this.ranks.clear();
    void this.loadRanking();
  }

  private rankRow({ rank, name, classId, level, mine }: RankRow): HTMLElement {
    const { look, name: job } = classDef(classId);
    return h('div', { class: `rank${rank <= 3 ? ` top top${rank}` : ''}${mine ? ' mine' : ''}` },
      h('b', { class: 'place' }, rank.toLocaleString()), h('span', { class: 'job', style: `color:${look.color}` }, job), h('span', { class: 'who' }, name), h('span', { class: 'lv' }, `Lv.${level}`));
  }

  private rankTab(): HTMLElement[] {
    // 새로 받는 동안에는 받아 둔 것을 그대로 보여 준다.
    const data = this.ranks.get(this.rankKey)?.data;
    const total = data?.total ?? 0;
    const waiting = this.rankState === 'loading';
    const message = { ok: '', loading: '순위를 불러오고 있습니다', slow: '너무 자주 물었습니다. 잠시 뒤에 다시 해 주세요', failed: '순위를 불러오지 못했습니다. 잠시 뒤에 새로고침을 눌러 주세요' }[this.rankState];
    const now = data?.mine.find((r) => r.name === this.world.player.name);
    const others = data?.mine.filter((r) => r !== now) ?? [];
    const pageOf = (rank: number) => Math.floor((rank - 1) / RANK_PAGE) * RANK_PAGE + 1;
    // 직업은 게임에 있는 것을 그대로 늘어놓으므로 새 직업이 생기면 저절로 더해진다.
    const kinds: [ClassId | 'all', string][] = [['all', '전체'], ...CLASS_IDS.filter(isPlayable).map((id): [ClassId, string] => [id, CLASSES[id].name])];
    const classes = TOWN_OPEN && h('div', { class: 'tabs' }, ...kinds.map(([id, label]) => h('button', { id: `rank-class-${id}`, class: id === (this.rankClass ?? 'all') ? 'on' : '', onClick: () => { this.rankClass = id === 'all' ? null : id; this.goRank(1); } }, label)));
    return [...(classes ? [classes] : []), h('div', { class: 'body' },
      h('div', { class: 'side' },
        h('div', { class: 'rank head' }, h('span', { class: 'place' }, '순위'), h('span', { class: 'job' }, '직업'), h('span', { class: 'who' }, '캐릭터명'), h('span', { class: 'lv' }, '레벨')),
        h('div', { id: 'rank-list', class: 'list' }, ...(data?.rows ?? []).map((r) => this.rankRow(r)), message && !data && h('p', { id: 'rank-note', class: 'dim' }, message), data && data.rows.length === 0 && h('p', { class: 'dim' }, '이 순위에는 아직 아무도 없습니다')),
        h('div', { class: 'pager' },
          h('button', { id: 'rank-prev', disabled: this.rankFrom === 1, onClick: () => this.goRank(this.rankFrom - RANK_PAGE) }, '◀'),
          h('span', { id: 'rank-page' }, total ? `${this.rankFrom.toLocaleString()}~${Math.min(total, this.rankFrom + RANK_PAGE - 1).toLocaleString()}위 / ${total.toLocaleString()}명` : ''),
          h('button', { id: 'rank-next', disabled: this.rankFrom + RANK_PAGE > total, onClick: () => this.goRank(this.rankFrom + RANK_PAGE) }, '▶'))),
      h('div', { class: 'info ranks' },
        h('h3', {}, '내 캐릭터'),
        now ? h('div', { id: 'rank-me' }, this.rankRow(now)) : h('p', { class: 'dim' }, data?.hidden ? '관리자 계정의 캐릭터는 랭킹에 나오지 않습니다' : data ? '이 캐릭터의 순위를 찾지 못했습니다' : ''),
        others.length > 0 && h('h3', {}, '내 다른 캐릭터'), ...others.map((r) => this.rankRow(r)),
        h('p', { class: 'dim' }, '레벨이 높은 순서이며, 같으면 그 레벨에서 모은 경험치를 봅니다. 사냥한 결과는 약 1분마다 서버에 저장된 뒤 반영됩니다.'),
        message && data && !waiting && h('p', { class: 'warn' }, message),
        h('div', { class: 'actions' },
          now && h('button', { id: 'rank-find', disabled: pageOf(now.rank) === this.rankFrom, onClick: () => this.goRank(pageOf(now.rank)) }, '내 순위로 가기'),
          h('button', { id: 'rank-refresh', class: 'main', disabled: waiting, onClick: () => this.refreshRanking() }, waiting ? '불러오는 중' : '새로고침'))))];
  }

  // --- 인벤토리 ---

  private itemHead(def: ItemDef, enhancementLevel = 0): HTMLElement[] {
    const { name, color } = GRADES[def.grade];
    const kind = def.type === 'equipment' ? gearLabel(def) : ITEM_TYPE_LABEL[def.type];
    const only = classOnly(def);
    const low = this.world.player.level < def.level;
    return [
      h('h3', { style: `color:${color}` }, stackName({ itemId: def.id, enhancementLevel })), h('p', { style: `color:${color};font-size:15px` }, `${name} ${kind}`),
      h('p', { class: 'dim' }, def.description), h('p', { id: 'need-level', class: low ? 'warn' : 'dim' }, `${def.type === 'scroll' ? '추천' : def.type === 'equipment' ? '착용 가능' : '사용 가능'} 레벨 ${def.level}${low ? ` (지금 ${this.world.player.level})` : ''}`),
      ...(only ? [h('p', { id: 'need-class', class: usableBy(def, this.world.player.classId) ? 'dim' : 'warn' }, `${only} 전용`)] : []),
    ];
  }

  /** 레벨이 모자라 아직 쓸 수 없는 아이템의 안내 */
  private levelNote(def: ItemDef): HTMLElement | null {
    const short = def.level - this.world.player.level;
    if (def.type === 'scroll') return null;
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
    if (def.type === 'scroll') return this.scrollInfo(def, stack.uid);
    if (def.type !== 'equipment') return [];
    const worn = this.world.player.inventory.equipped[def.slot];
    return [...this.gearInfo(stack, worn), h('p', { class: 'dim' }, worn ? `장착 중: ${stackName(worn)}` : '이 자리에 장착한 장비가 없습니다')];
  }

  /** 주문서가 불러낼 보스와 위험도 */
  private scrollInfo(def: ScrollItem, uid: number): HTMLElement[] {
    const { world } = this;
    const boss = MONSTERS[def.boss];
    const danger = dangerOf(world.player.level, def.boss);
    const status = uid ? world.checkScroll(uid) : 'ok';
    const row = (id: string, label: string, value: string, tone = '') => h('div', { id, class: 'line' }, h('span', { class: 'dim' }, label), h('span', { class: tone }, value));
    return [
      row('scroll-boss', '나타나는 보스', `${boss.name} Lv.${boss.level}`, 'boss'),
      row('scroll-danger', '위험도', danger.label, danger.deadly ? 'down' : ''),
      row('scroll-zone', '쓸 수 있는 곳', zoneDef(def.zone).name, status === 'zone' ? 'down' : 'up'),
      ...(status !== 'ok' ? [h('p', { id: 'scroll-block', class: 'warn' }, FAIL[status])] : []),
    ];
  }

  private confirmScroll(def: ScrollItem, uid: number): void {
    const boss = MONSTERS[def.boss];
    const danger = dangerOf(this.world.player.level, def.boss);
    this.confirm('보스를 불러낼까요?', [
      h('p', { class: 'boss' }, `${boss.name} Lv.${boss.level}`),
      h('p', { class: danger.deadly ? 'warn' : '' }, `위험도 ${danger.label}. 지금 내 레벨은 ${this.world.player.level}입니다.`),
      h('p', { class: 'dim' }, '가까운 곳에 나타나며 주문서 한 장이 사라집니다. 여러 번 쓰러지거나 오래 싸우지 않으면 보스가 떠납니다.'),
    ], '소환', () => {
      const result = this.world.useScroll(uid);
      this.done(result, `${boss.name}!`);
      if (result === 'ok') this.close();
    });
  }

  /** 가방의 칸과 그 아래의 쪽 넘기기, 정렬. voids는 남은 빈칸 수다 */
  private bagList(items: ItemStack[], voids: number): HTMLElement {
    const pages = Math.max(1, Math.ceil((items.length + Math.min(1, voids)) / PAGE_SIZE));
    this.page = Math.min(this.page, pages - 1);
    const shown = items.slice(this.page * PAGE_SIZE, (this.page + 1) * PAGE_SIZE);
    const turn = (by: number) => () => {
      this.page += by;
      this.uid = items[this.page * PAGE_SIZE]?.uid ?? this.uid;
      this.render();
    };
    const sort = () => {
      sortBag(this.world.player);
      this.page = 0;
      this.done('ok', '가방을 정리했습니다');
    };
    return h('div', { class: 'side' },
      h('div', { class: 'list' }, this.grid(items, shown, Math.min(voids, PAGE_SIZE - shown.length))),
      h('div', { class: 'pager' },
        h('button', { id: 'page-prev', disabled: this.page === 0, onClick: turn(-1) }, '◀'), h('span', { id: 'page' }, `${this.page + 1} / ${pages}쪽`), h('button', { id: 'page-next', disabled: this.page >= pages - 1, onClick: turn(1) }, '▶'),
        h('button', { id: 'sort', disabled: this.picking.active || items.length === 0, onClick: sort }, '정렬')));
  }

  /** all은 화면에 보이는 순서로 놓은 모든 쪽의 아이템. Shift로 범위를 고를 때 쓴다 */
  private grid(all: ItemStack[], items: ItemStack[], voids: number): HTMLElement {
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
        if (picking.active) this.pick(i, e.shiftKey ? all : null);
        else { this.uid = i.uid; this.render(); }
      };
      const cell = h('button', { id: `item-${i.itemId}`, class: `cell${mark}`, style: `--grade:${GRADES[def.grade].color}`, onClick: click },
        this.img(itemIcon(def)), plusMark(i.enhancementLevel), i.count > 1 && h('i', {}, i.count.toLocaleString()), low && h('em', {}, `Lv.${def.level}`),
        picking.active && h('b', { class: 'tick' }, picking.has(i.uid) ? '✓' : barred ? (def.keep || i.granted ? '보호' : '잠금') : ''));
      cell.dataset.uid = `${i.uid}`;
      return cell;
    }), ...Array.from({ length: voids }, () => h('div', { class: 'void' })));
  }

  // --- 여러 개 고르기 ---

  private pick(stack: ItemStack, range: ItemStack[] | null = null): void {
    const result = range ? this.picking.extend(range, stack) : this.picking.toggle(stack);
    if (result === 'protected') this.say(stack.granted ? '관리자 상점의 지급품은 팔 수 없습니다' : '주요 재료와 주문서는 팔 수 없습니다');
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
      h('div', { class: 'line' }, h('span', { class: 'dim' }, '선택'), h('b', { id: 'pick-count' }, `${picks.length}칸, ${count.toLocaleString()}개`)),
      h('div', { class: 'line' }, h('span', { class: 'dim' }, '예상 판매 금액'), h('b', { id: 'pick-gold', style: 'color:#ffd97c' }, `${gold.toLocaleString()}냥`)),
      precious.length > 0 && h('p', { class: 'warn' }, `희귀 이상이나 비법서 ${precious.length}칸이 들어 있습니다.`),
      h('p', { class: 'dim' }, '칸을 눌러 고르거나 뺍니다. 전체 선택은 이 탭의 모든 쪽에서 일반과 고급만 고릅니다. 장착 중인 장비는 가방에 없으므로 팔리지 않습니다.'),
      h('div', { class: 'actions pick' },
        h('div', { class: 'row' }, h('button', { id: 'pick-all', onClick: act(() => picking.selectAll(items)) }, '전체 선택'), h('button', { id: 'pick-none', disabled: picks.length === 0, onClick: act(() => picking.clear()) }, '선택 해제')),
        h('div', { class: 'row' }, h('button', { id: 'pick-precious', class: picking.allowPrecious ? 'on' : '', onClick: act(() => picking.setAllowPrecious(!picking.allowPrecious, bag)) }, `희귀 이상 ${picking.allowPrecious ? '허용됨' : '허용'}`), h('button', { id: 'pick-end', onClick: act(() => picking.stop()) }, '선택 종료')),
        h('button', { id: 'pick-sell', class: 'main', disabled: picks.length === 0, onClick: () => this.confirmSellMany() }, '선택 아이템 판매')));
  }

  private confirmSellMany(): void {
    const { picks, count, gold, precious } = this.picking.summary(this.world.player.inventory.items);
    if (picks.length === 0) return;
    const names = precious.slice(0, 4).map(stackName).join(', ');
    const sell = () => {
      const sold = this.world.shop.sellMany(picks, precious.length > 0);
      this.picking.clear();
      this.done(sold ? 'ok' : 'invalid', `${sold?.count.toLocaleString()}개를 팔아 ${sold?.gold.toLocaleString()}냥을 받았습니다`, 'ui-buy');
    };
    const body = (warning: string | null) => [warning && h('p', { class: 'warn' }, warning), h('p', {}, `${picks.length}칸 ${count.toLocaleString()}개, 받을 금액 `, h('b', { style: 'color:#ffd97c' }, `${gold.toLocaleString()}냥`))];
    const last = () => this.confirm('정말 팔까요?', body(`${names}${precious.length > 4 ? ` 외 ${precious.length - 4}칸` : ''}. 강화한 장비, 희귀 이상의 장비, 비법서는 판 뒤에 되돌릴 수 없습니다.`), '귀한 아이템도 판매', sell);
    this.confirm('선택 아이템 판매', body(precious.length ? `강화했거나 희귀 이상인 장비, 비법서가 ${precious.length}칸 있습니다. 다음 화면에서 한 번 더 확인합니다.` : null), precious.length ? '다음' : '판매', precious.length ? last : sell);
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
      const use = { equipment: ['장착', `${withObject(def.name)} 장착했습니다`], book: ['사용', '새 무공을 익혔습니다. 무공 창에서 장착하세요'], consumable: ['사용', `${withObject(def.name)} 썼습니다`], scroll: ['사용', ''], material: null }[def.type];
      const { ignoreLevel } = this.world.devShop;
      const usable = def.type === 'scroll' ? this.world.checkScroll(picked.uid) === 'ok' : usableBy(def, player.classId) && (player.level >= def.level || ignoreLevel || levelFree(picked));
      const act = () => (def.type === 'scroll' ? this.confirmScroll(def, picked.uid) : def.type === 'consumable' && !def.restore ? this.confirmReset(picked.uid) : this.done(useItem(player, picked.uid, ignoreLevel), use![1]));
      info.push(...this.itemHead(def, picked.enhancementLevel), ...this.details(def, picked), h('div', { class: 'actions' }, h('p', { class: 'dim' }, picked.granted ? `보유 ${picked.count.toLocaleString()}개. 관리자 상점의 지급품이라 팔거나 창고에 넣을 수 없습니다` : def.keep ? `보유 ${picked.count.toLocaleString()}개, 팔 수 없는 아이템` : `보유 ${picked.count.toLocaleString()}개, 판매가 ${sellPrice(def).toLocaleString()}냥`),
        levelFree(picked) && player.level < def.level ? h('p', { id: 'level-free', class: 'dim' }, '관리자 지급품이라 레벨과 상관없이 착용할 수 있습니다') : this.levelNote(def), this.potionPick(def),
        h('div', { class: 'row' }, use && h('button', { id: 'use', class: 'main', disabled: !usable, onClick: act }, use[0]), picked.granted ? h('button', { id: 'discard', onClick: () => this.confirmDiscard(picked) }, '버리기') : !def.keep && h('button', { id: 'sell', onClick: () => this.confirmSell(picked) }, '판매')),
        h('button', { id: 'pick-start', onClick: () => { this.picking.start(); this.render(); } }, '여러 개 팔기')));
    }
    return [
      this.tabs('bag', BAG_TABS.map((t) => [t, ITEM_TYPE_LABEL[t]] as const), this.bagTab, (t) => {
        this.bagTab = t;
        this.page = 0;
      }),
      h('div', { class: 'body' }, this.bagList(items, inventory.freeSlots),
        this.picking.active ? this.pickInfo(items) : h('div', { class: 'info' }, ...(picked ? info : [h('p', { class: 'dim' }, '이 탭에는 아이템이 없습니다. 몬스터를 사냥하거나 상점에서 구해 보세요.')]))),
    ];
  }

  /** 소모품을 자동으로 마실 물약으로 정한다. */
  private potionPick(def: ItemDef): HTMLElement | null {
    if (def.type !== 'consumable' || !def.restore) return null;
    const { potions } = this.world;
    const { stat } = def.restore;
    const chosen = potions.config[stat].item === def.id;
    return h('button', { id: 'potion-pick', disabled: chosen, onClick: () => { potions.choose(stat, def.id); this.done('ok', `${def.name}: 자동 ${stat.toUpperCase()} 물약으로 정했습니다`); } }, chosen ? '자동 물약으로 쓰는 중' : `자동 ${stat.toUpperCase()} 물약으로 정하기`);
  }

  // --- 상점 ---

  private shopTabView(): HTMLElement[] {
    const { player, shop } = this.world;
    const tabs = this.tabs('shop', SHOP_TABS, this.shopTab, (t) => {
      this.shopTab = t;
      this.page = 0;
      this.picking.stop();
    });
    if (this.shopTab === 'sell') {
      const { items } = player.inventory;
      const picked = items.find((i) => i.uid === this.uid) ?? items[0];
      this.uid = picked?.uid ?? 0;
      return [tabs, h('div', { class: 'body' }, this.bagList(items, 0),
        this.picking.active ? this.pickInfo(items) : h('div', { class: 'info' }, ...(picked
          ? [...this.itemHead(itemDef(picked.itemId)), ...this.details(itemDef(picked.itemId), picked), h('div', { class: 'actions' }, h('p', {}, picked.granted ? '관리자 상점의 지급품은 팔 수 없습니다' : itemDef(picked.itemId).keep ? '팔 수 없는 아이템입니다' : `보유 ${picked.count.toLocaleString()}개, 한 개에 ${sellPrice(itemDef(picked.itemId)).toLocaleString()}냥`),
            h('button', { id: 'sell', class: 'main', disabled: itemDef(picked.itemId).keep || picked.granted === true, onClick: () => this.confirmSell(picked) }, '판매'), h('button', { id: 'pick-start', onClick: () => { this.picking.start(); this.render(); } }, '여러 개 팔기'))]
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
      h('div', { class: 'info' }, ...this.itemHead(def), ...this.details(def, preview), h('div', { class: 'actions' }, h('p', { class: 'dim' }, `가진 수량 ${player.inventory.countOf(def.id).toLocaleString()}개`), status !== 'ok' && h('p', { class: 'warn' }, FAIL[status]), this.levelNote(def),
        h('button', { id: 'buy', class: 'main', disabled: status !== 'ok', onClick: () => this.confirmBuy(picked) }, `${picked.price.toLocaleString()}냥에 구매`))))];
  }

  // --- 사냥터 ---

  private zoneTab(): HTMLElement[] {
    const { world } = this;
    const { level } = world.player;
    const best = recommendedZone(level);
    const picked = zoneDef(this.zone ?? world.zone!.id);
    const entries = ZONES.map((z) => {
      const here = z === world.zone && !world.inTown;
      const hard = levelGap(z, level) < 0;
      return h('button', { id: `zone-${z.id}`, class: `entry zone${z === picked ? ' on' : ''}${hard ? ' hard' : ''}`, style: `--zone:${z.look.map[0]}`, onClick: () => { this.zone = z.id; this.render(); } },
        h('i', { class: 'swatch' }), h('span', {}, z.name, h('small', {}, `추천 레벨 ${z.level[0]}~${z.level[1]}`)),
        h('span', { class: 'marks' }, here && h('small', { class: 'mark here' }, '현재'), z === best && h('small', { class: 'mark best' }, '추천'), hard && !here && h('small', { class: 'mark danger' }, `${levelGap(z, level)}`)));
    });
    return [h('div', { class: 'body' }, h('div', { class: 'list' }, ...entries), this.zoneInfo(picked))];
  }

  /** 삯이 드는 곳이면 묻고, 마을에서 떠나온 사냥터로 돌아가는 것이면 바로 간다 */
  private leave(to: ZoneId): void {
    if (rideFare(this.world, to) === 0) return this.onTravel(to);
    const { title, body, verb, price } = rideQuestion(this.world, to);
    this.confirm(title, body.map((e) => e ?? null), verb, () => this.onRide?.(to, price, 'menu'));
  }

  private zoneInfo(z: ZoneDef): HTMLElement {
    const { world } = this;
    const { level } = world.player;
    const gap = levelGap(z, level);
    const status = world.canTravel(z.id);
    const types = z.monsters.map((m) => m.type);
    const defs = types.map((t) => MONSTERS[t]);
    const span = (values: number[]) => `${Math.min(...values).toLocaleString()}~${Math.max(...values).toLocaleString()}`;
    const bosses: MonsterType[] = [z.midBoss.type, z.lord.type];
    const advice = zoneAdvice(z, level);
    const share = Math.min(...types.map((t) => expShare(z, level, t)));
    const active = z === world.zone && !world.inTown ? world.bosses?.active : null;
    const row = (label: string, value: string, tone = '') => h('div', { class: 'line' }, h('span', { class: 'dim' }, label), h('span', { class: tone }, value));
    const progress = world.progress[z.id];
    const back = world.previousZone && world.previousZone !== world.zone?.id ? zoneDef(world.previousZone) : null;
    return h('div', { class: 'info' },
      h('h3', {}, z.name), h('p', { class: 'dim' }, z.description),
      row('현재 레벨', `${level}`), row('추천 레벨', `${z.level[0]}~${z.level[1]}`),
      row('내 레벨과의 차이', gap === 0 ? '알맞음' : gap < 0 ? `${-gap} 모자람` : `${gap} 넘음`, gap === 0 ? 'up' : gap < 0 ? 'down' : ''),
      advice && h('p', { id: 'zone-advice', class: advice.danger ? 'advice danger' : 'advice' }, advice.text),
      row('한 마리의 경험치', span(defs.map((d) => d.exp))), share < 1 && row('레벨 차이로 줄어든 경험치', `최소 ${Math.round(share * 100)}%`, 'down'), row('한 마리의 골드', `${span(defs.flatMap((d) => d.gold))}냥`),
      h('h3', {}, '얻을 수 있는 아이템'),
      h('div', { class: 'drops' }, ...notableDrops([...bosses, ...types], 6, world.player.classId).map((id) => {
        const def = itemDef(id);
        return h('span', { style: `color:${GRADES[def.grade].color}` }, this.img(itemIcon(def)), def.name);
      })),
      h('h3', {}, '몬스터'), ...defs.map((d) => row(d.name, `Lv.${d.level}`)),
      h('h3', {}, '준보스와 주인'),
      ...bosses.map((t) => h('div', { class: 'line' }, h('span', { class: 'boss' }, `${RANK_LABEL[MONSTERS[t].rank]} ${MONSTERS[t].name}`), h('span', { class: active?.type === t ? 'down' : 'dim' }, active?.type === t ? '출현 중' : `Lv.${MONSTERS[t].level}`))),
      h('p', { class: 'dim' }, `사냥하다 보면 준보스가 나타납니다. 준보스를 ${z.lord.midBossKills}번 물리치면 주인이 나타납니다 (${Math.min(progress.towardLord, z.lord.midBossKills)}/${z.lord.midBossKills}).`),
      row('보스소환주문서', `준보스가 ${formatRate(scrollChance(z))} 확률로 떨어뜨림`),
      row('지금까지 처치', `${progress.kills.toLocaleString()}마리, 준보스 ${progress.bossKills}번`),
      status === 'ok' && h('p', { id: 'travel-fare', class: rideShort(world, z.id) > 0 ? 'advice danger' : 'advice' }, `${fareText(world, z.id)}${rideFare(world, z.id) > 0 ? ' · 걸어서 가면 비용이 없습니다' : ''}`),
      h('div', { class: 'actions' },
        h('button', { id: 'travel', class: 'main', disabled: status !== 'ok' || rideShort(world, z.id) > 0, onClick: () => this.leave(z.id) }, status === 'ok' && rideShort(world, z.id) > 0 ? '골드 부족' : { ok: rideFare(world, z.id) === 0 ? `${withDirection(z.name)} 돌아가기` : `${withDirection(z.name)} 이동`, same: '지금 있는 곳', dead: '쓰러져 있습니다' }[status]),
        back && back !== z && world.canTravel(back.id) === 'ok' && h('button', { id: 'travel-back', disabled: rideShort(world, back.id) > 0, onClick: () => this.leave(back.id) }, `이전: ${back.name} (${rideFare(world, back.id).toLocaleString()}냥)`),
        ...(TOWN_OPEN ? TOWNS.filter((t) => t.id === TOWN_ID || t.id === 'jongno') : []).map((t) => world.canTravel(t.id) === 'ok' && h('button', { id: t.id === TOWN_ID ? 'travel-town' : `travel-${t.id}`, onClick: () => this.onTravel(t.id) }, `${withDirection(t.name)} ${t.id === TOWN_ID ? '돌아가기' : '가기'}`)),
        TOWN_OPEN && h('button', { id: 'open-world', onClick: this.onWorld }, '팔도 지도 보기')));
  }

  private searchBox(id: string, label: string, input: (text: string) => void): HTMLInputElement {
    const box = h('input', { id });
    Object.assign(box, { type: 'search', placeholder: '이름 검색', autocomplete: 'off', spellcheck: false });
    box.setAttribute('aria-label', label);
    // 게임이 글자를 단축키로 받지 않게 한다.
    for (const type of ['keydown', 'keyup', 'keypress']) box.addEventListener(type, (e) => e.stopPropagation());
    box.oninput = () => input(box.value);
    return box;
  }

  // --- 개발자 상점 ---

  /** 모든 아이템을 찾아보고 값을 치르지 않고 받는다. 일반 상점과는 자료도 코드도 나뉘어 있다. */
  private devTab(): HTMLElement[] {
    const { dev, world } = this;
    const { devShop } = world;
    const results = h('div', { class: 'list' });
    const side = h('div', { class: 'info' });
    const show = () => {
      const found = devShop.search(dev);
      const picked = found.find((i) => i.id === this.devItem) ?? found[0];
      this.devItem = picked?.id ?? '';
      const top = results.scrollTop;
      results.replaceChildren(h('h3', { id: 'dev-count' }, `아이템 ${found.length}개`), h('div', { class: 'grid' }, ...found.map((def) =>
        h('button', { id: `dev-${def.id}`, class: `cell${def === picked ? ' on' : ''}`, style: `--grade:${GRADES[def.grade].color}`, onClick: () => { this.devItem = def.id; this.devCount = 1; show(); } },
          this.img(itemIcon(def)), h('em', { class: world.player.level < def.level ? '' : 'fit' }, `Lv.${def.level}`)))));
      results.scrollTop = top;
      side.replaceChildren(...(picked ? this.devInfo(picked) : [h('p', { class: 'dim' }, '조건에 맞는 아이템이 없습니다.')]));
    };
    this.devSearch ??= this.searchBox('dev-search', '아이템 이름 검색', () => undefined);
    this.devSearch.oninput = () => {
      dev.text = this.devSearch!.value;
      show();
    };
    const choose = <T extends string>(id: string, label: string, options: readonly (readonly [T, string])[], current: T | null, set: (v: T | null) => void) => {
      const select = h('select', { id }, ...['', ...options.map(([v]) => v)].map((v) => {
        const option = h('option', {}, v === '' ? label : options.find(([o]) => o === v)![1]);
        option.value = v;
        option.selected = v === (current ?? '');
        return option;
      }));
      select.setAttribute('aria-label', label);
      select.addEventListener('change', () => {
        set((select.value || null) as T | null);
        select.blur();
        this.render();
      });
      return select;
    };
    const grades = (Object.keys(GRADES) as Grade[]).map((g) => [g, GRADES[g].name] as const);
    const types = [...BAG_TABS.map((t) => [t, ITEM_TYPE_LABEL[t]] as const)];
    show();
    return [
      h('div', { class: 'filters' }, this.devSearch,
        choose('dev-grade', '모든 등급', grades, dev.grade, (v) => (dev.grade = v)),
        choose('dev-type', '모든 종류', types, dev.type, (v) => { dev.type = v; if (v !== 'equipment') dev.slot = null; }),
        choose('dev-slot', '모든 부위', EQUIP_SLOTS.map((s) => [s, s === 'weapon' ? '무기' : s === 'quiver' ? '화살통, 칼집' : SLOT_LABEL[s]] as const), dev.slot, (v) => { dev.slot = v; if (v) dev.type = 'equipment'; })),
      h('div', { class: 'body' }, results, side),
    ];
  }

  private devInfo(def: ItemDef): (HTMLElement | string)[] {
    const { player, devShop } = this.world;
    const low = player.level < def.level;
    const mine = usableBy(def, player.classId);
    const wearable = def.type === 'equipment' && mine && (!low || devShop.ignoreLevel);
    const give = (count: number, wear: boolean) => {
      const result = devShop.grant(def.id, count);
      if (result !== 'ok' || !wear) return this.done(result, `${def.name} ${count}개를 받았습니다`);
      const got = player.inventory.items.filter((i) => i.itemId === def.id).at(-1)!;
      this.done(useItem(player, got.uid, devShop.ignoreLevel), `${withObject(def.name)} 받아 바로 착용했습니다`);
    };
    const count = h('span', { id: 'dev-n', class: 'count' }, this.devCount.toLocaleString());
    const step = (id: string, label: string, n: () => number) => h('button', { id, onClick: () => { this.devCount = Math.min(MAX_GRANT, Math.max(1, n())); count.textContent = this.devCount.toLocaleString(); } }, label);
    const preview: ItemStack = { uid: 0, itemId: def.id, count: 1, enhancementLevel: 0 };
    const reason = low && def.type === 'equipment'
      ? h('p', { id: 'dev-block', class: 'warn' }, devShop.ignoreLevel ? `착용 레벨 ${def.level}에 모자라지만 시험용 설정이 켜져 있어 착용할 수 있습니다` : `착용할 수 없습니다: 레벨 ${def.level} 필요, 지금 ${player.level} (${def.level - player.level} 모자람)`)
      : null;
    return [
      ...this.itemHead(def), ...(reason ? [reason] : []), ...this.details(def, preview),
      h('p', { class: 'dim' }, `가진 수량 ${player.inventory.countOf(def.id).toLocaleString()}개. 일반 상점의 값은 ${def.price.toLocaleString()}냥이며 여기서는 받지 않습니다.`),
      h('div', { class: 'actions stack' }, ...([
        def.type !== 'equipment' && h('div', { class: 'row' }, step('dev-minus', '-', () => this.devCount - 1), count, step('dev-plus', '+', () => this.devCount + 1), step('dev-ten', '+10', () => this.devCount + 10), step('dev-thousand', '+1000', () => this.devCount + (this.devCount === 1 ? 999 : 1000))),
        h('div', { class: 'row' }, h('button', { id: 'dev-give', class: 'main', onClick: () => give(def.type === 'equipment' ? 1 : this.devCount, false) }, '가방에 받기'),
          def.type === 'equipment' && h('button', { id: 'dev-wear', class: 'main', disabled: !wearable, onClick: () => give(1, true) }, '받아서 착용')),
        h('button', { id: 'dev-bypass', class: devShop.ignoreLevel ? 'on' : '', onClick: () => { devShop.setIgnoreLevel(!devShop.ignoreLevel); this.onChange(); this.render(); } }, `레벨 제한 무시(시험용): ${devShop.ignoreLevel ? '켜짐' : '꺼짐'}`),
      ].filter((e) => !!e) as HTMLElement[])),
    ];
  }

  private confirmBuy(offer: Offer): void {
    const { shop, player } = this.world;
    const def = itemDef(offer.itemId);
    let max = 1;
    if (def.type === 'consumable') while (max < 99 && shop.check(offer, max + 1) === 'ok') max++;
    const short = player.level < def.level;
    this.ask(def.name, '구매', offer.price, max, short ? `레벨 ${def.level}부터 ${def.type === 'equipment' ? '착용' : '사용'}할 수 있습니다. 지금은 가방에 보관만 됩니다.` : null, (n) => this.done(shop.buy(offer, n), `${def.name} ${n}개를 샀습니다. 남은 골드 ${(player.gold).toLocaleString()}냥`, 'ui-buy'));
  }

  /** 지급품은 팔 수 없으므로 버려서 가방을 비운다 */
  private confirmDiscard(stack: ItemStack): void {
    const counter = this.counter(stack.count, 1, () => undefined);
    this.confirm(`${stackName(stack)} 버리기`, [h('p', { class: 'warn' }, '버린 지급품은 사라집니다. 필요하면 관리자 상점에서 다시 받을 수 있습니다.'), counter.row], '버리기', () => {
      const n = counter.count();
      this.done(discard(this.world.player, stack.uid, n), `${itemDef(stack.itemId).name} ${n.toLocaleString()}개를 버렸습니다`);
    });
  }

  private confirmSell(stack: ItemStack): void {
    const def = itemDef(stack.itemId);
    this.ask(stackName(stack), '판매', sellPrice(def), stack.count, stack.enhancementLevel > 0 ? '강화한 장비입니다. 강화한 만큼의 값은 받지 못하며, 판 아이템은 되돌릴 수 없습니다.' : isPrecious(def) ? `${GRADES[def.grade].name} ${ITEM_TYPE_LABEL[def.type]}입니다. 판 아이템은 되돌릴 수 없습니다.` : null, (n) => {
      const earned = this.world.shop.sell(stack.uid, n);
      this.done(earned > 0 ? 'ok' : 'invalid', `${def.name} ${n.toLocaleString()}개를 팔아 ${earned.toLocaleString()}냥을 받았습니다`, 'ui-buy');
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
    const total = h('b', { style: 'color:#ffd97c' });
    const counter = this.counter(max, 1, (n) => (total.textContent = `${(price * n).toLocaleString()}냥`));
    this.confirm(`${name} ${verb}`, [
      warning && h('p', { class: 'warn' }, warning),
      counter.row,
      h('p', {}, verb === '구매' ? '낼 금액 ' : '받을 금액 ', total),
    ], verb, () => act(counter.count()));
  }

  /** 옮길 수량을 고른다. 하나뿐이면 묻지 않는다 */
  private askCount(title: string, verb: string, max: number, act: (count: number) => void): void {
    if (max === 1) return act(1);
    const counter = this.counter(max, max, () => undefined);
    this.confirm(title, [counter.row], verb, () => act(counter.count()));
  }

  private counter(max: number, first: number, changed: (count: number) => void): { row: HTMLElement | false; count: () => number } {
    let count = first;
    const number = h('span', { id: 'count', class: 'count' });
    const set = (n: number) => {
      count = Math.min(max, Math.max(1, n));
      number.textContent = count.toLocaleString();
      changed(count);
    };
    set(first);
    const step = (id: string, label: string, n: () => number) => h('button', { id, onClick: () => set(n()) }, label);
    const many = max > 500 ? 100 : 10;
    return {
      count: () => count,
      row: max > 1 && h('div', { class: 'row', style: 'justify-content:center' }, first > 1 && step('one', '1개', () => 1), step('minus', '-', () => count - 1), number, step('plus', '+', () => count + 1), max > 20 && step('plus-many', `+${many}`, () => count + many), step('max', '최대', () => max)),
    };
  }
}
