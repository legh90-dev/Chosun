import type { ItemStack } from '../characters/Inventory';
import type { Player } from '../characters/Player';
import { BAG_SIZE, EQUIP_SLOTS, ITEMS, MAX_STACK, STARTER_ITEMS, type EquipmentItem } from '../data/items';
import { expToNext } from '../data/player';
import { RANDOM_GOODS, type ShopTab } from '../data/shop';
import { SKILL_IDS, SKILL_SLOTS, type SkillId } from '../data/skills';
import type { Shop } from './Shop';
import type { World } from './World';

export const SAVE_KEY = 'chosun-rpg-save';
/** 읽지 못한 저장 기록을 버리지 않고 옮겨 두는 곳 */
export const BROKEN_KEY = 'chosun-rpg-save-broken';
/** 저장 구조를 바꾸면 하나 올리고 MIGRATIONS에 이전 구조를 바꾸는 함수를 더한다 */
export const SAVE_VERSION = 1;
const MAX_LEVEL = 200;
const MAX_GOLD = 1e12;

type Raw = Record<string, unknown>;
type SavedStack = Omit<ItemStack, 'uid'>;

/** MIGRATIONS[n]은 버전 n을 n+1로 바꾼다. */
const MIGRATIONS: ((data: Raw) => Raw)[] = [
  // 0: 버전 표시가 없는 기록. 레벨, 경험치, 골드만 있다고 보고 나머지는 기본값으로 채운다.
  (d) => ({ ...d, inventory: d.inventory ?? [], equipped: d.equipped ?? {}, skills: d.skills ?? {}, slots: d.slots ?? [], shop: d.shop ?? {} }),
];

export function snapshot({ player, shop }: Pick<World, 'player' | 'shop'>): Raw {
  const strip = ({ itemId, count, enhancementLevel }: ItemStack): SavedStack => ({ itemId, count, enhancementLevel });
  const { inventory, skills } = player;
  return {
    version: SAVE_VERSION,
    level: player.level,
    exp: player.exp,
    gold: player.gold,
    inventory: inventory.items.map(strip),
    equipped: Object.fromEntries(EQUIP_SLOTS.map((s) => [s, inventory.equipped[s] && strip(inventory.equipped[s])])),
    skills: Object.fromEntries(SKILL_IDS.map((id) => {
      const { isLearned, autoUseEnabled, mastery } = skills.states[id];
      return [id, { isLearned, autoUseEnabled, mastery }];
    })),
    slots: [...skills.slots],
    shop: { nextRefresh: shop.nextRefresh, random: shop.random.map((r) => ({ ...r })) },
  };
}

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const number = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const integer = (v: unknown, min: number, max: number, fallback: number): number => Math.floor(number(v, min, max, fallback));

function readStack(v: unknown): SavedStack | null {
  const def = isObject(v) && typeof v.itemId === 'string' ? ITEMS.get(v.itemId) : undefined;
  if (!def || !isObject(v)) return null;
  const gear = def.type === 'equipment';
  const count = gear ? 1 : integer(v.count, 0, MAX_STACK, 1);
  if (count < 1) return null;
  return { itemId: def.id, count, enhancementLevel: gear ? integer(v.enhancementLevel, 0, def.enhancementMaxLevel, 0) : 0 };
}

/**
 * 저장 기록을 새 캐릭터에 옮긴다. 빠졌거나 잘못된 항목은 기본값으로 두고 나머지는 살린다.
 * 객체가 아니면 false.
 */
export function restore({ player, shop }: { player: Player; shop: Shop }, input: unknown): boolean {
  if (!isObject(input)) return false;
  let data = input;
  for (let v = integer(data.version, 0, SAVE_VERSION, 0); v < SAVE_VERSION; v++) data = MIGRATIONS[v](data);

  player.level = integer(data.level, 1, MAX_LEVEL, 1);
  player.exp = integer(data.exp, 0, expToNext(player.level) - 1, 0);
  player.gold = integer(data.gold, 0, MAX_GOLD, 0);

  const { inventory, skills } = player;
  const equipped = isObject(data.equipped) ? data.equipped : {};
  for (const slot of EQUIP_SLOTS) {
    const stack = readStack(equipped[slot]);
    if (!stack || (ITEMS.get(stack.itemId) as EquipmentItem).slot !== slot) continue;
    // 빈 가방에 넣어 바로 장착하므로 번호가 겹치지 않는다.
    inventory.add(stack.itemId, 1, stack.enhancementLevel);
    inventory.equip(inventory.items[0].uid);
  }
  for (const v of list(data.inventory).slice(0, BAG_SIZE)) {
    const stack = readStack(v);
    if (stack) inventory.add(stack.itemId, stack.count, stack.enhancementLevel);
  }

  const saved = isObject(data.skills) ? data.skills : {};
  for (const id of SKILL_IDS) {
    const s = saved[id];
    if (!isObject(s)) continue;
    skills.states[id].isLearned = s.isLearned === true;
    skills.states[id].autoUseEnabled = s.autoUseEnabled !== false;
    skills.states[id].mastery = s.isLearned === true ? number(s.mastery, 0, 100, 0) : 0;
  }
  list(data.slots).slice(0, SKILL_SLOTS).forEach((id, i) => SKILL_IDS.includes(id as SkillId) && skills.equip(id as SkillId, i));

  const stall = isObject(data.shop) ? data.shop : {};
  shop.random = list(stall.random).flatMap((r) => {
    if (!isObject(r) || !(r.tab as string in RANDOM_GOODS.pool) || !ITEMS.has(r.itemId as string)) return [];
    const price = integer(r.price, 1, MAX_GOLD, ITEMS.get(r.itemId as string)!.price);
    return [{ tab: r.tab as ShopTab, itemId: r.itemId as string, price, sold: r.sold === true }];
  });
  // 진열이 비어 있으면 곧바로 새로 채우게 한다.
  shop.nextRefresh = shop.random.length ? number(stall.nextRefresh, 0, Number.MAX_SAFE_INTEGER, 0) : 0;

  player.refreshStats();
  player.hp = player.maxHp;
  player.mp = player.stats.maxMp;
  return true;
}

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** 저장소에 읽고 쓴다. 저장소를 쓸 수 없어도 게임은 계속된다. */
export class SaveGame {
  /** 마지막 저장이 성공했는지 */
  ok = true;
  private last = '';

  constructor(
    private readonly world: Pick<World, 'player' | 'shop'>,
    private readonly storage: SaveStorage | null,
  ) {}

  /** 저장 기록을 불러온다. 없으면 새 캐릭터로 시작한다. */
  load(): 'loaded' | 'new' | 'broken' {
    let text: string | null = null;
    try {
      text = this.storage?.getItem(SAVE_KEY) ?? null;
      if (text !== null) {
        const data: unknown = JSON.parse(text);
        // 더 새로운 버전의 기록은 모르는 항목을 잃을 수 있으므로 원본을 남겨 둔다.
        if (isObject(data) && Number(data.version) > SAVE_VERSION) this.keepBroken(text);
        if (restore(this.world, data)) return 'loaded';
      }
    } catch {
      // 아래에서 원본을 옮겨 두고 새로 시작한다.
    }
    for (const [id, count] of STARTER_ITEMS) this.world.player.inventory.add(id, count);
    if (text === null) return 'new';
    this.keepBroken(text);
    return 'broken';
  }

  private keepBroken(text: string): void {
    try {
      this.storage?.setItem(BROKEN_KEY, text);
    } catch {
      // 옮기지 못해도 게임은 시작한다.
    }
  }

  /** 지난번과 달라졌을 때만 쓴다. */
  save(): boolean {
    const text = JSON.stringify(snapshot(this.world));
    if (text === this.last) return this.ok;
    try {
      if (!this.storage) throw new Error('저장소 없음');
      this.storage.setItem(SAVE_KEY, text);
      this.last = text;
      this.ok = true;
    } catch {
      this.ok = false;
    }
    return this.ok;
  }
}

/** 브라우저 설정에 따라 접근하는 것만으로도 오류가 난다. */
export function browserStorage(): SaveStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
