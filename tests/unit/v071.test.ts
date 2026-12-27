import { describe, expect, it } from 'vitest';
import atlas from '../../src/assets/atlas.json';
import { currentEvent, type ExpEvent } from '../../src/data/events';
import { createZoneMap } from '../../src/data/gameMap';
import { EQUIP_SLOTS, ITEMS, itemDef } from '../../src/data/items';
import { earnedPoints, recommend } from '../../src/data/attributes';
import { fromOldLevel } from '../../src/data/levels';
import { MONSTERS, levelFactor, type MonsterType } from '../../src/data/monsters';
import { ZONES, levelGap, zoneAdvice, zoneDef, type ZoneId } from '../../src/data/zones';
import { Monster } from '../../src/monsters/Monster';
import { ADMIN_KEY } from '../../src/systems/AdminTools';
import { DEV_EXP_KEY, EVENT_KEY } from '../../src/systems/ExpRates';
import { Account, type Permission, type Role } from '../../src/systems/authority';
import { seededRandom } from '../../src/systems/math';
import { MemoryStorage, Roster, SaveGame } from '../../src/systems/roster';
import { convertLevel, restore, snapshot, type SaveStorage } from '../../src/systems/save';
import { World, type WorldEvent } from '../../src/systems/World';
import V07_SAVE from '../fixtures/save-0.7.0.json';

const IDLE = { move: { x: 0, y: 0 }, attack: false, skill: false };
const DT = 1 / 30;
const ADMIN: Permission[] = ['expMultiplier', 'expEvent'];
const DEV: Permission[] = ['devShop', 'testExp'];
const IDS = ZONES.map((z) => z.id);
const DOUBLE: ExpEvent = { name: '시험', rate: 2 };
type Memory = SaveStorage & { data: Record<string, string> };
const saveOf = (w: World, storage: MemoryStorage) => new SaveGame(w, new Roster(storage), 'c1');
const memory = (data: Record<string, string> = {}): Memory => ({ data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) });
/** level은 옛 레벨(1~100)로 적는다. 게임에는 새 레벨로 바꿔 넣는다 */
function world({ can = [] as Permission[], storage = memory() as SaveStorage, events = [] as ExpEvent[], zone = 'forest' as ZoneId, level = 1, now = Date.now, seed = 1 } = {}): World {
  const w = new World(createZoneMap(zone), seededRandom(seed), now, { authority: { can: (p) => can.includes(p) }, storage, expEvents: events });
  w.player.level = fromOldLevel(level);
  w.player.refreshStats();
  w.player.hp = w.player.maxHp;
  return w;
}
/** 몬스터 하나를 쓰러뜨려 실제로 얻은 경험치 */
function earn(w: World, type: MonsterType): { gained: number; shown: number } {
  w.player.level = 990;
  w.player.exp = 0;
  w.player.refreshStats();
  const m = new Monster(type, { x: w.player.pos.x + 1, y: w.player.pos.y });
  w.monsters = [m];
  w.drops = [];
  m.takeDamage(1e9, { x: 0, y: 0 }, w.map.collision);
  (w as unknown as { onMonsterDeath(m: Monster): void }).onMonsterDeath(m);
  w.monsters = [];
  let shown = 0;
  for (let i = 0; i < 60; i++) {
    w.update(DT, IDLE);
    for (const e of w.drainEvents()) if (e.type === 'pickup' && e.kind === 'exp') shown += e.amount;
  }
  return { gained: w.player.exp, shown };
}
const byRank = (rank: string) => (Object.keys(MONSTERS) as MonsterType[]).find((t) => MONSTERS[t].rank === rank)!;

describe('경험치 배율', () => {
  it('일반 계정은 1배이고, 이벤트가 있으면 그 배율이다', () => {
    expect(world().expRates.final).toBe(1);
    const w = world({ events: [DOUBLE] });
    expect([w.expRates.base, w.expRates.event, w.expRates.dev, w.expRates.final]).toEqual([1, 2, 1, 2]);
  });

  it('개발자 10배는 10배, 이벤트 2배와 함께면 20배다', () => {
    const w = world({ can: DEV });
    expect(w.expRates.setDev(10)).toBe(true);
    expect(w.expRates.final).toBe(10);
    const both = world({ can: DEV, events: [DOUBLE] });
    both.expRates.setDev(10);
    expect(both.expRates.final).toBe(20);
  });

  it('관리자의 기본 배율과 이벤트 배율은 따로 정하고 곱한다. 개발자 배율은 기본 배율을 대신할 뿐 겹쳐 곱하지 않는다', () => {
    const w = world({ can: [...ADMIN, ...DEV] });
    expect(w.admin.setExpRate(5)).toBe(true);
    for (const rate of [1, 2, 3, 5]) {
      expect(w.expRates.setEvent(rate)).toBe(true);
      expect(w.expRates.final).toBe(5 * rate);
    }
    w.expRates.setDev(100);
    expect(w.expRates.final).toBe(500);
    w.expRates.setDev(1);
    expect(w.expRates.final).toBe(25);
    for (const bad of [0, 4, 10, -1, NaN]) expect(w.expRates.setEvent(bad)).toBe(false);
    for (const bad of [0, 2, 1000, NaN]) expect(w.expRates.setDev(bad)).toBe(false);
  });

  it('권한이 없으면 고를 수도 없고, 저장소에 적어 넣어도 1배다', () => {
    const forged = () => memory({ [ADMIN_KEY]: '{"expRate":100}', [EVENT_KEY]: '{"rate":5}', [DEV_EXP_KEY]: '{"rate":100}' });
    const guest = world({ storage: forged() });
    expect(guest.expRates.final).toBe(1);
    expect([guest.expRates.setDev(10), guest.expRates.setEvent(2), guest.admin.setExpRate(5)]).toEqual([false, false, false]);
    // 관리자는 개발자 배율을, 개발자는 관리자의 배율을 쓸 수 없다.
    expect(world({ storage: forged(), can: ADMIN }).expRates.final).toBe(500);
    expect(world({ storage: forged(), can: DEV }).expRates.final).toBe(100);
    for (const text of ['null', '{', '{"rate":7}', '{"rate":"100"}']) expect(world({ can: [...ADMIN, ...DEV], storage: memory({ [EVENT_KEY]: text, [DEV_EXP_KEY]: text }) }).expRates.final).toBe(1);
  });

  it('권한은 인증한 역할에서만 나오고, 로그아웃하면 바로 1배로 돌아간다', async () => {
    const provider = { verify: async (code: string): Promise<Role | null> => (code === 'ADMINCODE' ? 'admin' : code === 'DEVELCODE' ? 'developer' : null) };
    const storage = memory();
    const account = new Account(provider, storage);
    const w = new World(createZoneMap('forest'), Math.random, Date.now, { authority: account, storage });
    expect(w.expRates.canTest).toBe(false);
    await account.signIn('DEVELCODE');
    expect([w.expRates.canTest, w.expRates.canSetEvent, w.admin.available]).toEqual([true, false, false]);
    expect(w.expRates.setDev(10)).toBe(true);
    expect(w.expRates.final).toBe(10);
    account.signOut();
    expect(w.expRates.final).toBe(1);
  });

  it.each(['normal', 'midboss', 'boss'])('%s 몬스터의 경험치에 최종 배율이 한 번만 곱해진다', (rank) => {
    const type = byRank(rank);
    const { gained: base } = earn(world(), type);
    expect(base).toBeGreaterThan(0);
    expect(earn(world({ events: [DOUBLE] }), type)).toEqual({ gained: base * 2, shown: base * 2 });
    const w = world({ can: DEV, events: [DOUBLE] });
    w.expRates.setDev(10);
    expect(earn(w, type)).toEqual({ gained: base * 20, shown: base * 20 });
  });

  it('사냥터를 옮기며 챙긴 경험치에도 같은 배율이 한 번 곱해진다', () => {
    const w = world({ events: [DOUBLE], level: 30 });
    (w as unknown as { drops: unknown[]; makeDrop(k: string, n: number, m: Monster): unknown }).drops.push((w as unknown as { makeDrop(k: string, n: number, m: Monster): unknown }).makeDrop('exp', 100, new Monster('rabbit', { ...w.player.pos })));
    w.travel('field');
    expect(w.player.exp).toBe(200);
  });

  it('배율은 서로 다른 칸에 저장되어 다시 시작해도 남고, 진행 기록에는 섞이지 않는다', () => {
    const storage = memory();
    const w = world({ can: [...ADMIN, ...DEV], storage });
    w.admin.setExpRate(5);
    w.expRates.setEvent(3);
    w.expRates.setDev(10);
    expect([ADMIN_KEY, EVENT_KEY, DEV_EXP_KEY].map((k) => JSON.parse(storage.data[k]))).toEqual([{ expRate: 5 }, { rate: 3 }, { rate: 10 }]);
    expect(world({ can: [...ADMIN, ...DEV], storage }).expRates).toMatchObject({ base: 5, event: 3, dev: 10, final: 30 });
    expect(JSON.stringify(snapshot(w))).not.toMatch(/rate|event/i);
  });

  it('이벤트는 정한 기간에만 열리고, 겹치면 가장 높은 하나만 쓴다', () => {
    const at = (s: string) => Date.parse(s);
    const list: ExpEvent[] = [
      { name: '설맞이', rate: 2, start: '2027-02-06T00:00:00+09:00', end: '2027-02-09T00:00:00+09:00' },
      { name: '하루', rate: 5, start: '2027-02-07T00:00:00+09:00', end: '2027-02-08T00:00:00+09:00' },
    ];
    expect(currentEvent(at('2027-02-05T23:59:59+09:00'), list)).toBeNull();
    expect(currentEvent(at('2027-02-06T00:00:00+09:00'), list)?.name).toBe('설맞이');
    expect(currentEvent(at('2027-02-07T12:00:00+09:00'), list)?.rate).toBe(5);
    expect(currentEvent(at('2027-02-09T00:00:00+09:00'), list)).toBeNull();
    let clock = at('2027-02-06T12:00:00+09:00');
    const w = world({ events: list, now: () => clock });
    expect(w.expRates.final).toBe(2);
    clock = at('2027-03-01T00:00:00+09:00');
    expect(w.expRates.final).toBe(1);
  });
});

describe('사냥터 입장', () => {
  it('레벨 1도 모든 사냥터에 들어가고, 높은 레벨도 처음 사냥터로 돌아간다', () => {
    const w = world({ level: 1 });
    for (const id of [...IDS.slice(1), 'forest' as const]) {
      expect(w.canTravel(id)).toBe('ok');
      expect(w.travel(id)).toBe('ok');
      expect(w.zone?.id).toBe(id);
    }
    const old = world({ level: 100, zone: 'hellgate' });
    expect(old.travel('forest')).toBe('ok');
    expect(world({ level: 25 }).travel('blackwood')).toBe('ok');
  });

  it('추천 레벨을 벗어나면 안내하고, 알맞으면 안내하지 않는다', () => {
    expect(levelGap(zoneDef('blackwood'), 241)).toBe(-60);
    expect(zoneAdvice(zoneDef('blackwood'), 241)).toMatchObject({ danger: true, text: expect.stringContaining('주의') });
    expect(zoneAdvice(zoneDef('hellgate'), 1)!.text).not.toBe(zoneAdvice(zoneDef('blackwood'), 241)!.text);
    expect(zoneAdvice(zoneDef('forest'), 600)).toMatchObject({ danger: false });
    for (const z of ZONES) for (const l of z.level) expect(zoneAdvice(z, l)).toBeNull();
  });

  it('저레벨이 들어간 사냥터도 그대로 저장된다', () => {
    const storage = new MemoryStorage();
    const w = world({ level: 3 });
    w.travel('hellgate');
    saveOf(w, storage).save();
    const b = world();
    expect(saveOf(b, storage).load()).toBe('loaded');
    expect([b.zone?.id, b.player.level, b.previousZone]).toEqual(['hellgate', 21, 'forest']);
  });
});

describe('레벨 차이와 전투', () => {
  /** 자동사냥으로 seconds 동안 싸운 결과 */
  function hunt(zone: ZoneId, level: number, seconds: number, gear: string[] = [], seed = 3): { kills: number; deaths: number; retreats: number; events: WorldEvent[] } {
    const w = world({ zone: 'forest', level, seed });
    for (const id of gear) {
      w.player.inventory.add(id, 1);
      const got = w.player.inventory.items.find((i) => i.itemId === id)!;
      expect(itemDef(id).level, id).toBeLessThanOrEqual(fromOldLevel(level));
      w.player.inventory.equip(got.uid);
    }
    for (const [i, id] of (['heavyShot', 'volley'] as const).entries()) {
      w.player.skills.learn(id);
      w.player.skills.equip(id, i);
      w.player.skills.states[id].mastery = gear.length ? 60 : 0;
    }
    w.player.refreshStats();
    w.player.hp = w.player.maxHp;
    w.toggleAutoHunt();
    if (zone !== 'forest') expect(w.travel(zone)).toBe('ok');
    const out = { kills: 0, deaths: 0, retreats: 0, events: [] as WorldEvent[] };
    let was = w.autoHunt.state;
    for (let t = 0; t < seconds; t += DT) {
      w.player.level = fromOldLevel(level);
      w.update(DT, IDLE);
      if (w.autoHunt.state === 'retreat' && was !== 'retreat') out.retreats++;
      was = w.autoHunt.state;
      for (const e of w.drainEvents()) {
        if (e.type === 'monsterDeath') out.kills++;
        if (e.type === 'playerDeath') out.deaths++;
      }
      if (!w.player.alive) {
        w.revivePlayer();
        if (!w.autoHunt.enabled) w.toggleAutoHunt();
      }
    }
    return out;
  }
  /** 그 레벨에 낄 수 있는 것 가운데 가장 좋은 grade 등급 장비 한 벌 */
  const set = (level: number, grade: string) => ['weapon', 'quiver', 'helmet', 'armor', 'gloves', 'shoes', 'necklace', 'ring'].map((s) => [...ITEMS.values()].filter((i) => i.type === 'equipment' && i.slot === s && i.grade === grade && i.level <= fromOldLevel(level)).sort((a, b) => b.level - a.level)[0]?.id).filter((id) => id !== undefined);

  it('옮겨 간 뒤에도 자동사냥이 이어져 상위 사냥터의 몬스터를 잡고, 장비가 좋을수록 더 잘 싸운다', () => {
    const geared = hunt('blackwood', 25, 180, set(25, 'hero'));
    const bare = hunt('blackwood', 25, 180);
    expect(geared.kills).toBeGreaterThan(15);
    expect(geared.kills).toBeGreaterThan(bare.kills * 1.5);
    expect(geared.deaths).toBeLessThanOrEqual(bare.deaths);
  });

  it('레벨이 크게 모자라면 위험하지만, 어떤 적에게도 피해는 들어간다', () => {
    const low = hunt('hellgate', 1, 60);
    expect(low.deaths).toBeGreaterThan(2);
    for (const type of Object.keys(MONSTERS) as MonsterType[]) {
      const w = world({ level: 1 });
      const m = new Monster(type, { x: w.player.pos.x + 2, y: w.player.pos.y });
      const before = m.hp;
      (w as unknown as { damageMonster(m: Monster, a: number, d: { x: number; y: number }, s: string): void }).damageMonster(m, w.player.stats.attack, { x: 1, y: 0 }, 'basic');
      expect(m.hp, type).toBeLessThan(before);
    }
    expect(levelFactor(1, 1000)).toEqual({ dealt: 0.3, taken: 1.6, exp: 1 });
  });

  it('높은 레벨은 낮은 사냥터를 쉽게 정리하지만 경험치는 줄어든다', () => {
    const easy = hunt('forest', 60, 60);
    expect(easy.deaths).toBe(0);
    expect(easy.kills).toBeGreaterThan(15);
    expect(levelFactor(600, 50).exp).toBeLessThan(0.2);
  });

  it('레벨이 모자란 사냥터에서도 보스 앞에서 HP가 줄면 물러난다', () => {
    const w = world({ level: 25, seed: 6 });
    w.travel('blackwood');
    w.monsters = [];
    w.toggleAutoHunt();
    expect(w.summonBoss(zoneDef('blackwood').midBoss.type)).toBe(true);
    let retreated = false;
    for (let t = 0; t < 40 && !retreated; t += DT) {
      if (!w.player.alive) break;
      w.player.hp = Math.min(w.player.hp, w.player.maxHp * 0.28);
      w.update(DT, IDLE);
      retreated ||= w.autoHunt.state === 'retreat';
    }
    expect(retreated).toBe(true);
  });

  it('보스는 레벨이 모자라도 장비로 맞설 만하면 나타나고, 맨몸이면 나타나지 않는다', () => {
    const roll = (level: number, gear: string[]) => {
      const w = world({ zone: 'valley', level });
      for (const id of gear) {
        w.player.inventory.add(id, 1);
        w.player.inventory.equip(w.player.inventory.items.find((i) => i.itemId === id)!.uid);
      }
      w.player.attributes = recommend('archer', earnedPoints(w.player.level));
      w.player.refreshStats();
      const m = new Monster('fox', { ...w.player.pos });
      return Array.from({ length: 3000 }, () => w.bosses!.onKill(m, fromOldLevel(level), w.player.stats)).some(Boolean);
    };
    expect(roll(20, [])).toBe(false);
    expect(roll(24, set(24, 'legend'))).toBe(true);
    expect(roll(40, [])).toBe(true);
  });
});

describe('저장 호환과 그림', () => {
  it('0.7.0의 기록을 잃는 것 없이 이어 받는다', () => {
    const w = world();
    expect(restore(w, structuredClone(V07_SAVE))).toBe(true);
    const old = V07_SAVE as unknown as Record<string, unknown> & { inventory: unknown[]; equipped: Record<string, { itemId: string } | null>; unlocked: string[] };
    const now = JSON.parse(JSON.stringify(snapshot(w))) as Record<string, unknown> & { inventory: unknown[]; equipped: Record<string, { itemId: string } | null>; unlocked: string[] };
    expect(now).toMatchObject({ version: 5, classId: 'archer' });
    expect(now).toMatchObject(convertLevel(old.level, old.exp));
    for (const key of ['gold', 'inventory', 'skills', 'slots', 'passiveSlots', 'zone', 'previousZone', 'progress', 'auto', 'shop']) expect(now[key], key).toEqual(old[key]);
    for (const slot of EQUIP_SLOTS) expect(now.equipped[slot]).toEqual(old.equipped[slot]);
    for (const id of old.unlocked) expect(now.unlocked).toContain(id);
    expect(w.expRates.final).toBe(1);
  });

  it('새로 그린 몬스터도 다섯 방향, 서른두 칸이 모두 채워져 있다', () => {
    const sheets = atlas.sheets as unknown as Record<string, { frames: number[] }>;
    for (const t of ['rabbit', 'boar', 'tigerling', 'bandit', 'wraith']) {
      const { frames } = sheets[t];
      expect(frames.length, t).toBe(160 * 6);
      for (let i = 0; i < 160; i++) {
        // 스킬 칸(18~23)은 쓰지 않으므로 비어 있어도 된다.
        const slot = i % 32, [w, h] = [frames[i * 6 + 2], frames[i * 6 + 3]];
        if (slot < 18 || slot > 23) expect(w * h, `${t} ${i}`).toBeGreaterThan(200);
      }
    }
  });
});
