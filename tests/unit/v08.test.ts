import { describe, expect, it } from 'vitest';
import { SLOTS } from '../../src/assets/sheetLayout';
import { STRIDE, gaitPose, turnToward, type Gait } from '../../src/characters/gait';
import { Player } from '../../src/characters/Player';
import { inArc } from '../../src/combat/Melee';
import { CLASS_IDS, CLASSES, attackReach, classDef, isPlayable, type ClassId } from '../../src/data/classes';
import { createZoneMap } from '../../src/data/gameMap';
import { BAG_SIZE, ITEMS, classOnly, itemDef, itemFor, usableBy, type EquipmentItem } from '../../src/data/items';
import { rollLoot } from '../../src/data/loot';
import { fromOldLevel } from '../../src/data/levels';
import { MONSTERS, type MonsterType } from '../../src/data/monsters';
import { PLAYER } from '../../src/data/player';
import { POTION_COOLDOWN, POTION_LOW } from '../../src/data/potions';
import { fixedGoods, randomPool } from '../../src/data/shop';
import { SKILLS, skillsOf, type SkillId } from '../../src/data/skills';
import type { ZoneId } from '../../src/data/zones';
import { useItem } from '../../src/systems/actions';
import { screenInputToGround8, type Dir8 } from '../../src/systems/iso';
import { LEGACY_ID, LEGACY_KEY, MAX_CHARACTERS, MemoryStorage, ROSTER_KEY, Roster, SaveGame, backupKey, charKey } from '../../src/systems/roster';
import { convertLevel, snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';
import ARCHER_090 from '../fixtures/archer-0.9.0.json';
import SAVE_071 from '../fixtures/save-0.7.1.json';
import { ARCHER_SCENES, seeded, traceArcher } from '../helpers/archerTrace';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const legacyText = JSON.stringify(SAVE_071);
const withLegacy = () => new MemoryStorage({ [LEGACY_KEY]: legacyText });

function worldOf(classId: ClassId, zone: ZoneId = 'forest', seed = 1): World {
  return new World(createZoneMap(zone), seeded(seed), () => 1.7e12, { classId });
}
function enter(roster: Roster, id: string): { world: World; save: SaveGame } {
  const found = roster.read(id);
  if (!('data' in found)) throw new Error(found.status);
  const world = worldOf(found.data.classId);
  const save = new SaveGame(world, roster, id);
  expect(save.load()).toBe('loaded');
  return { world, save };
}
function make(roster: Roster, name: string, classId: ClassId): string {
  const made = roster.create(name, classId);
  if (!made.ok) throw new Error(made.reason);
  return made.id;
}
function run(w: World, sec: number, intent: PlayerIntent = IDLE): WorldEvent[] {
  const out: WorldEvent[] = [];
  for (let t = 0; t < sec; t += 1 / 60) {
    w.update(1 / 60, intent);
    out.push(...w.drainEvents());
  }
  return out;
}
/** 플레이어의 앞쪽(지면 x축)에 꼼짝하지 않는 적을 세운다 */
function dummies(w: World, at: [number, number][]): World['monsters'] {
  const { player } = w;
  w.monsters.splice(at.length);
  at.forEach(([x, y], i) => {
    const m = w.monsters[i];
    m.pos = { x: player.pos.x + x, y: player.pos.y + y };
    m.hp = 1e7;
    m.update = () => undefined;
  });
  player.facing = { x: 1, y: 0 };
  player.stats.accuracy = 5;
  player.stats.critChance = 0;
  return w.monsters;
}
const dealt = (events: WorldEvent[]) => events.flatMap((e) => (e.type === 'damage' && e.target === 'monster' ? [e.amount] : []));

describe('궁수 회귀', () => {
  for (const [i, scene] of ARCHER_SCENES.entries()) {
    it(`0.9.0의 기준 기록과 전투 결과가 완전히 같다: ${scene.name}`, () => {
      expect(JSON.parse(JSON.stringify(traceArcher(scene)))).toEqual(ARCHER_090[i]);
    });
  }

  it('화살, 관통, 능력치의 수치가 그대로다', () => {
    const archer = classDef('archer');
    expect(archer.attack).toEqual({ kind: 'shot', range: PLAYER.attackRange, cooldown: PLAYER.attackCooldown, speed: PLAYER.arrowSpeed, radius: PLAYER.arrowRadius });
    expect(archer.basicSkill).toMatchObject({ name: '관통', mpCost: 12, cooldown: 4, damageRate: 2.2, range: 9 });
  });
});

describe('0.7.1 저장 이전', () => {
  it('첫 번째 캐릭터(궁수)로 옮기며 성장과 소지품을 하나도 잃지 않는다', () => {
    // 장착한 장비의 요구 레벨을 모두 채운 기록
    const old = { ...SAVE_071, level: 72 };
    const roster = new Roster(new MemoryStorage({ [LEGACY_KEY]: JSON.stringify(old) }));
    expect(roster.importLegacy()).toBe('done');
    expect(roster.ids).toEqual([LEGACY_ID]);
    expect(roster.last).toBe(LEGACY_ID);
    expect(roster.list()[0]).toMatchObject({ classId: 'archer', name: '궁수', level: convertLevel(72, SAVE_071.exp).level, gold: 7654321, zone: 'graves', status: 'ok' });
    const { world } = enter(roster, LEGACY_ID);
    const now = JSON.parse(JSON.stringify(snapshot(world)));
    expect(now).toMatchObject(convertLevel(72, SAVE_071.exp));
    for (const key of ['gold', 'equipped', 'skills', 'slots', 'passiveSlots', 'zone', 'previousZone', 'progress', 'auto', 'shop'] as const) expect(now[key], key).toEqual(old[key]);
    for (const id of SAVE_071.unlocked) expect(now.unlocked).toContain(id);
    // 99개씩 나뉘어 있던 것은 한 칸에 모이지만 수량은 같다.
    const total = (items: { itemId: string; count: number }[]) => items.reduce<Record<string, number>>((n, i) => ({ ...n, [i.itemId]: (n[i.itemId] ?? 0) + i.count }), {});
    expect(total(now.inventory)).toEqual(total(SAVE_071.inventory));
    expect(now.inventory.length).toBeLessThanOrEqual(SAVE_071.inventory.length);
    // 새로 생긴 자동 물약은 꺼진 채로 시작한다.
    expect(now.potions).toEqual({ hp: { on: false, item: 'hpPotion' }, mp: { on: false, item: 'mpPotion' } });
  });

  it('요구 레벨보다 높은 장비를 끼고 있었다면 0.7.1과 같이 가방으로 옮기며, 잃지 않는다', () => {
    const roster = new Roster(withLegacy());
    expect(roster.importLegacy()).toBe('done');
    const { inventory } = enter(roster, LEGACY_ID).world.player;
    const before = [...SAVE_071.inventory, ...Object.values(SAVE_071.equipped)].map((i) => i!.itemId);
    for (const id of new Set(before)) {
      const worn = Object.values(inventory.equipped).filter((i) => i?.itemId === id).length;
      const had = [...SAVE_071.inventory, ...Object.values(SAVE_071.equipped)].reduce((n, i) => n + (i!.itemId === id ? i!.count : 0), 0);
      expect(inventory.countOf(id) + worn, id).toBe(had);
    }
  });

  it('원본은 한 글자도 바뀌지 않고, 두 번 실행해도 늘어나거나 덮어쓰지 않는다', () => {
    const storage = withLegacy();
    new Roster(storage).importLegacy();
    const { world, save } = enter(new Roster(storage), LEGACY_ID);
    world.player.gold += 1000;
    expect(save.save()).toBe(true);
    for (let i = 0; i < 3; i++) expect(new Roster(storage).importLegacy()).toBe('none');
    const again = new Roster(storage);
    expect(again.ids).toEqual([LEGACY_ID]);
    expect(again.list()[0].gold).toBe(7654321 + 1000);
    expect(storage.getItem(LEGACY_KEY)).toBe(legacyText);
  });

  it('쓰다가 실패하면 흔적을 거두고, 다음에 다시 옮길 수 있다', () => {
    for (const failing of [charKey(LEGACY_ID), ROSTER_KEY]) {
      const storage = withLegacy();
      const write = storage.setItem.bind(storage);
      storage.setItem = (k, v) => {
        if (k === failing) throw new Error('용량 초과');
        write(k, v);
      };
      expect(new Roster(storage).importLegacy()).toBe('failed');
      expect(storage.getItem(LEGACY_KEY)).toBe(legacyText);
      expect(storage.getItem(charKey(LEGACY_ID))).toBeNull();
      storage.setItem = write;
      const roster = new Roster(storage);
      expect(roster.importLegacy()).toBe('done');
      expect(roster.list()[0].level).toBe(662);
    }
  });

  it('쓴 내용이 중간에 잘려도 성공으로 여기지 않는다', () => {
    const storage = withLegacy();
    const write = storage.setItem.bind(storage);
    storage.setItem = (k, v) => write(k, k === charKey(LEGACY_ID) ? v.slice(0, 200) : v);
    expect(new Roster(storage).importLegacy()).toBe('failed');
    expect(storage.getItem(LEGACY_KEY)).toBe(legacyText);
  });

  it('상한 원본은 옮기지 않고 그대로 둔다', () => {
    const storage = new MemoryStorage({ [LEGACY_KEY]: '{"level":' });
    const roster = new Roster(storage);
    expect(roster.importLegacy()).toBe('failed');
    expect(roster.ids).toEqual([]);
    expect(storage.getItem(LEGACY_KEY)).toBe('{"level":');
    expect(roster.create('새출발', 'archer').ok).toBe(true);
  });

  it('모르는 아이템이 있으면 일부만 옮겼다고 알린다', () => {
    const odd = { ...SAVE_071, inventory: [...SAVE_071.inventory, { itemId: '없는물건', count: 3, enhancementLevel: 0 }] };
    expect(new Roster(new MemoryStorage({ [LEGACY_KEY]: JSON.stringify(odd) })).importLegacy()).toBe('partial');
  });

  it('옮긴 궁수를 지워도 원본에서 되살릴 수 있고, 저절로 되살아나지는 않는다', () => {
    const storage = withLegacy();
    const roster = new Roster(storage);
    roster.importLegacy();
    expect(roster.canRestoreLegacy).toBe(false);
    roster.remove(LEGACY_ID);
    expect(new Roster(storage).importLegacy()).toBe('none');
    expect(roster.ids).toEqual([]);
    expect(roster.canRestoreLegacy).toBe(true);
    expect(roster.restoreLegacy()).toBe('done');
    expect(roster.list()[0]).toMatchObject({ level: 662, gold: 7654321 });
  });

  it('목록이 상해도 캐릭터 기록에서 목록을 되찾는다', () => {
    const storage = withLegacy();
    const roster = new Roster(storage);
    roster.importLegacy();
    const id = make(roster, '검객하나', 'swordsman');
    storage.setItem(ROSTER_KEY, '{망가짐');
    const again = new Roster(storage);
    expect(new Set(again.ids)).toEqual(new Set([LEGACY_ID, id]));
    expect(again.importLegacy()).toBe('none');
  });
});

describe('복수 캐릭터', () => {
  it('다섯까지 만들 수 있고, 지우면 자리가 난다', () => {
    let clock = 1;
    const roster = new Roster(new MemoryStorage(), () => clock++);
    const ids = Array.from({ length: MAX_CHARACTERS }, (_, i) => make(roster, `용사${i}`, i % 2 ? 'swordsman' : 'archer'));
    expect(MAX_CHARACTERS).toBe(5);
    expect(new Set(ids).size).toBe(5);
    expect(roster.create('여섯째', 'archer')).toEqual({ ok: false, reason: 'full' });
    expect(roster.remove(ids[2])).toBe(true);
    expect(roster.ids).toEqual(ids.filter((_, i) => i !== 2));
    expect(roster.storage.getItem(charKey(ids[2]))).toBeNull();
    expect(roster.storage.getItem(backupKey(ids[2]))).toBeNull();
    expect(roster.read(ids[2])).toEqual({ status: 'missing' });
    expect(roster.create('여섯째', 'archer').ok).toBe(true);
    expect(roster.list().map((c) => c.name)).toEqual(['용사0', '용사1', '용사3', '용사4', '여섯째']);
  });

  it('마지막 캐릭터를 지우면 최근 캐릭터도 비운다', () => {
    const roster = new Roster(new MemoryStorage());
    const id = make(roster, '혼자', 'archer');
    expect(roster.last).toBe(id);
    roster.remove(id);
    expect(roster.last).toBeNull();
  });

  it('이름과 직업을 가린다', () => {
    const roster = new Roster(new MemoryStorage());
    for (const name of ['', '가', '열한글자나되는긴이름임', '빈 칸', '<b>굵게', 'a!']) expect(roster.create(name, 'archer')).toEqual({ ok: false, reason: 'name' });
    for (const id of ['taoist', 'monk', 'fighter'] as const) expect(roster.create('아직', id)).toEqual({ ok: false, reason: 'class' });
    const id = make(roster, '홍길동', 'archer');
    expect(roster.create('홍길동', 'swordsman')).toEqual({ ok: false, reason: 'duplicate' });
    make(roster, '임꺽정', 'swordsman');
    expect(roster.rename(id, '임꺽정')).toBe('duplicate');
    expect(roster.rename(id, '홍길동2')).toBe('ok');
    expect(roster.list()[0].name).toBe('홍길동2');
  });

  it('궁수와 검객을 오가도 가방, 골드, 무공, 숙련도, 사냥터, 설정이 섞이지 않는다', () => {
    const storage = withLegacy();
    const roster = new Roster(storage);
    roster.importLegacy();
    const swordId = make(roster, '검객하나', 'swordsman');

    const sword = enter(roster, swordId);
    const p = sword.world.player;
    p.level = 22;
    p.exp = 77;
    p.gold = 5;
    p.inventory.add('hide', 9999);
    p.skills.learn('flash');
    p.skills.equip('flash', 0);
    p.skills.states.flash.mastery = 12.5;
    expect(sword.world.travel('field')).toBe('ok');
    sword.world.autoHunt.config.huntingRadius = 50;
    sword.world.potions.toggle('hp');
    expect(sword.world.potions.choose('hp', 'hpPotion2')).toBe(true);
    expect(sword.save.save()).toBe(true);

    const before = snapshot(enter(roster, LEGACY_ID).world);
    const archer = enter(new Roster(storage), LEGACY_ID);
    expect(archer.world.player.classId).toBe('archer');
    expect(archer.world.zone!.id).toBe('graves');
    expect(archer.world.player.gold).toBe(7654321);
    expect(archer.world.potions.config.hp).toEqual({ on: false, item: 'hpPotion' });
    archer.world.player.gold -= 21;
    archer.world.player.inventory.add('feather', 3);
    archer.save.save();

    // 게임을 껐다 켠 것처럼 저장소만 남기고 다시 읽는다.
    const back = enter(new Roster(storage), swordId).world;
    expect(back.player).toMatchObject({ classId: 'swordsman', name: '검객하나', level: 22, exp: 77, gold: 5 });
    expect(back.player.inventory.countOf('hide')).toBe(9999);
    expect(back.player.inventory.countOf('feather')).toBe(0);
    expect(back.player.skills.states.flash).toMatchObject({ isLearned: true, mastery: 12.5 });
    expect(back.player.skills.slots).toEqual(['flash', null, null]);
    expect(back.zone!.id).toBe('field');
    expect(back.autoHunt.config.huntingRadius).toBe(50);
    expect(back.potions.config).toEqual({ hp: { on: true, item: 'hpPotion2' }, mp: { on: false, item: 'mpPotion' } });
    const again = enter(new Roster(storage), LEGACY_ID).world;
    expect(again.player.gold).toBe(7654300);
    expect(again.player.inventory.countOf('feather')).toBe(archer.world.player.inventory.countOf('feather'));
    expect({ ...snapshot(again), gold: 0, inventory: 0 }).toEqual({ ...before, gold: 0, inventory: 0 });
    expect(new Roster(storage).list().map((c) => [c.name, c.level])).toEqual([['궁수', 662], ['검객하나', 22]]);
  });

  it('다른 직업의 기록은 덮어 읽지 않는다', () => {
    const roster = new Roster(new MemoryStorage());
    const id = make(roster, '검객하나', 'swordsman');
    expect(new SaveGame(worldOf('archer'), roster, id).load()).toBe('broken');
  });

  it('기록이 상하면 바로 전 기록으로 되살린다', () => {
    let clock = 1e9;
    const storage = new MemoryStorage();
    const roster = new Roster(storage, () => clock);
    const id = make(roster, '되살림', 'archer');
    const { world, save } = enter(roster, id);
    world.player.gold = 100;
    save.save();
    clock += 10 * 60 * 1000;
    world.player.gold = 200;
    save.save();
    storage.setItem(charKey(id), storage.getItem(charKey(id))!.slice(0, 80));
    const found = roster.read(id);
    expect(found).toMatchObject({ status: 'recovered', data: { gold: 100 } });
    const again = worldOf('archer');
    expect(new SaveGame(again, roster, id).load()).toBe('recovered');
    expect(again.player.gold).toBe(100);
  });

  it('더 새로운 버전의 기록은 건드리지 않는다', () => {
    const text = JSON.stringify({ version: 99, level: 5, classId: 'archer' });
    const storage = new MemoryStorage({ [charKey('c9')]: text });
    const roster = new Roster(storage);
    expect(roster.list()[0]).toMatchObject({ status: 'newer', classId: null });
    expect(storage.getItem(charKey('c9'))).toBe(text);
  });

  it('저장에 실패하면 이전 기록이 남고, 실패를 알린다', () => {
    const storage = new MemoryStorage();
    const roster = new Roster(storage);
    const id = make(roster, '용량초과', 'archer');
    const { world, save } = enter(roster, id);
    const before = storage.getItem(charKey(id));
    const write = storage.setItem.bind(storage);
    storage.setItem = () => { throw new Error('용량 초과'); };
    world.player.gold = 9;
    expect(save.save()).toBe(false);
    expect(storage.getItem(charKey(id))).toBe(before);
    storage.setItem = write;
    expect(save.save()).toBe(true);
    expect(roster.list()[0].gold).toBe(9);
  });
});

describe('직업 데이터', () => {
  it('다섯 직업 가운데 궁수와 검객만 플레이할 수 있다', () => {
    expect(CLASS_IDS.map((id) => CLASSES[id].name)).toEqual(['궁수', '검객', '도사', '승려', '격투가']);
    expect(CLASS_IDS.filter(isPlayable)).toEqual(['archer', 'swordsman']);
    for (const id of ['taoist', 'monk', 'fighter'] as const) expect(() => classDef(id)).toThrow();
  });

  it('검객은 궁수보다 짧게 닿고, 더 튼튼하고, 한 번의 피해가 크다', () => {
    const [archer, sword] = [classDef('archer'), classDef('swordsman')];
    expect(attackReach(sword, 0.4)).toBeLessThan(attackReach(archer, 0.4) / 2);
    for (const level of [1, 291, 991]) {
      const [a, s] = [archer.stats(level), sword.stats(level)];
      expect(s.maxHp).toBeGreaterThan(a.maxHp * 1.2);
      expect(s.defense).toBeGreaterThan(a.defense);
      expect(s.attack).toBeGreaterThan(a.attack);
    }
  });

  it('무기는 직업마다 따로이고 방어구와 장신구는 함께 쓴다', () => {
    const gear = [...ITEMS.values()].filter((i): i is EquipmentItem => i.type === 'equipment');
    for (const def of gear) {
      const own = def.slot === 'weapon' || def.slot === 'quiver';
      expect(usableBy(def, 'archer') && usableBy(def, 'swordsman'), def.id).toBe(!own);
      expect(usableBy(def, 'archer') || usableBy(def, 'swordsman'), def.id).toBe(true);
      expect(classOnly(def) === null).toBe(!own);
      // 활마다 같은 등급, 같은 레벨의 검이 짝지어 있다.
      if (own && usableBy(def, 'archer')) expect(itemDef(itemFor(def.id, 'swordsman')), def.id).toMatchObject({ grade: def.grade, level: def.level, slot: def.slot });
    }
    const w = worldOf('swordsman');
    w.player.level = 991;
    w.player.inventory.add('bow1');
    expect(useItem(w.player, w.player.inventory.items.at(-1)!.uid)).toBe('class');
    w.player.inventory.add('book_volley');
    expect(useItem(w.player, w.player.inventory.items.at(-1)!.uid)).toBe('class');
  });

  it('검객의 상점과 전리품에는 활과 궁수의 비법서가 나오지 않는다', () => {
    for (const tab of ['equipment', 'book', 'goods'] as const) {
      for (const id of [...fixedGoods(tab, 'swordsman'), ...randomPool(tab, 'swordsman').map((p) => p.item)]) expect(usableBy(itemDef(id), 'swordsman'), id).toBe(true);
    }
    const rand = seeded(3);
    const got = new Set<string>();
    for (const type of Object.keys(MONSTERS) as MonsterType[]) for (let i = 0; i < 150; i++) for (const id of rollLoot(type, rand, 'swordsman')) got.add(id);
    expect(got.size).toBeGreaterThan(80);
    for (const id of got) expect(usableBy(itemDef(id), 'swordsman'), id).toBe(true);
  });
});

describe('검객의 전투', () => {
  it('새 검객은 검을 들고 시작하며 날아가는 화살 없이 벤다', () => {
    const roster = new Roster(new MemoryStorage());
    const { world: w } = enter(roster, make(roster, '검객하나', 'swordsman'));
    expect(w.player.inventory.equipped.weapon?.itemId).toBe('longsword1');
    expect(w.player.level).toBe(1);
    dummies(w, [[1.2, 0]]);
    const events = run(w, 0.5, { ...IDLE, attack: true });
    expect(w.playerShots).toEqual([]);
    expect(events.find((e) => e.type === 'slash')).toMatchObject({ hits: 1, skill: null });
    expect(dealt(events).length).toBe(1);
  });

  it('칼이 닿는 거리와 부채꼴 안의 적만 맞고, 등 뒤와 먼 적은 맞지 않는다', () => {
    const map = createZoneMap('forest').collision;
    const at = createZoneMap('forest').playerStart;
    const foe = (x: number, y: number) => ({ pos: { x: at.x + x, y: at.y + y }, radius: 0.4, alive: true });
    const [front, side, back, far, dead] = [foe(1.5, 0), foe(1, 1), foe(-1.4, 0), foe(3, 0), { ...foe(1, 0), alive: false }];
    expect(inArc(at, { x: 1, y: 0 }, 1.7, 2.1, [side, back, far, dead, front], map)).toEqual([front, side]);
  });

  it('휘두르기 시작한 순간이 아니라 칼날이 닿는 순간에 맞는다', () => {
    const w = worldOf('swordsman');
    const [m] = dummies(w, [[1.2, 0]]);
    expect(dealt(run(w, 0.05, { ...IDLE, attack: true }))).toEqual([]);
    m.pos.x += 5;
    expect(dealt(run(w, 0.3))).toEqual([]);
  });

  it('세 번째 검격은 크게 베고, 쉬면 처음부터 다시 센다', () => {
    const w = worldOf('swordsman');
    dummies(w, [[1.2, 0]]);
    const slashes = (sec: number) => run(w, sec, { ...IDLE, attack: true }).flatMap((e) => (e.type === 'slash' ? [e.heavy] : []));
    expect(slashes(2.35)).toEqual([false, false, true, false]);
    run(w, 0.7);
    w.player.autoAttack = false;
    run(w, 2);
    expect(slashes(0.5)).toEqual([false]);
  });

  it('검 한 번에 여러 적이 맞되 겨눈 적이 가장 크게 다친다', () => {
    const w = worldOf('swordsman');
    dummies(w, [[1.1, 0], [1.1, 0.9], [1.1, -0.9], [0.9, 1.3]]);
    const hits = dealt(run(w, 0.4, { ...IDLE, attack: true }));
    expect(hits).toHaveLength(3);
    expect(hits[0]).toBeGreaterThan(Math.max(hits[1], hits[2]) * 1.5);
  });

  it('돌진베기는 떨어진 적 앞까지 달려들어 벤다', () => {
    const w = worldOf('swordsman');
    const [m] = dummies(w, [[0, -4]]);
    const from = w.player.pos.y;
    const events = run(w, 0.5, { ...IDLE });
    w.player.autoAttack = false;
    w.update(1 / 60, { ...IDLE, skill: true });
    events.push(...run(w, 0.4));
    expect(from - w.player.pos.y).toBeGreaterThan(1.8);
    expect(w.player.pos.y - m.pos.y).toBeLessThan(2);
    expect(dealt(events)).toHaveLength(1);
    expect(w.player.skillCooldown).toBeGreaterThan(3);
  });

  it('전용 무공들이 저마다 다르게 듣는다', () => {
    expect(skillsOf('swordsman').map((id) => SKILLS[id].skillName)).toEqual(['일섬', '연환검', '반월참', '무형검', '철벽심법', '검기집중']);
    const cast = (id: SkillId, at: [number, number][], mastery = 0) => {
      const w = worldOf('swordsman');
      dummies(w, at);
      w.player.mp = w.player.stats.maxMp = 200;
      w.player.autoAttack = false;
      w.player.skills.learn(id);
      w.player.skills.states[id].mastery = mastery;
      w.player.skills.equip(id, 0);
      w.update(1 / 60, { ...IDLE, slot: 0 });
      return { w, hits: dealt([...w.drainEvents(), ...run(w, 1.5)]) };
    };
    const basic = (() => {
      const w = worldOf('swordsman');
      dummies(w, [[1.2, 0]]);
      return dealt(run(w, 0.4, { ...IDLE, attack: true }))[0];
    })();
    const flash = cast('flash', [[1.2, 0]]);
    expect(flash.hits).toHaveLength(1);
    expect(flash.hits[0]).toBeGreaterThan(basic * 1.8);
    const chain = cast('chainBlade', [[1.2, 0]]);
    expect(chain.hits.length).toBeGreaterThanOrEqual(3);
    const wide = cast('crescent', [[1.6, 0], [1.4, 1.3], [1.4, -1.3], [2, 0.6]]);
    expect(wide.hits).toHaveLength(4);
    // 쓰면 숙련도가 오른다.
    expect(flash.w.player.skills.states.flash.mastery).toBeGreaterThan(0);
  });

  it('철벽심법은 방어력을, 검기집중은 공격력과 치명타를 올리고 숙련도를 따라 커진다', () => {
    const p = new Player({ x: 0, y: 0 }, 'swordsman');
    p.level = 391;
    p.refreshStats();
    const base = { ...p.stats };
    for (const id of ['ironWall', 'swordAura'] as const) p.skills.learn(id);
    p.skills.equip('ironWall', 0);
    p.skills.equip('swordAura', 1);
    p.refreshStats();
    const start = { ...p.stats };
    expect(start.defense).toBeGreaterThan(base.defense);
    expect(start.attack).toBeGreaterThan(base.attack);
    expect(start.critChance).toBeGreaterThan(base.critChance);
    for (const id of ['ironWall', 'swordAura'] as const) p.skills.states[id].mastery = 100;
    p.refreshStats();
    expect(p.stats.defense).toBeGreaterThan(start.defense);
    expect(p.stats.attack).toBeGreaterThan(start.attack);
  });

  it('비급서로 익히고, 장착한 무공이 사냥하는 동안 숙련된다', () => {
    const roster = new Roster(new MemoryStorage());
    const { world: w } = enter(roster, make(roster, '검객하나', 'swordsman'));
    const book = w.player.inventory.items.find((i) => i.itemId === 'book_flash')!;
    expect(useItem(w.player, book.uid)).toBe('ok');
    expect(w.player.skills.states.flash.isLearned).toBe(true);
    if (!w.player.skills.isEquipped('flash')) w.player.skills.equip('flash', 0);
    w.toggleAutoHunt();
    const events = run(w, 60);
    expect(events.some((e) => e.type === 'monsterDeath')).toBe(true);
    expect(w.player.skills.states.flash.mastery).toBeGreaterThan(0);
    expect(w.player.exp + w.player.level * 1000).toBeGreaterThan(1000);
  });

  it('자동사냥으로 여러 사냥터에서 근접 거리까지 다가가 싸운다', () => {
    for (const [zone, level, gear] of [['forest', 5, ['longsword1', 'armor1']], ['blackwood', 38, ['whiteTigerSword', 't4_armor_rare', 't4_helmet_rare']]] as const) {
      const w = worldOf('swordsman', 'forest', 4);
      const { player } = w;
      player.level = fromOldLevel(level);
      for (const id of gear) {
        player.inventory.add(id);
        expect(useItem(player, player.inventory.items.at(-1)!.uid), id).toBe('ok');
      }
      player.refreshStats();
      player.hp = player.maxHp;
      w.startIn(zone);
      w.toggleAutoHunt();
      const events = run(w, 90);
      const kills = events.filter((e) => e.type === 'monsterDeath').length;
      expect(kills, zone).toBeGreaterThan(8);
      for (const e of events) if (e.type === 'slash' && !e.skill) expect(e.reach).toBeLessThan(2);
    }
  });
});

describe('자동 물약', () => {
  const ready = () => {
    const w = worldOf('archer');
    w.monsters.length = 0;
    w.player.inventory.add('hpPotion', 30);
    w.player.inventory.add('mpPotion', 30);
    return w;
  };
  const drank = (events: WorldEvent[], stat: string) => events.filter((e) => e.type === 'potion' && e.stat === stat).length;

  it('처음에는 꺼져 있고, 켜면 HP 50%와 MP 30% 이하에서만 마신다', () => {
    const w = ready();
    const { player, potions } = w;
    player.hp = 1;
    expect(drank(run(w, 0.2), 'hp')).toBe(0);
    potions.toggle('hp');
    player.hp = player.maxHp * 0.52;
    expect(drank(run(w, 0.05), 'hp')).toBe(0);
    player.hp = player.maxHp * 0.499;
    expect(drank(run(w, 0.05), 'hp')).toBe(1);
    expect(player.hp).toBeGreaterThan(player.maxHp * 0.5);
    expect(player.inventory.countOf('hpPotion')).toBe(29);
    // MP는 따로 켠다.
    player.mp = 0;
    expect(drank(run(w, 0.05), 'mp')).toBe(0);
    potions.toggle('mp');
    player.mp = player.stats.maxMp * 0.35;
    expect(drank(run(w, 0.05), 'mp')).toBe(0);
    player.mp = player.stats.maxMp * 0.299;
    expect(drank(run(w, 0.05), 'mp')).toBe(1);
    expect(player.inventory.countOf('mpPotion')).toBe(29);
  });

  it('같은 종류는 재사용 대기시간마다 한 병만 마신다', () => {
    const w = ready();
    w.potions.toggle('hp');
    const hurt = () => { w.player.hp = 1; };
    let n = 0;
    for (let i = 0; i < (POTION_COOLDOWN * 3 - 0.5) * 60; i++) {
      hurt();
      w.update(1 / 60, IDLE);
      n += drank(w.drainEvents(), 'hp');
    }
    expect(n).toBe(3);
  });

  it('고른 물약만 마시고, 레벨이 모자란 물약이나 엉뚱한 물건은 쓰지 않는다', () => {
    const w = ready();
    expect(w.potions.choose('hp', 'mpPotion')).toBe(false);
    expect(w.potions.choose('hp', 'hide')).toBe(false);
    expect(w.potions.choose('hp', 'hpPotion2')).toBe(true);
    w.player.inventory.add('hpPotion2', 5);
    w.potions.toggle('hp');
    w.player.hp = 1;
    run(w, 0.2);
    expect(w.player.inventory.countOf('hpPotion2')).toBe(5);
    w.player.level = 191;
    w.player.refreshStats();
    w.player.hp = 1;
    run(w, 0.2);
    expect([w.player.inventory.countOf('hpPotion2'), w.player.inventory.countOf('hpPotion')]).toEqual([4, 30]);
  });

  it('얼마 남지 않았을 때와 떨어졌을 때 한 번씩만 알린다', () => {
    const w = ready();
    w.player.inventory.items = [];
    w.player.inventory.add('hpPotion', POTION_LOW + 1);
    w.potions.toggle('hp');
    const lows: number[] = [];
    for (let i = 0; i < 13; i++) {
      w.player.hp = 1;
      w.player.potionLeft.hp = 0;
      for (const e of run(w, 0.05)) if (e.type === 'potionLow') lows.push(e.left);
    }
    expect(lows).toEqual([POTION_LOW, 0]);
  });

  it('쓰러진 뒤에는 마시지 않는다', () => {
    const w = ready();
    w.potions.toggle('hp');
    w.player.hp = 0;
    expect(drank(run(w, 0.3), 'hp')).toBe(0);
  });
});

describe('300칸 가방', () => {
  it('300칸까지 차고, 가득 차면 더 받지 않으며 저장해도 그대로다', () => {
    const roster = new Roster(new MemoryStorage());
    const id = make(roster, '짐꾼하나', 'archer');
    const { world, save } = enter(roster, id);
    const { inventory } = world.player;
    inventory.items = [];
    expect(BAG_SIZE).toBe(300);
    for (let i = 0; i < 300; i++) expect(inventory.add('ring1')).toBe(true);
    expect([inventory.items.length, inventory.freeSlots]).toEqual([300, 0]);
    expect(inventory.add('ring1')).toBe(false);
    expect(inventory.add('hide')).toBe(false);
    expect(new Set(inventory.items.map((i) => i.uid)).size).toBe(300);
    save.save();
    expect(enter(roster, id).world.player.inventory.items).toHaveLength(300);
    expect(roster.storage.getItem(charKey(id))!.length).toBeLessThan(40_000);
  });

  it('재료는 한 칸에 9,999개까지 겹치고 넘치면 새 칸을 쓴다', () => {
    const { inventory } = new Player({ x: 0, y: 0 });
    for (const def of ITEMS.values()) {
      expect(def.maxStack, def.id).toBe({ equipment: 1, book: 99, scroll: 99, consumable: 999, material: 9999 }[def.type]);
    }
    expect(inventory.add('hide', 9998)).toBe(true);
    expect(inventory.add('hide', 1)).toBe(true);
    expect(inventory.items.map((i) => i.count)).toEqual([9999]);
    expect(inventory.add('hide', 10_000)).toBe(true);
    expect(inventory.items.map((i) => i.count)).toEqual([9999, 9999, 1]);
    for (let i = 0; i < 297; i++) inventory.add('ring1');
    expect(inventory.canAdd('hide', 9998)).toBe(true);
    expect(inventory.canAdd('hide', 9999)).toBe(false);
  });

  it('정렬해도 수량과 장비가 그대로이고 나뉜 묶음은 모인다', () => {
    const { inventory } = new Player({ x: 0, y: 0 });
    for (const [id, n] of [['hide', 50], ['bow1', 1], ['hpPotion', 20], ['t5_bow_rare', 1], ['armor2', 1]] as const) if (ITEMS.has(id)) inventory.add(id, n);
    inventory.items.push({ uid: 900, itemId: 'hide', count: 70, enhancementLevel: 0 });
    const gear = inventory.items.filter((i) => itemDef(i.itemId).type === 'equipment').length;
    inventory.sort();
    expect(inventory.countOf('hide')).toBe(120);
    expect(inventory.items.filter((i) => i.itemId === 'hide')).toHaveLength(1);
    expect(inventory.items.filter((i) => itemDef(i.itemId).type === 'equipment')).toHaveLength(gear);
    const types = inventory.items.map((i) => itemDef(i.itemId).type);
    expect(types).toEqual([...types].sort((a, b) => ['equipment', 'book', 'consumable', 'scroll', 'material'].indexOf(a) - ['equipment', 'book', 'consumable', 'scroll', 'material'].indexOf(b)));
  });
});

describe('발걸음', () => {
  const gait = (over: Partial<Gait> = {}): Gait => ({ dir: { x: 1, y: 0 }, speed: 4, travel: 0, ...over });

  it('나아간 거리만큼만 발을 옮기고, 한 걸음마다 여덟 칸을 고르게 지난다', () => {
    const steps = Array.from({ length: 8 }, (_, i) => gaitPose(gait({ travel: (STRIDE * (i + 0.5)) / 8 }), false, null).step);
    expect(steps).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(gaitPose(gait({ travel: STRIDE * 5.01 }), false, null).step).toBe(0);
  });

  it('빠르기가 달라도 같은 거리를 가면 같은 발이다', () => {
    const map = createZoneMap('forest').collision;
    const { playerStart } = createZoneMap('forest');
    const poses = [0, 0.3].map((slow) => {
      const p = new Player(playerStart);
      if (slow) p.slow = { rate: slow, left: 99 };
      while (p.gait.travel < 1) p.update(1 / 240, { x: 0, y: -1 }, map);
      return gaitPose(p.gait, false, null).step;
    });
    expect(poses[0]).toBe(poses[1]);
  });

  it('멈추면 바로 달리기를 끝내고, 벽에 막히면 제자리에서 발을 구르지 않는다', () => {
    const w = worldOf('swordsman');
    w.monsters.length = 0;
    run(w, 0.4, { ...IDLE, move: { x: 0, y: -1 } });
    expect(w.player.anim).toBe('walk');
    w.update(1 / 60, IDLE);
    expect(w.player.anim).toBe('idle');
    expect(gaitPose(w.player.gait, false, null).step).toBeNull();
    expect(gaitPose(gait({ speed: 0 }), false, null).step).toBeNull();
  });

  it('여덟 방향 모두 몸이 실제로 나아가는 쪽을 본다', () => {
    const { collision, playerStart } = createZoneMap('forest');
    for (const classId of ['archer', 'swordsman'] as const) {
      for (let i = 0; i < 8; i++) {
        const p = new Player(playerStart, classId);
        const a = (i * Math.PI) / 4;
        const move = screenInputToGround8({ x: Math.cos(a), y: Math.sin(a) });
        p.update(1 / 60, move, collision);
        expect(p.gait.dir.x * p.facing.x + p.gait.dir.y * p.facing.y, `${classId} ${i}`).toBeGreaterThan(0.99);
      }
    }
  });

  it('움직이며 공격하면 다리는 가는 쪽을, 물러날 때는 겨눈 쪽을 보며 거꾸로 걷는다', () => {
    const side = gaitPose(gait({ dir: { x: 1, y: 1 }, travel: STRIDE * 0.3 }), false, { x: 1, y: -1 });
    expect(side.legs).toEqual({ dir: 2, step: 2 });
    const back = gaitPose(gait({ dir: { x: 1, y: 1 }, travel: STRIDE * 0.3 }), false, { x: -1, y: -1 });
    expect(back.legs).toEqual({ dir: 6, step: SLOTS.walk.count - 1 - 2 });
  });

  it('돌아설 때는 가까운 쪽으로 한 칸씩 돈다', () => {
    expect(turnToward(0, 7)).toBe(7);
    expect(turnToward(0, 5)).toBe(7);
    let dir: Dir8 = 0;
    const seen: Dir8[] = [];
    while (dir !== 4) seen.push((dir = turnToward(dir, 4)));
    expect(seen).toEqual([1, 2, 3, 4]);
  });
});
