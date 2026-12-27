import { Player } from '../characters/Player';
import { classDef, isPlayable, type ClassId } from '../data/classes';
import { EQUIP_SLOTS, itemDef } from '../data/items';
import type { Stats } from '../data/stats';
import { ZONES, isZoneId, type ZoneId } from '../data/zones';
import { SAVE_VERSION, checkSave, isObject, restore, restorePlayer, snapshot, upgrade, type Raw } from './save';
import type { World } from './World';

/**
 * 저장 기록의 위치. 계정에 하나뿐인 것(목록, 설정, 권한, 경험치 배율)과 캐릭터마다 있는 것을 나눈다.
 * - LEGACY_KEY: v0.7.1까지의 저장 기록. 읽기만 하고 절대 고치거나 지우지 않는다
 * - ROSTER_KEY: 캐릭터의 순서와 마지막으로 플레이한 캐릭터
 * - charKey(id): 캐릭터 하나의 기록, backupKey(id): 그 바로 전에 잘 읽힌 기록
 * - originalKey(id): 레벨 체계를 바꾸기 전(버전 4까지)의 원본. 한 번 남기면 캐릭터를 지울 때까지 고치지 않는다
 */
export const LEGACY_KEY = 'chosun-rpg-save';
export const ROSTER_KEY = 'chosun-rpg-roster';
/** 읽지 못한 기록을 버리지 않고 옮겨 두는 곳 */
export const BROKEN_KEY = 'chosun-rpg-save-broken';
const CHAR_PREFIX = 'chosun-rpg-char-';
const BACKUP_SUFFIX = '-prev';
export const charKey = (id: string): string => CHAR_PREFIX + id;
export const backupKey = (id: string): string => charKey(id) + BACKUP_SUFFIX;
/** CHAR_PREFIX로 시작하지 않아야 캐릭터로 세지 않는다 */
export const originalKey = (id: string): string => `chosun-rpg-original-${id}`;
/** 이 버전부터 최고 레벨이 1,000이다. 이보다 앞선 기록은 원본을 남긴 뒤에만 바꾼다 */
const LEVEL_1000_VERSION = 5;
/** v0.7.1의 궁수에게 주는 번호. 정해져 있으므로 이전하다 멈춰도 둘로 늘어나지 않는다 */
export const LEGACY_ID = 'legacy';

/** 만들 수 있는 캐릭터의 수. 늘리기만 하면 된다 */
export const MAX_CHARACTERS = 5;
/** 이 간격마다 바로 전 기록을 새로 남긴다(ms) */
const BACKUP_INTERVAL = 5 * 60 * 1000;
const NAME_RULE = /^[가-힣a-zA-Z0-9]{2,10}$/;

/** 캐릭터 기록을 두는 곳. 서버에 맞출 때는 이 구조로 감싼 저장소를 넣는다 */
export type CharacterStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** 브라우저가 저장을 막아도 게임을 끄기 전까지는 캐릭터를 오갈 수 있게 한다. */
export class MemoryStorage implements CharacterStorage {
  readonly data = new Map<string, string>();
  constructor(init: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(init)) this.data.set(k, v);
  }
  get length(): number { return this.data.size; }
  key(i: number): string | null { return [...this.data.keys()][i] ?? null; }
  getItem(k: string): string | null { return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.data.set(k, v); }
  removeItem(k: string): void { this.data.delete(k); }
}

interface Index {
  version: 1;
  order: string[];
  last: string | null;
  /** v0.7.1 기록을 옮긴 때. 있으면 다시 옮기지 않는다 */
  importedAt: number | null;
}

export type ReadResult =
  | { status: 'ok' | 'recovered'; data: Raw & { classId: ClassId } }
  /** broken은 읽을 수 없는 기록, newer는 더 새로운 게임에서 저장한 기록 */
  | { status: 'missing' | 'broken' | 'newer' };

export interface CharacterInfo {
  id: string;
  name: string;
  /** 읽을 수 없는 기록이면 null */
  classId: ClassId | null;
  level: number;
  gold: number;
  /** 아직 투자하지 않은 스텟 포인트 */
  points: number;
  /** 레벨 체계를 바꾸기 전의 원본이 남아 있으면 그때의 레벨 */
  originalLevel: number | null;
  zone: ZoneId;
  stats: Stats | null;
  savedAt: number;
  status: ReadResult['status'];
}

/** none: 옮길 것이 없음, done: 이번에 옮김, partial: 옮겼지만 읽지 못한 항목이 있음, failed: 옮기지 못함(원본은 그대로) */
export type ImportResult = 'none' | 'done' | 'partial' | 'failed';
/** 캐릭터 하나를 새 레벨 체계로 옮긴 결과. failed면 원본이 그대로 남아 있다 */
export interface Conversion {
  id: string;
  name: string;
  result: 'done' | 'failed';
  from: number;
  to: number;
}
export type CreateResult = { ok: true; id: string } | { ok: false; reason: 'full' | 'name' | 'duplicate' | 'class' | 'storage' | 'server' };

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** 이전하면서 잃으면 안 되는 것만 추린다. 가방에서 겹쳐 놓은 모양이 달라도 총수가 같으면 같다 */
function growth(data: Raw): string {
  const player = new Player({ x: 0, y: 0 }, isPlayable(data.classId) ? data.classId : 'archer');
  restorePlayer(player, data);
  const total: Record<string, number> = {};
  for (const i of [...player.inventory.items, ...EQUIP_SLOTS.map((s) => player.inventory.equipped[s])]) {
    if (i) total[`${i.itemId}+${i.enhancementLevel}`] = (total[`${i.itemId}+${i.enhancementLevel}`] ?? 0) + i.count;
  }
  return JSON.stringify([player.level, player.exp, player.gold, Object.entries(total).sort(([a], [b]) => (a < b ? -1 : 1)), player.skills.slots, player.skills.passiveSlots]);
}
/** 레벨 체계를 바꿔도 글자 하나 달라지면 안 되는 것 */
const untouched = (data: Raw): string => JSON.stringify(['name', 'classId', 'gold', 'inventory', 'equipped', 'skills', 'slots', 'passiveSlots', 'zone', 'previousZone', 'unlocked', 'progress', 'auto', 'potions', 'shop'].map((k) => data[k] ?? null));
const versionOf = (data: unknown): number => (isObject(data) && typeof data.version === 'number' ? data.version : 0);
/** 기록에 적힌 그대로의 수. 모르는 아이템이나 잘못된 값이 있으면 growth와 달라진다 */
function written(data: Raw): string {
  const total: Record<string, number> = {};
  const stacks = [...(Array.isArray(data.inventory) ? data.inventory : []), ...Object.values(isObject(data.equipped) ? data.equipped : {})];
  for (const i of stacks) {
    if (isObject(i)) total[`${i.itemId}+${i.enhancementLevel ?? 0}`] = (total[`${i.itemId}+${i.enhancementLevel ?? 0}`] ?? 0) + Number(i.count ?? 1);
  }
  const three = (v: unknown) => Array.from({ length: 3 }, (_, i) => (Array.isArray(v) ? (v[i] ?? null) : null));
  return JSON.stringify([data.level, data.exp, data.gold, Object.entries(total).sort(([a], [b]) => (a < b ? -1 : 1)), three(data.slots), three(data.passiveSlots)]);
}

/** 갓 만든 캐릭터의 기록 */
export function starterState(name: string, classId: ClassId): Raw {
  const { starter } = classDef(classId);
  const worn = starter.wear;
  return {
    version: SAVE_VERSION, name, classId, level: 1, exp: 0, gold: 0,
    inventory: starter.items.filter(([item]) => item !== worn).map(([itemId, count]) => ({ itemId, count, enhancementLevel: 0 })),
    equipped: worn ? { [(itemDef(worn) as { slot: string }).slot]: { itemId: worn, count: 1, enhancementLevel: 0 } } : {},
  };
}

/** 선택 화면이 캐릭터를 바꾸는 일. 서버가 정하는 온라인에서는 답을 기다려야 한다 */
export interface CharacterActions {
  create(name: string, classId: ClassId): CreateResult | Promise<CreateResult>;
  rename(id: string, name: string): RenameResult | Promise<RenameResult>;
  remove(id: string): boolean | Promise<boolean>;
}
export type RenameResult = 'ok' | 'name' | 'duplicate' | 'storage' | 'server';

/** 계정이 가진 캐릭터의 목록. 만들고, 지우고, 기록을 읽고 쓴다. 다른 창에서 바꾼 것을 덮지 않도록 쓰기 전에 늘 다시 읽는다. */
export class Roster implements CharacterActions {
  readonly storage: CharacterStorage;
  /** false면 게임을 끌 때 기록이 사라진다 */
  readonly persistent: boolean;
  private readonly backedUp = new Map<string, number>();
  /** 저장한 것이 끝까지 남았는지 기다린다. 기기에 쓰는 동안에는 늘 곧바로 끝나 있다 */
  flush: () => Promise<boolean> = async () => true;
  /** 창을 닫거나 다른 앱으로 넘어가는 순간. 밀린 저장을 답을 기다리지 않고 보낸다 */
  hurry: () => void = () => undefined;
  /** 기록을 서버에 두는지. 안내 문구가 달라진다 */
  remote = false;

  constructor(storage: CharacterStorage | null, private readonly now: () => number = Date.now) {
    let usable = storage;
    try {
      storage?.getItem(ROSTER_KEY);
    } catch {
      usable = null;
    }
    this.persistent = usable !== null;
    this.storage = usable ?? new MemoryStorage();
  }

  private index(): Index {
    const raw = parse(this.storage.getItem(ROSTER_KEY) ?? '');
    const saved = isObject(raw) ? raw : {};
    // 목록이 상했거나 만들다 멈췄어도 캐릭터 기록이 남아 있으면 되찾는다.
    const found: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(CHAR_PREFIX)) found.push(key.slice(CHAR_PREFIX.length).replace(new RegExp(`${BACKUP_SUFFIX}$`), ''));
    }
    const known = Array.isArray(saved.order) ? saved.order.filter((id): id is string => typeof id === 'string' && found.includes(id)) : [];
    const order = [...new Set([...known, ...found.sort()])];
    return {
      version: 1, order,
      last: order.find((id) => id === saved.last) ?? null,
      importedAt: typeof saved.importedAt === 'number' ? saved.importedAt : order.includes(LEGACY_ID) ? 0 : null,
    };
  }

  private put(key: string, text: string): boolean {
    try {
      this.storage.setItem(key, text);
      return this.storage.getItem(key) === text;
    } catch {
      return false;
    }
  }

  private writeIndex(change: Partial<Index>): boolean {
    return this.put(ROSTER_KEY, JSON.stringify({ ...this.index(), ...change }));
  }

  get ids(): string[] {
    return this.index().order;
  }

  get last(): string | null {
    return this.index().last;
  }

  remember(id: string): void {
    this.writeIndex({ last: id });
  }

  get full(): boolean {
    return this.ids.length >= MAX_CHARACTERS;
  }

  /** 기록을 읽는다. 상했으면 바로 전 기록으로 되살린다. */
  read(id: string): ReadResult {
    const text = this.storage.getItem(charKey(id));
    const backup = this.storage.getItem(backupKey(id));
    const data = text === null ? undefined : parse(text);
    if (isObject(data) && Number(data.version) > SAVE_VERSION) return { status: 'newer' };
    if (checkSave(data)) return { status: 'ok', data: upgrade(data) as Raw & { classId: ClassId } };
    const before = backup === null ? undefined : parse(backup);
    if (checkSave(before)) return { status: 'recovered', data: upgrade(before) as Raw & { classId: ClassId } };
    return { status: text === null && backup === null ? 'missing' : 'broken' };
  }

  /** 쓰고 나서 다시 읽어 확인한다. 실패하면 이전 기록이 그대로 남는다. */
  write(id: string, data: Raw): boolean {
    if (!this.preserve(id)) return false;
    if (this.now() - (this.backedUp.get(id) ?? 0) >= BACKUP_INTERVAL) this.backup(id);
    return this.put(charKey(id), JSON.stringify({ ...data, id, savedAt: this.now() }));
  }

  /**
   * 옛 레벨의 기록을 덮어쓰기 전에 원본을 글자 그대로 남긴다. 남기지 못했으면 false이고, 그때는 덮어쓰지 않아야 한다.
   * 이미 남긴 원본은 바꾸지 않는다. 내용이 다른 옛 기록이 또 나타나면 번호를 붙여 따로 남긴다.
   */
  private preserve(id: string): boolean {
    // 본 기록이 상했으면 이제부터 이어 갈 바로 전 기록이 원본이다.
    const text = [charKey(id), backupKey(id)].map((key) => this.storage.getItem(key)).find((t) => t !== null && checkSave(parse(t)));
    if (!text || versionOf(parse(text)) >= LEVEL_1000_VERSION) return true;
    for (let n = 1; ; n++) {
      const key = originalKey(id) + (n > 1 ? `~${n}` : '');
      const kept = this.storage.getItem(key);
      if (kept === text) return true;
      if (kept === null) return this.put(key, text);
    }
  }

  /** 옛 레벨의 캐릭터를 모두 새 레벨 체계로 옮긴다. 이미 옮긴 것은 건드리지 않으므로 여러 번 불러도 된다. */
  convertLevels(): Conversion[] {
    return this.ids.flatMap((id) => {
      const text = this.storage.getItem(charKey(id));
      const data = text === null ? undefined : parse(text);
      return checkSave(data) && versionOf(data) < LEVEL_1000_VERSION ? [this.convert(id, text!, data)] : [];
    });
  }

  private convert(id: string, text: string, original: Raw): Conversion {
    const next = upgrade(original);
    const info = { id, name: String(next.name), from: Number(original.level), to: Number(next.level) };
    if (!this.preserve(id)) return { ...info, result: 'failed' };
    try {
      // savedAt은 그대로 두어 마지막으로 플레이한 때를 잃지 않는다.
      if (!this.put(charKey(id), JSON.stringify({ ...next, id }))) throw new Error('쓰지 못함');
      const found = this.read(id);
      // 저장소에서 다시 읽은 것을 원본과 견준다. 버전 3 아래의 기록은 그 사이의 구조 변화까지 거친 것과 견준다.
      const before = versionOf(original) === LEVEL_1000_VERSION - 1 ? original : next;
      if (found.status !== 'ok' || untouched(found.data) !== untouched(before) || growth(found.data) !== growth(next)) throw new Error('내용이 다름');
      return { ...info, result: 'done' };
    } catch {
      this.put(charKey(id), text);
      return { ...info, result: 'failed' };
    }
  }

  /** 레벨 체계를 바꾸기 전의 원본이 남아 있으면 그때의 레벨. 없거나 상했으면 null */
  originalLevel(id: string): number | null {
    const data = parse(this.storage.getItem(originalKey(id)) ?? '');
    return checkSave(data) ? Number(data.level) : null;
  }

  /** 원본에서 다시 옮긴다. 그 뒤의 진행은 바로 전 기록으로 남는다. 원본은 그대로 둔다. */
  revertToOriginal(id: string): boolean {
    const text = this.storage.getItem(originalKey(id));
    if (text === null || this.originalLevel(id) === null) return false;
    const now = this.storage.getItem(charKey(id));
    if (now !== null && !this.put(checkSave(parse(now)) ? backupKey(id) : BROKEN_KEY, now)) return false;
    const { result } = this.convert(id, text, parse(text) as Raw);
    if (result === 'failed' && now !== null) this.put(charKey(id), now);
    return result === 'done';
  }

  /** 지금 기록이 멀쩡할 때만 바로 전 기록으로 남긴다. 상한 기록은 따로 옮겨 둔다. */
  private backup(id: string): void {
    const text = this.storage.getItem(charKey(id));
    if (text === null) return;
    if (this.put(checkSave(parse(text)) ? backupKey(id) : BROKEN_KEY, text)) this.backedUp.set(id, this.now());
  }

  /** 선택 화면에 보여 줄 정보 */
  list(): CharacterInfo[] {
    return this.ids.map((id) => {
      const found = this.read(id);
      const info: CharacterInfo = { id, name: '읽을 수 없는 기록', classId: null, level: 0, gold: 0, points: 0, originalLevel: this.originalLevel(id), zone: ZONES[0].id, stats: null, savedAt: 0, status: found.status };
      if (!('data' in found)) return info;
      const { data } = found;
      const player = new Player({ x: 0, y: 0 }, data.classId);
      restorePlayer(player, data);
      return {
        ...info, name: player.name, classId: data.classId, level: player.level, gold: player.gold, points: player.pointsLeft, stats: player.stats,
        zone: isZoneId(data.zone) ? data.zone : ZONES[0].id, savedAt: Number(data.savedAt) || 0,
      };
    });
  }

  private checkName(name: string, except?: string): 'name' | 'duplicate' | null {
    if (!NAME_RULE.test(name)) return 'name';
    return this.list().some((c) => c.id !== except && c.classId !== null && c.name === name) ? 'duplicate' : null;
  }

  create(name: string, classId: ClassId): CreateResult {
    const clean = name.trim();
    if (!isPlayable(classId)) return { ok: false, reason: 'class' };
    if (this.full) return { ok: false, reason: 'full' };
    const bad = this.checkName(clean);
    if (bad) return { ok: false, reason: bad };
    const { ids } = this;
    let id = `c${this.now().toString(36)}`;
    while (ids.includes(id)) id += 'x';
    const data = starterState(clean, classId);
    if (!this.write(id, data) || !this.writeIndex({ order: [...ids, id], last: id })) {
      this.discard(id);
      return { ok: false, reason: 'storage' };
    }
    return { ok: true, id };
  }

  rename(id: string, name: string): 'ok' | 'name' | 'duplicate' | 'storage' {
    const clean = name.trim();
    const bad = this.checkName(clean, id);
    if (bad) return bad;
    const found = this.read(id);
    return 'data' in found && this.write(id, { ...found.data, name: clean }) ? 'ok' : 'storage';
  }

  private discard(id: string): boolean {
    try {
      this.storage.removeItem(charKey(id));
      this.storage.removeItem(backupKey(id));
      return true;
    } catch {
      return false;
    }
  }

  /** 캐릭터와 그 바로 전 기록을 지운다. 되돌릴 수 없으므로 화면에서 먼저 확인을 받는다. */
  remove(id: string): boolean {
    const { importedAt } = this.index();
    if (!this.discard(id)) return false;
    try {
      for (let n = 1; this.storage.getItem(originalKey(id) + (n > 1 ? `~${n}` : '')) !== null; n++) this.storage.removeItem(originalKey(id) + (n > 1 ? `~${n}` : ''));
    } catch {
      // 원본이 남아도 캐릭터 목록에는 나타나지 않는다.
    }
    return this.writeIndex({ importedAt });
  }

  /** v0.7.1의 저장 기록을 첫 번째 캐릭터로 옮긴다. 한 번만 하며, 원본은 그대로 둔다. */
  importLegacy(): ImportResult {
    if (this.index().importedAt !== null || this.storage.getItem(LEGACY_KEY) === null) return 'none';
    return this.copyLegacy();
  }

  /** 옮긴 궁수를 지웠거나 읽을 수 없게 되었을 때 원본에서 되살릴 수 있는지 */
  get canRestoreLegacy(): boolean {
    if (this.index().importedAt === null || !checkSave(parse(this.storage.getItem(LEGACY_KEY) ?? ''))) return false;
    const { status } = this.read(LEGACY_ID);
    return status === 'broken' || (status === 'missing' && !this.full);
  }

  restoreLegacy(): ImportResult {
    return this.canRestoreLegacy ? this.copyLegacy() : 'none';
  }

  private copyLegacy(): ImportResult {
    const original = parse(this.storage.getItem(LEGACY_KEY)!);
    if (!checkSave(original)) return 'failed';
    const before = this.index();
    try {
      const data = upgrade(original);
      const taken = this.list().some((c) => c.id !== LEGACY_ID && c.name === data.name);
      if (taken) data.name = '옛궁수';
      // 캐릭터를 먼저 쓰고 목록은 나중에 쓴다. 사이에 멈추면 다음에 목록이 스스로 맞춘다.
      if (!this.write(LEGACY_ID, data)) throw new Error('쓰지 못함');
      const copied = this.read(LEGACY_ID);
      if (copied.status !== 'ok' || growth(copied.data) !== growth(data)) throw new Error('내용이 다름');
      if (!this.writeIndex({ order: [LEGACY_ID, ...before.order.filter((id) => id !== LEGACY_ID)], last: LEGACY_ID, importedAt: this.now() })) throw new Error('목록을 쓰지 못함');
      return growth(data) === written(data) ? 'done' : 'partial';
    } catch {
      // 옮기던 것을 거두어 다음에 처음부터 다시 옮길 수 있게 한다.
      this.discard(LEGACY_ID);
      return 'failed';
    }
  }
}

/** 지금 플레이하는 캐릭터 하나를 읽고 쓴다. */
export class SaveGame {
  /** 마지막 저장이 성공했는지 */
  ok = true;
  private last = '';

  constructor(
    private readonly world: World,
    readonly roster: Roster,
    readonly id: string,
  ) {}

  load(): 'loaded' | 'recovered' | 'broken' {
    const found = this.roster.read(this.id);
    if (!('data' in found) || !restore(this.world, found.data)) return 'broken';
    return found.status === 'ok' ? 'loaded' : 'recovered';
  }

  /** 지난번과 달라졌을 때만 쓴다. */
  save(): boolean {
    const data = snapshot(this.world);
    const text = JSON.stringify(data);
    if (text === this.last && this.ok) return true;
    this.ok = this.roster.write(this.id, data);
    if (this.ok) this.last = text;
    return this.ok;
  }
}
