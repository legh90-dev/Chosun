import type { ItemStack } from '../characters/Inventory';
import type { Player } from '../characters/Player';
import { noAttributes, pickAttributes, validAttributes } from '../data/attributes';
import { HUNTING_RADII } from '../data/autoHunt';
import { isPlayable } from '../data/classes';
import { BAG_SIZE, EQUIP_SLOTS, ITEMS, type EquipmentItem, type Grade } from '../data/items';
import { LEVEL_STEP, MAX_LEVEL, expToNext, fromOldLevel } from '../data/levels';
import { RANDOM_GOODS, SHOP_GRADES, type ShopTab } from '../data/shop';
import { VITALS } from '../data/potions';
import { ARTS } from '../data/mastery';
import { SKILL_SLOTS, skillsOf, type SkillId, DISCIPLINES, fullDrill } from '../data/skills';
import type { SkillState } from '../characters/SkillBook';
import { ZONES, isZoneId } from '../data/zones';
import { enforceLevel } from './DevShop';
import type { Shop } from './Shop';
import type { World } from './World';

/** 저장 구조를 바꾸면 하나 올리고 MIGRATIONS에 이전 구조를 바꾸는 함수를 더한다 */
export const SAVE_VERSION = 5;
export const MAX_GOLD = 1e12;

/** 캐릭터 하나의 저장 기록. 저장소에서의 위치와 목록은 systems/roster.ts가 맡는다 */
export type Raw = Record<string, unknown>;
type SavedStack = Omit<ItemStack, 'uid'>;

/** 버전 4(v0.8.0)까지의 레벨 상한과 필요 경험치. 이전 기록을 읽을 때만 쓰며 바꾸지 않는다 */
const OLD_MAX_LEVEL = 200;
const oldExpToNext = (level: number): number => Math.round(40 * Math.pow(1.35, Math.min(level, 12) - 1) * Math.pow(1.13, Math.max(0, level - 12)));
/**
 * 옛 레벨과 경험치를 지금의 것으로 바꾼다. 옛 한 레벨을 열로 나누고, 진행률도 그대로 옮긴다.
 * 공식과 예시는 docs/level-1000.md에 있다.
 */
export function convertLevel(oldLevel: unknown, oldExp: unknown): { level: number; exp: number } {
  const old = integer(oldLevel, 1, OLD_MAX_LEVEL, 1);
  const need = oldExpToNext(old);
  const progress = (integer(oldExp, 0, need - 1, 0) / need) * LEVEL_STEP;
  const level = fromOldLevel(old) + Math.floor(progress);
  if (level >= MAX_LEVEL) return { level: MAX_LEVEL, exp: 0 };
  return { level, exp: Math.floor((progress % 1) * expToNext(level)) };
}

/** MIGRATIONS[n]은 버전 n을 n+1로 바꾼다. */
const MIGRATIONS: ((data: Raw) => Raw)[] = [
  // 0: 버전 표시가 없는 기록. 레벨, 경험치, 골드만 있다고 보고 나머지는 기본값으로 채운다.
  (d) => ({ ...d, inventory: d.inventory ?? [], equipped: d.equipped ?? {}, skills: d.skills ?? {}, slots: d.slots ?? [], shop: d.shop ?? {} }),
  // 1(0.4): 심안과 나한기공이 패시브로 바뀌어 따로 생긴 칸으로 옮긴다. 필요 경험치가 줄었으므로 쌓아 둔 경험치는 레벨로 바꿔 준다.
  (d) => {
    const isPassive = (id: unknown) => id === 'insight' || id === 'arhat';
    const slots = list(d.slots);
    let [level, exp] = [integer(d.level, 1, OLD_MAX_LEVEL, 1), integer(d.exp, 0, MAX_GOLD, 0)];
    while (level < OLD_MAX_LEVEL && exp >= oldExpToNext(level)) exp -= oldExpToNext(level++);
    return { ...d, level, exp, slots: slots.map((id) => (isPassive(id) ? null : id)), passiveSlots: slots.filter(isPassive), zone: ZONES[0].id };
  },
  // 2(0.6): 사냥터를 새로 짜면서 버려진 마을은 산짐승의 들판, 폐사찰은 산채가 되었다. 진행도를 옮기고, 가 본 적이 있는 사냥터를 열어 둔다.
  (d) => {
    const rename = (id: unknown) => (id === 'village' ? 'field' : id === 'temple' ? 'stronghold' : id);
    const progress = Object.fromEntries(Object.entries(isObject(d.progress) ? d.progress : {}).map(([id, p]) => [rename(id), p]));
    const seen = Object.entries(progress).filter(([, p]) => isObject(p) && Number(p.kills) > 0).map(([id]) => id);
    return { ...d, progress, zone: rename(d.zone), previousZone: rename(d.previousZone), unlocked: [...new Set([...seen, rename(d.zone)])] };
  },
  // 3(0.7): 캐릭터가 하나뿐이던 때의 기록은 모두 궁수의 것이다. 성장과 소지품은 그대로 두고 이름표만 더한다.
  (d) => ({ ...d, classId: 'archer', name: typeof d.name === 'string' ? d.name : '궁수' }),
  // 4(0.8): 최고 레벨이 1,000이 되면서 옛 한 레벨을 열로 나눈다. 스텟 포인트는 새 레벨만큼 모두 미사용으로 받는다.
  (d) => ({ ...d, ...convertLevel(d.level, d.exp), attributes: noAttributes() }),
];
/** 이전 구조의 기록을 지금 구조로 바꾼다. 원본은 건드리지 않는다. */
export function upgrade(input: Raw): Raw {
  let data = input;
  for (let v = integer(data.version, 0, SAVE_VERSION, 0); v < SAVE_VERSION; v++) data = MIGRATIONS[v](data);
  return { ...data, version: SAVE_VERSION };
}

export function snapshot({ player, shop, autoHunt, potions, progress, zone, previousZone, unlocked }: World): Raw {
  const strip = ({ itemId, count, enhancementLevel }: ItemStack): SavedStack => ({ itemId, count, enhancementLevel });
  const { inventory, skills } = player;
  return {
    version: SAVE_VERSION,
    name: player.name,
    classId: player.classId,
    level: player.level,
    exp: player.exp,
    gold: player.gold,
    attributes: { ...player.attributes },
    inventory: inventory.items.map(strip),
    equipped: Object.fromEntries(EQUIP_SLOTS.map((s) => [s, inventory.equipped[s] && strip(inventory.equipped[s])])),
    skills: Object.fromEntries(skillsOf(player.classId).map((id) => {
      const { isLearned, autoUseEnabled, mastery } = skills.states[id];
      return [id, { isLearned, autoUseEnabled, mastery, ...drillOf(id, skills.states[id]) }];
    })),
    ...artsOf(player),
    slots: [...skills.slots],
    passiveSlots: [...skills.passiveSlots],
    zone: zone?.id ?? ZONES[0].id,
    previousZone,
    unlocked: [...unlocked],
    progress: Object.fromEntries(Object.entries(progress).map(([id, p]) => [id, { ...p }])),
    auto: { ...autoHunt.config, autoAttack: player.autoAttack },
    potions: { hp: { ...potions.config.hp }, mp: { ...potions.config.mp } },
    shop: { nextRefresh: shop.nextRefresh, random: shop.random.map((r) => ({ ...r })) },
  };
}

/** 수련하는 무공의 횟수. 다른 무공의 기록에는 넣지 않는다 */
export const drillOf = (id: SkillId, { uses, hits, drill }: SkillState): Raw => (DISCIPLINES[id] ? { uses, hits, drill } : {});

/** 열 단계 숙련의 횟수. 앞서 있던 무공의 기록과 섞지 않고 따로 적으며, 한 번도 세지 않았으면 적지 않는다 */
export function artsOf({ classId, skills }: Player): Raw {
  const arts = skillsOf(classId).filter((id) => skills.states[id].art > 0).map((id) => [id, skills.states[id].art]);
  return arts.length ? { arts: Object.fromEntries(arts) } : {};
}

export const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const number = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const integer = (v: unknown, min: number, max: number, fallback: number): number => Math.floor(number(v, min, max, fallback));

function readStack(v: unknown): SavedStack | null {
  const def = isObject(v) && typeof v.itemId === 'string' ? ITEMS.get(v.itemId) : undefined;
  if (!def || !isObject(v)) return null;
  const gear = def.type === 'equipment';
  const count = gear ? 1 : integer(v.count, 0, def.maxStack, 1);
  if (count < 1) return null;
  return { itemId: def.id, count, enhancementLevel: gear ? integer(v.enhancementLevel, 0, def.enhancementMaxLevel, 0) : 0 };
}

/** 성장과 소지품만 옮긴다. 월드를 만들지 않고 캐릭터의 능력치를 보여 줄 때도 쓴다. data는 upgrade를 거친 기록이다. */
export function restorePlayer(player: Player, data: Raw): void {
  player.name = typeof data.name === 'string' ? data.name.slice(0, 20) : '';
  player.level = integer(data.level, 1, MAX_LEVEL, 1);
  player.exp = integer(data.exp, 0, Math.max(0, expToNext(player.level) - 1), 0);
  // 받은 포인트보다 많거나 정수가 아니면 투자를 비워 모두 돌려준다.
  player.attributes = validAttributes(data.attributes, player.level) ? pickAttributes(data.attributes) : noAttributes();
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
  const arts = isObject(data.arts) ? data.arts : {};
  const known = skillsOf(player.classId);
  for (const id of known) {
    const s = saved[id];
    if (!isObject(s)) continue;
    skills.states[id].isLearned = s.isLearned === true;
    skills.states[id].art = s.isLearned === true && ARTS[id] ? integer(arts[id], 0, Number.MAX_SAFE_INTEGER, 0) : 0;
    skills.states[id].autoUseEnabled = s.autoUseEnabled !== false;
    const stages = DISCIPLINES[id];
    skills.states[id].mastery = s.isLearned === true && !stages ? number(s.mastery, 0, 100, 0) : 0;
    if (!stages || s.isLearned !== true) continue;
    const uses = integer(s.uses, 0, Number.MAX_SAFE_INTEGER, 0);
    Object.assign(skills.states[id], { uses, hits: integer(s.hits, 0, uses, 0), drill: integer(s.drill, 0, Math.min(uses, fullDrill(stages)), 0) });
  }
  for (const [key, slots] of [['slots', skills.slots], ['passiveSlots', skills.passiveSlots]] as const) {
    list(data[key]).slice(0, SKILL_SLOTS).forEach((v, i) => {
      const id = v as SkillId;
      if (known.includes(id) && skills.slotsFor(id) === slots) skills.equip(id, i);
    });
  }

  if (isObject(data.auto) && typeof data.auto.autoAttack === 'boolean') player.autoAttack = data.auto.autoAttack;
  // 개발자 상점에서 레벨 제한 없이 낀 장비는 다시 시작하면 가방으로 돌아간다.
  enforceLevel(player);
  player.refreshStats();
  player.hp = player.maxHp;
  player.mp = player.stats.maxMp;
}

export function loadShop(shop: Shop, input: unknown): void {
  const stall = isObject(input) ? input : {};
  shop.random = list(stall.random).flatMap((r) => {
    if (!isObject(r) || !(r.tab as string in RANDOM_GOODS.pool) || !SHOP_GRADES.includes(ITEMS.get(r.itemId as string)?.grade as Grade)) return [];
    const price = integer(r.price, 1, MAX_GOLD, ITEMS.get(r.itemId as string)!.price);
    return [{ tab: r.tab as ShopTab, itemId: r.itemId as string, price, sold: r.sold === true }];
  });
  // 진열이 비어 있으면 곧바로 새로 채우게 한다.
  shop.nextRefresh = shop.random.length ? number(stall.nextRefresh, 0, Number.MAX_SAFE_INTEGER, 0) : 0;
}

/**
 * 저장 기록을 새 캐릭터에 옮긴다. 빠졌거나 잘못된 항목은 기본값으로 두고 나머지는 살린다.
 * 객체가 아니거나 다른 직업의 기록이면 false.
 */
export function restore(world: World, input: unknown): boolean {
  const { player, shop, autoHunt, potions, progress } = world;
  if (!isObject(input)) return false;
  const data = upgrade(input);
  if (data.classId !== player.classId) return false;
  restorePlayer(player, data);

  const auto = isObject(data.auto) ? data.auto : {};
  const { config } = autoHunt;
  config.huntingRadius = HUNTING_RADII.find((r) => r === auto.huntingRadius) ?? config.huntingRadius;
  for (const key of ['returnToAnchor', 'bossPriority', 'bossRetreat'] as const) if (typeof auto[key] === 'boolean') config[key] = auto[key];
  const drinks = isObject(data.potions) ? data.potions : {};
  for (const stat of VITALS) {
    const saved = drinks[stat];
    if (!isObject(saved)) continue;
    potions.config[stat].on = saved.on === true;
    if (typeof saved.item === 'string') potions.choose(stat, saved.item);
  }

  const savedProgress = isObject(data.progress) ? data.progress : {};
  for (const { id } of ZONES) {
    const p = savedProgress[id];
    if (!isObject(p)) continue;
    for (const key of ['kills', 'bossKills', 'towardLord'] as const) progress[id][key] = integer(p[key], 0, MAX_GOLD, 0);
  }

  for (const id of list(data.unlocked)) if (isZoneId(id)) world.unlocked.add(id);
  world.unlockZones();

  loadShop(shop, data.shop);

  // 없는 사냥터가 적혀 있으면 처음 사냥터에서 시작한다.
  world.previousZone = isZoneId(data.previousZone) ? data.previousZone : null;
  const zone = isZoneId(data.zone) ? data.zone : ZONES[0].id;
  if (world.zone && world.zone.id !== zone) world.startIn(zone);
  return true;
}

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** 저장 기록이 읽을 수 있는 캐릭터인지. 고칠 수 없을 만큼 상한 것과 이 버전이 모르는 것을 가려낸다. */
export function checkSave(data: unknown): data is Raw {
  if (!isObject(data) || typeof data.level !== 'number' || !Number.isFinite(data.level)) return false;
  const version = data.version ?? 0;
  return typeof version === 'number' && version >= 0 && version <= SAVE_VERSION && (version < 4 || isPlayable(data.classId));
}

/** 브라우저 설정에 따라 접근하는 것만으로도 오류가 난다. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
