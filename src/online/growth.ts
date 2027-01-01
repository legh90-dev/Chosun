import { traits, type ItemStack } from '../characters/Inventory';
import { Player } from '../characters/Player';
import { HUNTING_RADII } from '../data/autoHunt';
import { VITALS, potionsFor } from '../data/potions';
import type { Attributes } from '../data/attributes';
import { classDef, type ClassId } from '../data/classes';
import { rollLoot, scrollChance } from '../data/loot';
import { ITEMS, scrollId, type EquipmentItem, itemDef, EQUIP_SLOTS, type EquipSlot } from '../data/items';
import { MONSTERS, levelFactor, type MonsterType } from '../data/monsters';
import { ARTS, ART_OPEN } from '../data/mastery';
import { DISCIPLINES, SKILLS, TRAIN_KINDS, skillsOf, trainGain, trainPerSec, type SkillId, type TrainKind } from '../data/skills';
import { WEAPON_EFFECTS } from '../data/weaponEffects';
import { ZONES, huntExp, isZoneId, openZones, zoneDef, type ZoneDef, type ZoneId } from '../data/zones';
import { levelFree } from '../systems/adminShop';
import { newProgress, nextBoss, type ZoneProgress } from '../systems/BossDirector';
import { checkRide, type RideResult, type RideWay } from '../systems/ride';
import { fareOf } from '../data/fares';
import { PLAYER } from '../data/player';
import { discard, equipSkill, investAttributes, resetAttributes, sortBag, takeOff, unequipSkill, useItem } from '../systems/actions';
import { seededRandom } from '../systems/math';
import { artsOf, drillOf, isObject, loadShop, restorePlayer, type Raw } from '../systems/save';
import { Shop } from '../systems/Shop';

/**
 * 규칙의 번호. 새 무공이나 아이템처럼 옛 화면이 모르는 것이 생기면 올린다. 13: 강화된 장비, 나누어 보내는 보고.
 * 14: 필요 경험치의 배율과 너무 쉬운 사냥터의 경험치. 셈이 다르면 기기와 서버의 레벨이 어긋나므로 모두 새 화면이어야 한다.
 *     강화에 실패하면 장비가 부서지는 규칙도 14부터다. 부서지지 않는다고 적힌 옛 화면에서는 강화할 수 없어야 한다
 * 15: 액티브 무공의 열 단계 숙련. 옛 화면은 횟수를 세지 않아 기기와 서버의 공격력이 어긋난다.
 * 16: 사냥터로 바로 떠날 때의 삯. 옛 화면은 멀리 떠난 것도 걸어서 넘은 것으로 알리므로 모두 새 화면이어야 한다.
 * 직업마다 필요한 번호를 따로 둔다. 창고로 어느 직업의 아이템이든 받을 수 있게 되어 지금은 모두 새 화면이어야 한다.
 */
export const RULES = 16;
const NEEDS: Partial<Record<ClassId, number>> = { archer: 16, swordsman: 16 };
export const outdated = (classId: ClassId, version: unknown): boolean => (Number.isSafeInteger(version) ? (version as number) : 0) < (NEEDS[classId] ?? 0);

/**
 * 온라인의 성장 장부. 기기는 한 일(LedgerEvent)만 보내고, 서버가 자기 기록에 같은 규칙을 적용해 결과를 정한다.
 * 서버(supabase/functions/play)와 기기(Journal)가 이 파일을 함께 쓰므로 여기에는 화면이나 통신이 들어가지 않는다.
 * 전투 판정은 기기에 있다. 그래서 정말 잡았는지는 알 수 없고, 잡을 수 있는 만큼인지만 본다.
 */
export type LedgerEvent =
  /** no는 접속한 뒤 몇 번째 처치인지, ticket은 쓴 전리품 표의 번호. 표가 없었으면 -1이고 서버가 답으로 알려 준다 */
  | ['kill', type: MonsterType, no: number, ticket: number]
  /** 그 처치의 전리품 가운데 index번째를 주웠다 */
  | ['pick', no: number, index: number]
  /** 사라지도록 두었거나 두고 떠난 전리품 */
  | ['lost', no: number, index: number]
  /** 준보스나 보스가 스스로 나타났다, 떠났다 */
  | ['boss', type: MonsterType]
  | ['gone']
  | ['zone', to: ZoneId]
  /** price는 화면에서 본 값, index는 랜덤 상품의 번호이고 고정 상품이면 null */
  | ['buy', itemId: string, price: number, index: number | null, count: number]
  | ['sell', uid: number, count: number]
  | ['sells', picks: [uid: number, count: number][], precious: boolean]
  /** 관리자 상점의 지급품을 버린다 */
  | ['discard', uid: number, count: number]
  /** 장비를 차거나 비법서를 익힌다 */
  | ['use', uid: number]
  | ['off', slot: EquipSlot]
  | ['drink', uid: number]
  | ['sort']
  /** 주문서로 이 사냥터의 보스를 불렀다 */
  | ['scroll', uid: number]
  | ['invest', plan: Attributes]
  /** 환골탈태단 */
  | ['reset', uid: number]
  /** slot번 칸에 장착한다. -1이면 뺀다 */
  | ['skill', id: SkillId, slot: number]
  /** 그동안 숙련 조건을 채운 횟수. 오르는 양은 서버가 정한다. 수련하는 무공이면 practice는 실전에서 쏜 횟수다 */
  | ['train', id: SkillId, use: number, hit: number, extra: number, practice: number]
  /** 그동안 무공을 제대로 쓴 횟수. 열 단계 숙련이 오른다 */
  | ['art', id: SkillId, count: number];

export type Loot = [kind: 'exp', amount: number] | [kind: 'gold', amount: number] | [kind: 'item', id: string];
/** 서버가 미리 정해 둔 한 마리분의 전리품. boss는 이 처치로 준보스가 나타날 차례인지 */
export interface Ticket {
  id: number;
  gold: number;
  items: string[];
  boss: boolean;
}
/** 접속하는 동안 서버가 기억하는 것 */
export interface PlayState {
  /** 전리품을 정하는 비밀 값. 기기로 보내지 않는다 */
  seed: string;
  /** 마지막 처치 번호 */
  no: number;
  /** 몬스터마다 아직 쓰지 않은 가장 앞의 표와, 그 뒤에서 먼저 쓴 표 */
  used: Partial<Record<MonsterType, [base: number, ahead: number[]]>>;
  /** 아직 줍지 않은 전리품 */
  ground: [no: number, loot: (Loot | null)[]][];
  /** cooledFrom은 보스가 사라진 때보다 늦지 않은 서버 시각(ms) */
  boss: { active: MonsterType | null; kills: number; due: boolean; cooledFrom: number };
  /** 사냥에 쓸 수 있는 시간(초). 서버 시계로만 쌓인다 */
  credit: number;
  /** credit과 train을 여기까지 쌓은 서버 시각(ms). 이것이 없던 때의 기록에는 없다 */
  at?: number;
  /** '무공/까닭'마다 셀 수 있는 남은 횟수 */
  train: Record<string, number>;
  /** 처치로 증명되어 아직 쓰지 않은 실전 수련의 수. 잡은 것 없이 쏘기만 한 횟수는 수련으로 치지 않는다 */
  proof?: number;
  /** 위와 같되 열 단계 숙련의 것. 무공마다 따로 세어 함께 쓰는 무공끼리 나누어 갖지 않는다 */
  proofs?: Partial<Record<SkillId, number>>;
  /** 마지막으로 삯을 받고 보내 준 요청. 답을 잃은 기기가 같은 번호로 다시 물으면 삯을 또 받지 않는다 */
  ride?: { request: string; to: ZoneId; /** 그보다 앞선 요청들. 길에서 늦어진 옛 요청이 뒤늦게 와도 삯을 또 받지 않는다 */ past?: string[] };
  /** 아직 접속 기록(play_log)에 옮겨 적지 않은 이동. 다음 보고를 저장할 때 함께 적고 비운다 */
  rides?: RideLog[];
  /** 걸어서 사냥터를 넘을 수 있는 남은 시간(초)과, 출구 쪽에 서 있는지. 이것이 없던 때의 기록에는 없다 */
  walk?: { left: number; top: boolean };
  /** 칸에서 뺀 무공과 그때의 서버 시각. 이미 쏜 화살이 뒤늦게 맞을 수 있다 */
  loose: Partial<Record<SkillId, number>>;
}

/** 요청 하나에 담는 묶음의 수와 그 안의 일의 수. 더 많으면 기기가 나누어 보내고, 서버는 넘는 것을 받지 않는다 */
export const MAX_BATCHES = 50;
export const MAX_EVENTS = 4000;

/** 몬스터마다 미리 내려 주는 표의 수 */
export const TICKETS = 40;
/** 연결이 끊긴 동안의 사냥을 인정하는 최대 시간(초). 기기는 그 전에 멈춘다 */
export const MAX_CREDIT = 180;
/** 처음 들어왔을 때와, 다시 들어왔을 때 이어 받을 수 있는 가장 많은 시간(초) */
const START_CREDIT = 10;
/** 숙련 횟수를 처음에 인정하는 시간(초). 기기와 서버의 시계 차이와 늦은 답을 메운다 */
const START_TRAIN = 15;
const LOOSE_MS = 60_000;
/** 아무리 강해도 한 마리에 드는 시간(초). 잰 가장 빠른 자동사냥은 약 1초다(docs/v0.10.0-phase2-design.md) */
const FASTEST_KILL = 0.6;
/** 어림한 최대 피해량에 두는 여유 */
const DAMAGE_MARGIN = 1.6;
/** 수련하는 무공이 한 마리마다 인정받는 실전 사용의 수. 센 적과 오래 싸워도 모자라지 않을 만큼이다 */
const PROOF = { start: 60, normal: 6, boss: 60, max: 600 };
/** 줍지 않은 것을 기억하는 처치의 수 */
const MAX_GROUND = 200;

/** 삯을 낸 이동 하나. at은 서버 시각(ms), rev는 그때의 삯표(FARE_REV), level과 gold는 떠나기 전의 것, by는 기기가 알려 준 화면이다(모르는 값이면 적지 않는다) */
export interface RideLog { at: number; from: ZoneId; to: ZoneId; fare: number; rev: number; level: number; gold: number; by?: RideWay }

/** 보고 사이에 쌓아 두는 걷는 시간(초). 가장 오래 걸리는 길보다 넉넉해야 늦게 온 보고를 막지 않는다 */
const WALK_MOST = 20;
/** 이보다 바로 이어 온 보고(초)는 밀린 일을 나누어 보내는 것으로 본다 */
const SPLIT = 3;
/** 들어온 길로 되돌아 나가는 데 드는 가장 짧은 시간(초). 길목에 서 있어야 하는 시간이다 */
const WALK_BACK = 1;
/** 아무리 빨라도 이보다 빠를 수는 없는 걸음(칸/초). 가장 좋은 신과 돌진을 겹친 것보다 빠르다 */
const WALK_TOP = PLAYER.speed * 2;
/** 사냥터를 걸어서 가로지르는 데 드는 가장 짧은 시간(초). 길이 굽은 것은 셈하지 않는다 */
export function crossSeconds(zone: ZoneDef): number {
  const { entrance: a, exit: b } = zone.terrain;
  return Math.max(WALK_BACK, (Math.hypot(a.x - b.x, a.y - b.y) - 7) / WALK_TOP);
}
export const newPlay = (seed: string): PlayState => ({ seed, no: 0, used: {}, ground: [], boss: noBoss(), credit: START_CREDIT, train: {}, loose: {} });
/**
 * 다시 들어와도 이어지는 것. 드나들기를 되풀이해 사냥과 숙련의 한도를 새로 받지 못하게 한다.
 * 나가 있던 동안의 시간은 at부터 now(서버 시각)까지로 셈하고, 처음 들어올 때보다 많이 주지는 않는다.
 */
export function carryOver(old: PlayState, into: PlayState, now: number): void {
  into.used = old.used;
  into.proof = old.proof;
  into.proofs = old.proofs;
  const away = Math.max(0, now - (old.at ?? now)) / 1000;
  // 다시 들어오면 입구에 선다.
  if (old.walk) into.walk = { left: Math.min(WALK_MOST, old.walk.left + away), top: false };
  into.credit = Math.min(START_CREDIT, old.credit + away);
  for (const [key, left] of Object.entries(old.train ?? {})) {
    const [id, kind] = key.split('/') as [SkillId, TrainKind | 'art'];
    const rate = trainPerSec(id, kind);
    into.train[key] = DISCIPLINES[id] ? left : Math.min(START_TRAIN * rate + 2, left + away * rate);
  }
}
const noBoss = (): PlayState['boss'] => ({ active: null, kills: 0, due: false, cooledFrom: 0 });

/** 문자열을 53비트 수로. 비밀을 지키는 용도가 아니라 고르게 흩는 용도다 */
export function hash(text: string): number {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/** 혼자 하는 게임의 World.onMonsterDeath와 같은 확률로 한 마리분을 정한다 */
export function rollTicket(id: number, type: MonsterType, zone: ZoneDef, classId: ClassId, rand: () => number): Ticket {
  const { rank, gold: [min, max] } = MONSTERS[type];
  const gold = min + Math.floor(rand() * (max - min + 1));
  const items = rollLoot(type, rand, classId);
  if (rank === 'midboss' && rand() < scrollChance(zone)) items.push(scrollId(zone.id));
  return { id, gold, items, boss: rank === 'normal' && rand() < zone.midBoss.chance };
}

/** 한 마리가 떨어뜨리는 것. 보스의 골드는 여러 닢으로 나뉜다 */
export function lootOf(type: MonsterType, level: number, zone: ZoneDef, { gold, items }: Ticket): Loot[] {
  const def = MONSTERS[type];
  const coins = def.rank === 'normal' ? 1 : 8;
  return [
    ['exp', huntExp(zone, level, type)],
    ...Array.from({ length: coins }, (_, i): Loot => ['gold', Math.floor(gold / coins) + (i < gold % coins ? 1 : 0)]),
    ...items.map((id): Loot => ['item', id]),
  ];
}

/** 이 능력치로 그 몬스터 한 마리를 잡는 데 적어도 드는 시간(초). 무리를 한꺼번에 치는 것까지 셈한 넉넉한 어림이다 */
export function leastSeconds(player: Player, type: MonsterType): number {
  const { stats, skills, classId, inventory } = player;
  const { attack, basicSkill, attackTime } = classDef(classId);
  const def = MONSTERS[type];
  const alone = def.rank !== 'normal';
  const crowd = (n: number) => (alone ? 1 : n);
  const { dealt } = levelFactor(player.level, def.level);
  const hit = (rate: number) => Math.max(stats.attack * rate * 0.1, stats.attack * rate * 1.1 - def.defense * (1 - stats.penetration)) * dealt;
  const interval = Math.max(attackTime / 2, attack.cooldown / (1 + stats.attackSpeed));
  let perSec = attack.kind === 'slash' ? (hit(Math.max(...attack.combo)) * (1 + crowd(attack.splash.targets))) / interval : hit(1) / interval;
  const { effect } = basicSkill;
  perSec += (hit(basicSkill.damageRate * (1 + stats.skillDamage)) * crowd(effect.kind === 'lunge' ? effect.targets : 4)) / basicSkill.cooldown;
  for (const id of skills.slots) {
    if (!id) continue;
    const { effect: e, cooldown } = SKILLS[id];
    // 한 보고 안에서 단계가 오를 수 있으므로 끝 단계의 배율로 넉넉히 어림한다.
    const masterDamage = SKILLS[id].masterDamage * (ARTS[id]?.rate.at(-1) ?? 1);
    const blows = e.kind === 'shot' ? e.arrows[1] * crowd(e.targets[1]) : e.kind === 'slash' ? e.hits[1] * crowd(e.targets[1]) : e.kind === 'nova' ? crowd(e.targets[1]) : 0;
    perSec += (hit(masterDamage * (1 + stats.skillDamage)) * blows) / cooldown;
  }
  const weapon = inventory.equipped.weapon && (itemDef(inventory.equipped.weapon.itemId) as EquipmentItem).weaponEffect;
  if (weapon) {
    const { effect: e, cooldown } = WEAPON_EFFECTS[weapon];
    perSec += (hit(e.rate) * (e.kind === 'explosion' ? e.maxTargets : 1)) / cooldown;
  }
  perSec *= (1 + stats.critChance * (stats.critDamage - 1)) * (1 + stats.comboChance * PLAYER.comboRate) * DAMAGE_MARGIN;
  return Math.max(FASTEST_KILL, def.maxHp / perSec);
}

/** 장부가 다루는 성장 기록을 가진 것. World도 이 모양이다 */
export interface Growing {
  readonly player: Player;
  readonly shop: Shop;
  readonly progress: Record<ZoneId, ZoneProgress>;
  previousZone: ZoneId | null;
  readonly unlocked: Set<ZoneId>;
}
const pack = (s: ItemStack): ItemStack => ({ uid: s.uid, itemId: s.itemId, count: s.count, enhancementLevel: s.enhancementLevel, ...traits(s) });

export const shopOf = ({ nextRefresh, random }: Shop): Raw => ({ nextRefresh, random: random.map((r) => ({ ...r })) });
/** 저장할 성장 기록. 번호(uid)까지 남기는 것이 혼자 하는 게임의 기록과 다르다 */
export function growthOf({ player, shop, progress, previousZone, unlocked }: Growing, zone: ZoneId): Raw {
  const { inventory, skills } = player;
  return {
    level: player.level, exp: player.exp, gold: player.gold, attributes: { ...player.attributes },
    inventory: inventory.items.map(pack),
    equipped: Object.fromEntries(EQUIP_SLOTS.map((s) => [s, inventory.equipped[s] && pack(inventory.equipped[s]!)])),
    nextUid: inventory.nextUid,
    skills: Object.fromEntries(skillsOf(player.classId).map((id) => [id, { isLearned: skills.states[id].isLearned, mastery: skills.states[id].mastery, ...drillOf(id, skills.states[id]) }])),
    ...artsOf(player),
    slots: [...skills.slots], passiveSlots: [...skills.passiveSlots],
    zone, previousZone, unlocked: ZONES.map((z) => z.id).filter((id) => unlocked.has(id)),
    progress: Object.fromEntries(ZONES.map(({ id }) => [id, { ...progress[id] }])),
    shop: shopOf(shop),
  };
}
/** 성장만 바꾸고, 무공의 자동 사용처럼 장부가 다루지 않는 설정은 남긴다 */
function merge(state: Raw, grown: Raw): Raw {
  const old = isObject(state.skills) ? state.skills : {};
  const skills = Object.fromEntries(Object.entries(grown.skills as Record<string, object>).map(([id, s]) => [id, { autoUseEnabled: true, ...(isObject(old[id]) ? old[id] : {}), ...s }]));
  const { arts: _, ...rest } = state;
  return { ...rest, ...grown, skills };
}
/** 기기와 서버의 기록이 같은지 견주는 값. 이것으로 무엇을 지급하지는 않는다 */
export const growthMark = (g: Growing, zone: ZoneId): number => hash(JSON.stringify(growthOf(g, zone)));

/** 기록의 성장을 그대로 옮긴다. 이미 쓰던 캐릭터에도 쓸 수 있고, 그때 HP, MP와 사용 설정은 그대로 둔다. */
export function loadGrowth(into: Growing, state: Raw): void {
  const { player, progress, unlocked } = into;
  const { inventory, skills, hp, mp, autoAttack } = player;
  const auto = skillsOf(player.classId).map((id) => [id, skills.states[id].autoUseEnabled] as const);
  for (const s of Object.values(skills.states)) Object.assign(s, { isLearned: false, mastery: 0, uses: 0, hits: 0, drill: 0, art: 0 });
  skills.slots.fill(null);
  skills.passiveSlots.fill(null);
  inventory.items = [];
  for (const slot of EQUIP_SLOTS) inventory.equipped[slot] = null;
  restorePlayer(player, { ...state, inventory: [], equipped: {}, auto: null });
  const stacks = (state.inventory as ItemStack[]).map(pack);
  const worn = state.equipped as Partial<Record<EquipSlot, ItemStack | null>>;
  inventory.items = stacks;
  for (const slot of EQUIP_SLOTS) inventory.equipped[slot] = worn[slot] ? pack(worn[slot]!) : null;
  inventory.nextUid = Number(state.nextUid);
  player.autoAttack = autoAttack;
  for (const [id, on] of auto) skills.states[id].autoUseEnabled = on;
  player.refreshStats();
  player.hp = Math.min(hp, player.maxHp);
  player.mp = Math.min(mp, player.stats.maxMp);
  loadShop(into.shop, state.shop);
  const saved = isObject(state.progress) ? state.progress : {};
  for (const { id } of ZONES) Object.assign(progress[id], newProgress(), saved[id]);
  into.previousZone = isZoneId(state.previousZone) ? state.previousZone : null;
  unlocked.clear();
  for (const id of state.unlocked as ZoneId[]) unlocked.add(id);
}

/** DB에서 읽은 기록을 장부가 믿고 쓸 수 있는 꼴로 다듬는다. 번호가 없는 옛 기록에는 번호를 붙인다. */
export function cleanGrowth(state: Raw): Raw {
  const player = new Player({ x: 0, y: 0 }, state.classId as ClassId);
  if (Number.isSafeInteger(state.nextUid)) return state;
  restorePlayer(player, state);
  const zone = isZoneId(state.zone) ? state.zone : ZONES[0].id;
  const saved = isObject(state.progress) ? state.progress : {};
  const progress = Object.fromEntries(ZONES.map(({ id }) => [id, { ...newProgress(), ...(isObject(saved[id]) ? saved[id] : {}) }])) as Record<ZoneId, ZoneProgress>;
  const unlocked = new Set([...(Array.isArray(state.unlocked) ? state.unlocked.filter(isZoneId) : []), ...openZones(player.level).map((z) => z.id)]);
  const shop = new Shop(player, () => 0);
  loadShop(shop, state.shop);
  return merge(state, growthOf({ player, shop, progress, previousZone: isZoneId(state.previousZone) ? state.previousZone : null, unlocked }, zone));
}

/** 성장이 아닌 설정만 골라 옮긴다. 모르는 값은 버린다 */
export function withSettings(state: Raw, input: unknown): Raw {
  if (!isObject(input)) return state;
  const [auto, potions, autoUse] = [input.auto, input.potions, input.autoUse].map((v) => (isObject(v) ? v : {}));
  const flags = (o: Raw, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => typeof o[k] === 'boolean').map((k) => [k, o[k]]));
  const skills = isObject(state.skills) ? state.skills : {};
  return {
    ...state,
    auto: { ...(isObject(state.auto) ? state.auto : {}), ...flags(auto, ['returnToAnchor', 'bossPriority', 'bossRetreat', 'autoAttack']), ...(HUNTING_RADII.some((r) => r === auto.huntingRadius) ? { huntingRadius: auto.huntingRadius } : {}) },
    potions: { ...(isObject(state.potions) ? state.potions : {}), ...Object.fromEntries(VITALS.flatMap((stat) => {
      const p = potions[stat];
      return isObject(p) && typeof p.on === 'boolean' && potionsFor(stat).some((d) => d.id === p.item) ? [[stat, { on: p.on, item: p.item }]] : [];
    })) },
    skills: Object.fromEntries(Object.entries(skills).map(([id, s]) => [id, typeof autoUse[id] === 'boolean' && isObject(s) ? { ...s, autoUseEnabled: autoUse[id] } : s])),
  };
}

export interface TicketSource {
  /** 쓸 수 있는 표면 꺼내고, 아니면 null */
  take(type: MonsterType, id: number): Ticket | null;
  /** 표 없이 잡은 한 마리분. 기기에서는 아직 알 수 없으므로 null */
  roll(type: MonsterType): Ticket | null;
}
/** 서버의 표. 비밀 값과 번호에서 늘 같은 것이 나오므로 쓴 번호만 기억하면 된다 */
export class SeededTickets implements TicketSource {
  constructor(private readonly play: PlayState, private readonly classId: ClassId, private readonly zone: () => ZoneDef, private readonly rand: () => number) {}

  private at(type: MonsterType, id: number): Ticket {
    return rollTicket(id, type, this.zone(), this.classId, seededRandom(hash(`${this.play.seed}/${type}/${id}`)));
  }

  take(type: MonsterType, id: number): Ticket | null {
    const used = (this.play.used[type] ??= [0, []]);
    if (!Number.isInteger(id) || id < used[0] || id >= used[0] + TICKETS || used[1].includes(id)) return null;
    const ticket = this.at(type, id);
    used[1].push(id);
    while (used[1].includes(used[0])) {
      used[1].splice(used[1].indexOf(used[0]), 1);
      used[0]++;
    }
    return ticket;
  }

  roll(type: MonsterType): Ticket {
    return { ...rollTicket(-1, type, this.zone(), this.classId, this.rand), boss: false };
  }

  /** 지금 사냥터에서 쓸 수 있는 표. from을 주면 그 번호부터만 */
  open(from: Partial<Record<MonsterType, number>> = {}): Partial<Record<MonsterType, Ticket[]>> {
    return Object.fromEntries(this.zone().monsters.map(({ type }) => {
      const [base, ahead] = this.play.used[type] ?? [0, []];
      const ids = Array.from({ length: TICKETS }, (_, i) => base + i).filter((id) => id >= (from[type] ?? 0) && !ahead.includes(id));
      return [type, ids.map((id) => this.at(type, id))];
    }));
  }

  /** 다음에 새로 열릴 번호 */
  get edge(): Partial<Record<MonsterType, number>> {
    return Object.fromEntries(this.zone().monsters.map(({ type }) => [type, (this.play.used[type]?.[0] ?? 0) + TICKETS]));
  }
}

/** 한 번의 보고로 바뀐 것. 기록으로 남긴다 */
export interface Changes {
  kills: Record<string, number>;
  exp: number;
  gold: Record<string, number>;
  gained: Record<string, number>;
  spent: Record<string, number>;
  /** 걸어서 넘은 횟수. 'forest>field'처럼 적는다. 삯을 낸 이동(rides)과 견주어 본다 */
  walks?: Record<string, number>;
}
export interface LedgerOptions {
  /** 서버 시각(ms) */
  now: number;
  /** 바로 전 보고의 서버 시각 */
  before: number;
  /** 경험치 배율 */
  rate: number;
  tickets: TicketSource;
  /** 상점의 상품을 고르는 난수 */
  rand: () => number;
  /** 기기가 자기 기록을 다시 맞출 때는 한도를 보지 않는다 */
  strict: boolean;
  /** 관리자인지 방금 서버가 확인했다. 레벨 제한 없는 지급품을 찰 때만 본다 */
  waive?: boolean;
}

const has = (o: object, key: unknown): key is string => typeof key === 'string' && Object.prototype.hasOwnProperty.call(o, key);
const bump = (o: Record<string, number>, key: string, by: number) => (o[key] = (o[key] ?? 0) + by);

export class Ledger implements Growing {
  readonly player: Player;
  readonly shop: Shop;
  readonly progress = Object.fromEntries(ZONES.map((z) => [z.id, newProgress()])) as Record<ZoneId, ZoneProgress>;
  readonly unlocked = new Set<ZoneId>();
  previousZone: ZoneId | null = null;
  zone: ZoneId;
  /** 바로 전 보고부터 흐른 시간(초). 서버 시계로 잰다 */
  private readonly sec: number;
  readonly changes: Changes = { kills: {}, exp: 0, gold: {}, gained: {}, spent: {} };
  /** 표 없이 잡은 것의 전리품. 답에 실어 보낸다 */
  readonly late: [no: number, loot: Loot[]][] = [];

  constructor(private readonly state: Raw, readonly play: PlayState, private readonly o: LedgerOptions) {
    this.player = new Player({ x: 0, y: 0 }, state.classId as ClassId);
    this.shop = new Shop(this.player, o.rand, () => o.now);
    loadGrowth(this, state);
    this.player.hp = this.player.maxHp;
    this.zone = state.zone as ZoneId;
    const sec = this.sec = Math.min(MAX_CREDIT, Math.max(0, o.now - o.before) / 1000);
    play.credit = Math.min(MAX_CREDIT, play.credit + sec);
    const walk = play.walk ?? { left: WALK_MOST, top: false };
    // 오래 비웠다 보낸 일은 그동안 걸은 시간까지 인정하되, 나누어 보내는 중이 아니면 남은 것을 쌓아 두지 않는다.
    play.walk = { ...walk, left: sec < SPLIT ? Math.min(Math.max(WALK_MOST, walk.left), walk.left + sec) : Math.min(WALK_MOST, walk.left) + sec };
    play.at = o.now;
    // 장착한 무공은 아직 쓰지 않았어도 지금부터 잰다. 끊긴 동안 처음 쓴 무공의 숙련을 잃지 않게 한다.
    for (const id of [...this.player.skills.slots, ...this.player.skills.passiveSlots]) if (id) for (const kind of [...TRAIN_KINDS, 'art'] as const) {
      const rate = trainPerSec(id, kind);
      if (rate > 0) play.train[`${id}/${kind}`] ??= START_TRAIN * rate + 2;
    }
    for (const key of Object.keys(play.train)) {
      const [id, kind] = key.split('/') as [SkillId, TrainKind | 'art'];
      const rate = trainPerSec(id, kind);
      play.train[key] = Math.min(MAX_CREDIT * rate + 2, play.train[key] + sec * rate);
    }
  }

  /** 저장할 기록 전체. 설정처럼 장부가 다루지 않는 것은 그대로 둔다 */
  result(): Raw {
    return merge(this.state, growthOf(this, this.zone));
  }

  get mark(): number {
    return growthMark(this, this.zone);
  }

  /** 한 가지 일을 적용한다. 받아들일 수 없으면 아무것도 바꾸지 않고 까닭을 돌려준다. */
  apply(e: unknown): string | null {
    if (!Array.isArray(e) || !has(HANDLERS, e[0])) return 'form';
    return HANDLERS[e[0] as LedgerEvent[0]](this, e);
  }

  kill(type: unknown, no: unknown, ticketId: unknown): string | null {
    const { play, o, player } = this;
    if (!has(MONSTERS, type) || !Number.isSafeInteger(no) || !Number.isSafeInteger(ticketId)) return 'form';
    if ((no as number) <= play.no) return 'repeat';
    const kind = type as MonsterType;
    const normal = MONSTERS[kind].rank === 'normal';
    const zone = zoneDef(this.zone);
    if (normal ? !zone.monsters.some((m) => m.type === kind) : o.strict && play.boss.active !== kind) return normal ? 'zone' : 'boss';
    const cost = o.strict ? leastSeconds(player, kind) : 0;
    if (play.credit < cost) return 'fast';
    // 보스의 전리품은 미리 알려 주지 않으므로 표가 없다.
    const ticket = normal && ticketId !== -1 ? o.tickets.take(kind, ticketId as number) : o.tickets.roll(kind);
    if (!ticket && o.strict) return 'ticket';
    play.credit -= cost;
    play.no = no as number;
    play.proof = Math.min(PROOF.max, (play.proof ?? PROOF.start) + (normal ? PROOF.normal : PROOF.boss));
    for (const id of player.skills.slots) if (id && ART_OPEN.has(id)) (play.proofs ??= {})[id] = Math.min(PROOF.max, (play.proofs[id] ?? PROOF.start) + (normal ? PROOF.normal : PROOF.boss));
    bump(this.changes.kills, kind, 1);
    if (ticket) {
      const loot = lootOf(kind, player.level, zone, ticket);
      if (ticketId === -1) this.late.push([play.no, loot]);
      play.ground.push([play.no, [...loot]]);
      if (play.ground.length > MAX_GROUND) play.ground.shift();
    }
    const progress = this.progress[this.zone];
    if (normal) {
      progress.kills++;
      play.boss.kills++;
      play.boss.due = ticket?.boss ?? false;
    } else {
      progress.bossKills++;
      if (MONSTERS[kind].rank === 'boss') progress.towardLord = 0;
      else progress.towardLord++;
      this.bossLeft();
    }
    return null;
  }

  bossLeft(): string | null {
    // 언제 사라졌는지는 기기만 알므로, 그보다 이를 수 없는 바로 전 보고의 시각을 적는다.
    this.play.boss = { ...noBoss(), cooledFrom: this.o.before };
    return null;
  }

  bossCame(type: unknown): string | null {
    const { boss } = this.play;
    const zone = zoneDef(this.zone);
    if (type !== zone.midBoss.type && type !== zone.lord.type) return 'boss';
    if (this.o.strict) {
      if (boss.active || !boss.due || boss.kills < zone.midBoss.minKills) return 'boss';
      if (this.o.now - boss.cooledFrom < zone.midBoss.cooldownSec * 1000) return 'soon';
      if (nextBoss(zone, this.progress[this.zone], this.player.level, this.player.stats) !== type) return 'boss';
    }
    this.play.boss = { ...boss, active: type as MonsterType, kills: 0, due: false };
    return null;
  }

  /** 걸어서 넘었다는 보고. 이웃한 사냥터로, 걸을 수 있는 시간만큼만 받는다. 멀리 가려면 삯을 내고 ride로 떠나야 한다 */
  walk(to: unknown): string | null {
    if (!isZoneId(to)) return 'zone';
    const step = ZONES.findIndex((z) => z.id === to) - ZONES.findIndex((z) => z.id === this.zone);
    if (this.o.strict) {
      if (Math.abs(step) !== 1) return 'zone';
      const walk = this.play.walk!;
      // 마을에 다녀오면 언제든 입구에 서므로, 아래 사냥터로 내려가는 길은 짧게 셈한다.
      const cost = step === 1 && !walk.top ? crossSeconds(zoneDef(this.zone)) : WALK_BACK;
      if (walk.left < cost) return 'soon';
      walk.left -= cost;
    }
    const from = this.zone;
    const failed = this.travel(to);
    if (!failed) bump((this.changes.walks ??= {}), `${from}>${to}`, 1);
    return failed;
  }

  private travel(to: ZoneId): string | null {
    if (to === this.zone) return 'zone';
    // 위의 사냥터에서 내려오면 출구 쪽에 선다.
    if (this.play.walk) this.play.walk.top = ZONES.findIndex((z) => z.id === to) + 1 === ZONES.findIndex((z) => z.id === this.zone);
    this.previousZone = this.zone;
    this.zone = to;
    this.unlocked.add(to);
    this.play.boss = noBoss();
    return null;
  }

  /** 삯을 내고 바로 떠난다. 사건이 아니라 서버가 그 자리에서 정하는 일이라 HANDLERS에 없다. 떠날 수 없으면 아무것도 바꾸지 않는다 */
  ride(to: unknown, price: unknown): RideResult {
    const result = checkRide(this.player, this.zone, to, price);
    if (result !== 'ok') return result;
    const fare = fareOf(this.zone, to as ZoneId);
    this.player.gold -= fare;
    this.earn('travel', -fare);
    this.travel(to as ZoneId);
    return 'ok';
  }

  pick(no: unknown, index: unknown, keep = true): string | null {
    const loot = this.play.ground.find(([n]) => n === no)?.[1];
    const one = loot && Number.isInteger(index) ? loot[index as number] : undefined;
    if (!loot || !one) return 'pick';
    const failed = keep ? this.receive(one) : null;
    if (failed) return failed;
    loot[index as number] = null;
    if (loot.every((l) => l === null)) this.play.ground = this.play.ground.filter(([n]) => n !== no);
    return null;
  }

  private earn(why: string, gold: number): void {
    bump(this.changes.gold, why, gold);
  }

  /** 가방에 넣거나 뺀 것을 적는다. */
  private moved(itemId: string, count: number): void {
    bump(count > 0 ? this.changes.gained : this.changes.spent, itemId, Math.abs(count));
  }

  buy(itemId: unknown, price: unknown, index: unknown, count: unknown): string | null {
    if (typeof itemId !== 'string' || !ITEMS.has(itemId) || (index !== null && !Number.isInteger(index))) return 'form';
    const before = this.player.gold;
    const result = this.shop.buy({ itemId, price: price as number, index: index as number | null, sold: false }, count as number);
    if (result !== 'ok') return result;
    this.earn('buy', this.player.gold - before);
    this.moved(itemId, count as number);
    return null;
  }

  sell(picks: unknown, precious: unknown, many: boolean): string | null {
    if (!Array.isArray(picks) || !picks.every((p) => Array.isArray(p) && p.length === 2)) return 'form';
    const list = (picks as [number, number][]).map(([uid, count]) => ({ uid, count, itemId: this.player.inventory.find(uid)?.itemId }));
    const gold = many ? this.shop.sellMany(list, precious === true)?.gold : this.shop.sell(list[0].uid, list[0].count);
    if (!gold) return 'sell';
    this.earn('sell', gold);
    for (const { itemId, count } of list) this.moved(itemId!, -count);
    return null;
  }

  discard(uid: unknown, count: unknown): string | null {
    const itemId = this.player.inventory.find(uid as number)?.itemId;
    if (discard(this.player, uid as number, count as number) !== 'ok') return 'item';
    this.moved(itemId!, -(count as number));
    return null;
  }

  use(uid: unknown): string | null {
    const stack = this.player.inventory.find(uid as number);
    const kind = stack && itemDef(stack.itemId).type;
    if (!stack || (kind !== 'equipment' && kind !== 'book')) return 'item';
    if (this.o.strict && !this.o.waive && levelFree(stack) && this.player.level < itemDef(stack.itemId).level) return 'level';
    const result = useItem(this.player, stack.uid);
    if (result !== 'ok') return result;
    if (kind === 'book') this.moved(stack.itemId, -1);
    return null;
  }

  /** 물약의 효과는 기기의 전투에서만 쓰이므로 서버는 가진 것에서 하나를 뺀다. */
  drink(uid: unknown): string | null {
    const { player } = this;
    const stack = player.inventory.find(uid as number);
    const def = stack && itemDef(stack.itemId);
    if (!stack || def?.type !== 'consumable' || !def.restore) return 'item';
    if (player.level < def.level) return 'level';
    player.inventory.remove(stack.uid);
    this.moved(stack.itemId, -1);
    return null;
  }

  scroll(uid: unknown): string | null {
    const { player, play, zone } = this;
    const stack = player.inventory.find(uid as number);
    const def = stack && itemDef(stack.itemId);
    if (!stack || def?.type !== 'scroll') return 'item';
    if (def.zone !== zone) return 'zone';
    if (play.boss.active) return 'boss';
    player.inventory.remove(stack.uid);
    this.moved(stack.itemId, -1);
    play.boss = { ...play.boss, active: zoneDef(zone).lord.type };
    return null;
  }

  off(slot: unknown): string | null {
    if (!EQUIP_SLOTS.includes(slot as EquipSlot)) return 'form';
    const result = takeOff(this.player, slot as EquipSlot);
    return result === 'ok' ? null : result;
  }

  invest(plan: unknown): string | null {
    if (!isObject(plan)) return 'form';
    return investAttributes(this.player, plan as unknown as Attributes, () => true) === 'ok' ? null : 'points';
  }

  reset(uid: unknown): string | null {
    const item = this.player.inventory.find(uid as number)?.itemId;
    const result = resetAttributes(this.player, uid as number, () => true);
    if (result !== 'ok') return result;
    this.moved(item!, -1);
    return null;
  }

  skill(id: unknown, slot: unknown): string | null {
    if (!has(SKILLS, id) || !Number.isInteger(slot)) return 'form';
    const { skills } = this.player;
    const worn = () => [...skills.slots, ...skills.passiveSlots];
    const before = worn();
    const result = slot === -1 ? unequipSkill(this.player, id as SkillId) : equipSkill(this.player, id as SkillId, slot as number);
    if (result !== 'ok') return result;
    const after = worn();
    for (const old of before) if (old && !after.includes(old)) this.play.loose[old] = this.o.now;
    return null;
  }

  train(id: unknown, counts: unknown[]): string | null {
    if (!has(SKILLS, id) || counts.length !== TRAIN_KINDS.length || !counts.every((n) => Number.isSafeInteger(n) && (n as number) >= 0)) return 'form';
    const { player: { skills }, play, o } = this;
    const skill = id as SkillId;
    if (!skills.states[skill].isLearned) return 'unlearned';
    if (o.strict && !skills.isEquipped(skill) && !(o.now - (play.loose[skill] ?? 0) < LOOSE_MS)) return 'unequipped';
    const left = TRAIN_KINDS.map((kind, i) => {
      const rate = trainPerSec(skill, kind);
      return (play.train[`${skill}/${kind}`] ?? (rate > 0 ? (START_TRAIN + this.sec) * rate + 2 : 0)) - (counts[i] as number);
    });
    if (o.strict && left.some((n) => n < 0)) return 'fast';
    if (DISCIPLINES[skill]) {
      const [uses, hits, , real] = counts as number[];
      if (real > uses) return 'form';
      // 잡은 것에 견주어 지나치게 많은 만큼은 수련으로 치지 않는다. 쓴 횟수에는 넣는다.
      const proven = o.strict ? Math.min(real, Math.floor(play.proof ?? PROOF.start)) : real;
      if (o.strict) play.proof = (play.proof ?? PROOF.start) - proven;
      TRAIN_KINDS.forEach((kind, i) => counts[i] && (play.train[`${skill}/${kind}`] = left[i]));
      skills.practice(skill, uses, hits, proven);
      return null;
    }
    TRAIN_KINDS.forEach((kind, i) => {
      if (!counts[i]) return;
      play.train[`${skill}/${kind}`] = left[i];
      skills.train(skill, (counts[i] as number) * trainGain(skill, kind));
    });
    this.player.refreshStats();
    return null;
  }

  /** 열 단계 숙련. 재사용 시간보다 잦으면 거절하고, 잡은 것에 견주어 지나치게 많은 만큼은 세지 않는다. */
  art(id: unknown, count: unknown): string | null {
    if (!has(SKILLS, id) || !ART_OPEN.has(id as SkillId) || !Number.isSafeInteger(count) || (count as number) < 1) return 'form';
    const { player: { skills }, play, o } = this;
    const skill = id as SkillId;
    if (!skills.states[skill].isLearned) return 'unlearned';
    if (!o.strict) return (skills.useArt(skill, count as number), null);
    if (!skills.isEquipped(skill) && !(o.now - (play.loose[skill] ?? 0) < LOOSE_MS)) return 'unequipped';
    const key = `${skill}/art`;
    const left = (play.train[key] ?? (START_TRAIN + this.sec) * trainPerSec(skill, 'art') + 2) - (count as number);
    if (left < 0) return 'fast';
    play.train[key] = left;
    const proof = play.proofs?.[skill] ?? PROOF.start;
    const proven = Math.min(count as number, Math.floor(proof));
    (play.proofs ??= {})[skill] = proof - proven;
    skills.useArt(skill, proven);
    return null;
  }

  private receive([kind, value]: Loot): string | null {
    const { player, changes } = this;
    if (kind === 'exp') {
      const amount = Math.round(value * this.o.rate);
      changes.exp += amount;
      if (player.gainExp(amount) > 0) for (const { id } of openZones(player.level)) this.unlocked.add(id);
    } else if (kind === 'gold') {
      player.gold += value;
      this.earn('hunt', value);
    } else if (kind === 'item') {
      if (!player.inventory.add(value)) return 'full';
      this.moved(value, 1);
    }
    return null;
  }
}

const HANDLERS: Record<LedgerEvent[0], (ledger: Ledger, e: unknown[]) => string | null> = {
  kill: (l, [, type, no, ticket]) => l.kill(type, no, ticket),
  pick: (l, [, no, index]) => l.pick(no, index),
  lost: (l, [, no, index]) => l.pick(no, index, false),
  boss: (l, [, type]) => l.bossCame(type),
  gone: (l) => l.bossLeft(),
  zone: (l, [, to]) => l.walk(to),
  buy: (l, [, itemId, price, index, count]) => l.buy(itemId, price, index, count),
  sell: (l, [, uid, count]) => l.sell([[uid, count]], false, false),
  sells: (l, [, picks, precious]) => l.sell(picks, precious, true),
  discard: (l, [, uid, count]) => l.discard(uid, count),
  use: (l, [, uid]) => l.use(uid),
  off: (l, [, slot]) => l.off(slot),
  drink: (l, [, uid]) => l.drink(uid),
  sort: (l) => (sortBag(l.player), null),
  scroll: (l, [, uid]) => l.scroll(uid),
  invest: (l, [, plan]) => l.invest(plan),
  reset: (l, [, uid]) => l.reset(uid),
  skill: (l, [, id, slot]) => l.skill(id, slot),
  train: (l, [, id, ...counts]) => l.train(id, counts),
  art: (l, [, id, count]) => l.art(id, count),
};
