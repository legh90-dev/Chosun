import { describe, expect, it } from 'vitest';
import atlas from '../../src/assets/atlas.json';
import { MONSTER_SHEETS } from '../../src/assets/manifest/monsters';
import { createZoneMap } from '../../src/data/gameMap';
import { EQUIP_SLOTS, GRADES, ITEMS, itemDef, scrollId, usableBy, type EquipmentItem, type Grade } from '../../src/data/items';
import { DROPS, rollLoot, scrollChance } from '../../src/data/loot';
import { earnedPoints, recommend } from '../../src/data/attributes';
import { fromOldLevel, toOldLevel } from '../../src/data/levels';
import { MONSTERS, dangerOf, levelFactor, type MonsterType } from '../../src/data/monsters';
import { FIXED_GOODS, RANDOM_GOODS } from '../../src/data/shop';
import { SCROLL_CHANCE, ZONES, zoneDef, type ZoneId } from '../../src/data/zones';
import { Monster } from '../../src/monsters/Monster';
import { NEAR_DISTANCE } from '../../src/monsters/MonsterSpawner';
import type { Permission } from '../../src/systems/authority';
import { MemoryStorage, Roster, SaveGame } from '../../src/systems/roster';
import { convertLevel, restore, snapshot, type SaveStorage } from '../../src/systems/save';
import { useItem } from '../../src/systems/actions';
import { dist, seededRandom } from '../../src/systems/math';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';
import { bossMarks, markSize } from '../../src/ui/mapMarks';
import V06_SAVE from '../fixtures/save-0.6.0.json';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const DT = 1 / 30;
const IDS = ZONES.map((z) => z.id);
const TYPES = Object.keys(MONSTERS) as MonsterType[];

const saveOf = (w: World, storage: MemoryStorage) => new SaveGame(w, new Roster(storage), 'c1');
const memory = (): SaveStorage => {
  const data: Record<string, string> = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};
function run(w: World, seconds: number, intent = IDLE): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    w.update(DT, intent);
    events.push(...w.drainEvents());
  }
  return events;
}
/** level은 옛 레벨(1~100)로 적는다. 게임에는 새 레벨로 바꿔 넣는다 */
function worldIn(zone: ZoneId, level = 60, { seed = 1, can = [] as Permission[], rand = seededRandom(seed) } = {}): World {
  const w = new World(createZoneMap(zone), rand, Date.now, { authority: { can: (p) => can.includes(p) }, storage: memory() });
  setLevel(w, level);
  w.player.autoAttack = false;
  return w;
}
function setLevel(w: World, level: number): void {
  w.player.level = fromOldLevel(level);
  // 추천대로 스텟을 투자한 캐릭터로 본다.
  w.player.attributes = recommend('archer', earnedPoints(w.player.level));
  w.player.refreshStats();
  w.player.hp = w.player.maxHp;
  w.unlockZones();
}
/** 몬스터 하나를 규칙대로 쓰러뜨린다 */
function kill(w: World, m: Monster): WorldEvent[] {
  w.player.pos = { ...w.map.playerStart };
  const events: WorldEvent[] = [];
  m.update = () => undefined;
  for (let i = 0; i < 600 && m.alive; i++) {
    w.player.stats = { ...w.player.stats, attack: 1e8, accuracy: 5 };
    m.pos = { x: w.player.pos.x, y: w.player.pos.y - 1 };
    w.player.hp = w.player.maxHp;
    w.update(DT, { ...IDLE, attack: true });
    events.push(...w.drainEvents());
  }
  expect(m.alive).toBe(false);
  return events;
}
const uidOf = (w: World, id: string): number => w.player.inventory.items.find((i) => i.itemId === id)!.uid;

describe('장비의 착용 레벨', () => {
  it('높은 레벨의 활도 살 수 있고 가방에 보관되지만, 레벨이 되기 전에는 착용할 수 없다', () => {
    const w = worldIn('forest', 1);
    const bows = [['초보자 장궁', 1], ['산적 토벌 장궁', 15], ['안개 계곡 장궁', 25], ['산군의 장궁', 40], ['나찰의 장궁', 50]] as const;
    for (const [name, level] of bows) {
      const def = [...ITEMS.values()].find((i) => i.name === name)!;
      expect(def.level).toBe(fromOldLevel(level));
      w.player.gold = def.price;
      const offer = w.shop.offers('equipment').fixed.find((o) => o.itemId === def.id)!;
      expect(w.shop.check(offer)).toBe('ok');
      expect(w.shop.buy(offer)).toBe('ok');
      expect(w.player.gold).toBe(def.price - offer.price);
      const uid = uidOf(w, def.id);
      if (level > 1) {
        setLevel(w, level - 1);
        const before = w.player.stats.attack;
        expect(useItem(w.player, uid)).toBe('level');
        expect(w.player.stats.attack).toBe(before);
        expect(w.player.inventory.countOf(def.id)).toBe(1);
      }
      setLevel(w, level);
      expect(useItem(w.player, uid)).toBe('ok');
      expect(w.player.inventory.equipped.weapon?.itemId).toBe(def.id);
    }
  });

  it('유니크 장비는 저마다 요구 레벨이 있고, 상점에서는 살 수 없다', () => {
    const all = [...ITEMS.values()].filter((i) => i.grade === 'unique') as EquipmentItem[];
    // 활과 화살통마다 같은 레벨의 검과 칼집이 짝지어 있다.
    const uniques = all.filter((u) => usableBy(u, 'archer'));
    expect(all.filter((u) => usableBy(u, 'swordsman')).map((u) => u.level).sort()).toEqual(uniques.map((u) => u.level).sort());
    expect(uniques).toHaveLength(ZONES.length);
    expect(new Set(uniques.map((u) => u.level)).size).toBe(ZONES.length);
    const goods = [...Object.values(FIXED_GOODS).flat(), ...Object.values(RANDOM_GOODS.pool).flat().map((p) => p.item)];
    for (const u of all) expect(goods).not.toContain(u.id);
    for (const { id } of ZONES) expect(goods).not.toContain(scrollId(id));
    expect(Object.keys(GRADES)).toEqual(['common', 'uncommon', 'rare', 'hero', 'legend', 'unique', 'mythic']);
  });
});

describe('준보스 미니맵 표시', () => {
  it('나타나는 순간 표시되고, 움직임을 따라가며, 쓰러지거나 떠나면 사라진다', () => {
    const w = worldIn('field', 60);
    run(w, 0.1);
    expect(bossMarks(w.monsters)).toEqual([]);
    w.summonBoss('madBeast');
    const boss = w.bosses!.active!;
    expect(bossMarks(w.monsters)).toEqual([{ icon: 'mapMidBoss', pos: boss.pos }]);
    boss.pos = { x: 33, y: 44 };
    expect(bossMarks(w.monsters)[0].pos).toEqual({ x: 33, y: 44 });
    kill(w, boss);
    expect(bossMarks(w.monsters)).toEqual([]);

    w.summonBoss(w.zone!.lord.type);
    expect(bossMarks(w.monsters)[0].icon).toBe('mapBoss');
    w.bosses!.active!.update = () => undefined;
    w.bosses!.active!.pos = { x: 5, y: 75 };
    w.monsters = w.monsters.filter((m) => m.def.rank !== 'normal');
    for (let t = 0; bossMarks(w.monsters).length > 0 && t < 200; t++) run(w, 1);
    expect(w.bosses!.active).toBeNull();
    expect(bossMarks(w.monsters)).toEqual([]);
  });

  it('화면이 작을수록 표시가 커진다', () => {
    expect(markSize(360)).toBeGreaterThan(markSize(800) * 1.3);
  });
});

describe('보스소환주문서', () => {
  it('준보스만 정해진 확률로 떨어뜨리고, 그 사냥터의 보스와 이어져 있다', () => {
    expect(SCROLL_CHANCE).toBe(0.05);
    for (const z of ZONES) {
      expect(itemDef(scrollId(z.id))).toMatchObject({ type: 'scroll', zone: z.id, boss: z.lord.type });
      expect(scrollChance(z)).toBe(z.scrollChance ?? SCROLL_CHANCE);
    }
    expect(scrollChance({ ...ZONES[0], scrollChance: 0.2 })).toBe(0.2);
    const rolls = (type: MonsterType, n: number) => {
      const w = worldIn('forest', 60, { seed: 9 });
      let got = 0;
      for (let i = 0; i < n; i++) {
        w.drops = [];
        (w as unknown as { onMonsterDeath(m: Monster): void }).onMonsterDeath(new Monster(type, { x: 40, y: 40 }));
        got += w.drops.filter((d) => d.itemId === scrollId('forest')).length;
      }
      return got / n;
    };
    const rate = rolls('fightingCock', 20000);
    expect(rate).toBeGreaterThan(0.045);
    expect(rate).toBeLessThan(0.055);
    expect(rolls('rabbit', 500)).toBe(0);
    expect(rolls('blackGoat', 500)).toBe(0);
  });

  it('준보스를 잡아 얻은 주문서는 주울 때 알림이 온다', () => {
    const w = worldIn('forest', 60, { rand: () => 0.01 });
    run(w, 0.1);
    w.monsters = [];
    w.summonBoss('fightingCock');
    const events = [...kill(w, w.bosses!.active!), ...run(w, 4)];
    expect(events).toContainEqual(expect.objectContaining({ type: 'pickup', itemId: scrollId('forest'), from: 'fightingCock' }));
    expect(w.player.inventory.countOf(scrollId('forest'))).toBe(1);
  });

  it('모든 사냥터에서 쓰면 이어진 보스가 나타나고 한 장이 사라진다', () => {
    for (const id of IDS) {
      const w = worldIn(id, 100);
      run(w, 0.1);
      w.player.inventory.add(scrollId(id), 2);
      const uid = uidOf(w, scrollId(id));
      expect(w.useScroll(uid)).toBe('ok');
      const boss = w.bosses!.active!;
      expect(boss.type).toBe(zoneDef(id).lord.type);
      expect(boss.def.rank).toBe('boss');
      expect(w.bosses!.summoned).toBe(true);
      expect(w.drainEvents()).toContainEqual(expect.objectContaining({ type: 'bossSpawn', omen: zoneDef(id).lord.omen }));
      expect(w.player.inventory.countOf(scrollId(id))).toBe(1);
      expect(w.useScroll(uid)).toBe('busy');
      expect(w.player.inventory.countOf(scrollId(id))).toBe(1);
    }
  });

  it('다른 사냥터, 쓰러진 상태, 이미 준보스가 있을 때에는 쓸 수 없고 주문서도 그대로다', () => {
    const w = worldIn('field', 60);
    run(w, 0.1);
    w.player.inventory.add(scrollId('forest'));
    w.player.inventory.add(scrollId('field'));
    w.player.inventory.add('hide');
    expect(w.useScroll(uidOf(w, scrollId('forest')))).toBe('zone');
    expect(w.useScroll(uidOf(w, 'hide'))).toBe('invalid');
    expect(w.useScroll(99999)).toBe('invalid');
    const uid = uidOf(w, scrollId('field'));
    w.summonBoss('madBeast');
    expect(w.useScroll(uid)).toBe('busy');
    expect(bossMarks(w.monsters)).toHaveLength(1);
    w.monsters = [];
    w.player.takeDamage(1e9);
    expect(w.useScroll(uid)).toBe('dead');
    expect(w.player.inventory.items).toHaveLength(3);
    // 판매로 사라지지 않게 보호된다.
    expect(w.shop.sell(uid)).toBe(0);
  });

  it('자동사냥은 불러낸 보스를 먼저 치고, 거듭 지면 보스가 떠난다', () => {
    const w = worldIn('forest', 40);
    run(w, 0.1);
    w.toggleAutoHunt();
    w.player.inventory.add(scrollId('forest'));
    expect(w.useScroll(uidOf(w, scrollId('forest')))).toBe('ok');
    const boss = w.bosses!.active!;
    run(w, 1);
    expect(w.autoHunt.target).toBe(boss);

    const weak = worldIn('stronghold', 40);
    run(weak, 0.1);
    weak.player.inventory.add(scrollId('stronghold'));
    expect(weak.useScroll(uidOf(weak, scrollId('stronghold')))).toBe('ok');
    let falls = 0;
    for (let t = 0; weak.bosses!.active && t < 4000; t++) {
      weak.player.pos = { x: weak.bosses!.active.pos.x + 1, y: weak.bosses!.active.pos.y };
      weak.player.hp = 1;
      if (run(weak, 0.2).some((e) => e.type === 'playerDeath')) { falls++; weak.revivePlayer(); }
    }
    expect(falls).toBe(3);
    expect(weak.bosses!.active).toBeNull();
  });

  it('위험도는 레벨 차이를 따른다', () => {
    expect(dangerOf(600, 'blackGoat')).toEqual({ label: '낮음', deadly: false });
    expect(dangerOf(1, 'blackGoat')).toEqual({ label: '매우 높음', deadly: true });
  });
});

describe('보스와 유니크', () => {
  it('보스마다 자기 유니크를 정해진 확률로 떨어뜨리고, 다른 몬스터는 떨어뜨리지 않는다', () => {
    const rand = seededRandom(4);
    const isUnique = (id: string) => itemDef(id).grade === 'unique';
    for (const z of ZONES) {
      const own = DROPS[z.lord.type].items.filter((i) => isUnique(i.item));
      expect(own).toHaveLength(1);
      const n = 6000;
      let got = 0;
      for (let i = 0; i < n; i++) got += rollLoot(z.lord.type, rand).filter((id) => id === own[0].item).length;
      expect(Math.abs(got / n - own[0].chance)).toBeLessThan(0.02);
    }
    for (const t of TYPES.filter((x) => MONSTERS[x].rank !== 'boss')) for (let i = 0; i < 150; i++) expect(rollLoot(t, rand).some(isUnique)).toBe(false);
  });

  it('보스는 준보스보다 강하고, 보스마다 다른 공격을 섞어 쓰며, 체력이 줄면 분노한다', () => {
    for (const z of ZONES) {
      const [mid, lord] = [MONSTERS[z.midBoss.type], MONSTERS[z.lord.type]];
      expect(lord.maxHp).toBeGreaterThan(mid.maxHp * 1.5);
      expect(lord.attack).toBeGreaterThan(mid.attack);
      expect(lord.exp).toBeGreaterThan(mid.exp);
      expect(lord.specials!.length).toBeGreaterThanOrEqual(2);
      expect(lord.enrage).toBeDefined();
      expect(MONSTER_SHEETS[z.lord.type].scale).toBeGreaterThan(MONSTER_SHEETS[z.midBoss.type].scale);
      expect(MONSTER_SHEETS[z.lord.type].glow).toBeDefined();
    }
    const patterns = ZONES.map((z) => JSON.stringify([MONSTERS[z.lord.type].basic, MONSTERS[z.lord.type].specials]));
    expect(new Set(patterns).size).toBe(ZONES.length);
  });
});

describe('개발자 상점', () => {
  const ALL = { text: '', grade: null, type: null, slot: null };

  it('일반 계정과 관리자 계정은 보지도 받지도 못한다', () => {
    for (const can of [[], ['expMultiplier']] as Permission[][]) {
      const { devShop, player } = worldIn('forest', 60, { can });
      expect(devShop.available).toBe(false);
      expect(devShop.search(ALL)).toEqual([]);
      expect(devShop.grant('bow1')).toBe('denied');
      devShop.setIgnoreLevel(true);
      expect(devShop.ignoreLevel).toBe(false);
      expect(player.inventory.items).toEqual([]);
    }
  });

  it('모든 아이템을 찾고, 이름, 등급, 종류, 부위로 추린다', () => {
    const { devShop } = worldIn('forest', 1, { can: ['devShop'] });
    expect(devShop.search(ALL)).toHaveLength(ITEMS.size);
    for (const g of Object.keys(GRADES) as Grade[]) {
      const found = devShop.search({ ...ALL, grade: g });
      expect(found.length).toBeGreaterThan(0);
      expect(found.every((i) => i.grade === g)).toBe(true);
    }
    for (const slot of EQUIP_SLOTS) expect(devShop.search({ ...ALL, slot }).every((i) => i.type === 'equipment' && i.slot === slot)).toBe(true);
    expect(devShop.search({ ...ALL, text: '산군 장궁' }).map((i) => i.name)).toEqual(['산군의 장궁']);
    expect(devShop.search({ ...ALL, type: 'scroll' })).toHaveLength(ZONES.length);
    expect(devShop.search({ ...ALL, text: '없는 물건' })).toEqual([]);
  });

  it('일반부터 신화까지 모든 장비를 받아, 레벨이 되면 착용하고 모자라면 거절된다', () => {
    const w = worldIn('forest', 100, { can: ['devShop'] });
    const { devShop, player } = w;
    for (const def of [...ITEMS.values()].filter((i): i is EquipmentItem => i.type === 'equipment')) {
      player.inventory.items.length = 0;
      expect(devShop.grant(def.id), def.id).toBe('ok');
      if (def.level > 1) {
        player.level = def.level - 1;
        expect(useItem(player, uidOf(w, def.id), devShop.ignoreLevel), def.id).toBe(usableBy(def, 'archer') ? 'level' : 'class');
      }
      player.level = def.level;
      if (!usableBy(def, 'archer')) {
        expect(useItem(player, uidOf(w, def.id), true), def.id).toBe('class');
        continue;
      }
      expect(useItem(player, uidOf(w, def.id), devShop.ignoreLevel), def.id).toBe('ok');
      expect(player.inventory.equipped[def.slot]?.itemId).toBe(def.id);
    }
    player.inventory.items.length = 0;
    expect(devShop.grant('starIron', 99)).toBe('ok');
    expect(devShop.grant('starIron', 0)).toBe('invalid');
    expect(devShop.grant('starIron', 1.5)).toBe('invalid');
    expect(devShop.grant('없는것')).toBe('invalid');
  });

  it('레벨 제한 무시는 기본이 꺼짐이고, 끄거나 다시 시작하면 모자란 장비가 가방으로 돌아온다', () => {
    const storage = new MemoryStorage();
    const w = worldIn('forest', 5, { can: ['devShop'] });
    const { devShop, player } = w;
    expect(devShop.ignoreLevel).toBe(false);
    devShop.grant('uHellBow');
    devShop.setIgnoreLevel(true);
    expect(useItem(player, uidOf(w, 'uHellBow'), devShop.ignoreLevel)).toBe('ok');
    saveOf(w, storage).save();
    devShop.setIgnoreLevel(false);
    expect(player.inventory.equipped.weapon).toBeNull();
    expect(player.inventory.countOf('uHellBow')).toBe(1);
    const again = worldIn('forest', 1, { can: ['devShop'] });
    expect(saveOf(again, storage).load()).toBe('loaded');
    expect(again.devShop.ignoreLevel).toBe(false);
    expect(again.player.inventory.equipped.weapon).toBeNull();
    expect(again.player.inventory.countOf('uHellBow')).toBe(1);
  });

  it('일반 상점의 진열, 골드, 드롭 테이블은 바뀌지 않는다', () => {
    const w = worldIn('forest', 30, { can: ['devShop'] });
    const view = () => JSON.stringify([w.shop.random, w.shop.nextRefresh, FIXED_GOODS, RANDOM_GOODS, DROPS, w.player.gold]);
    const before = view();
    for (const def of w.devShop.search(ALL).slice(0, 40)) w.devShop.grant(def.id);
    expect(view()).toBe(before);
  });
});

describe('밀집도', () => {
  it.each(IDS)('%s: 마릿수가 정한 범위 안에 있고, 처음에 서로 겹치지 않는다', (id) => {
    const { spawns } = createZoneMap(id);
    expect(spawns.length).toBeGreaterThanOrEqual(95);
    expect(spawns.length).toBeLessThanOrEqual(135);
    for (const [i, a] of spawns.entries()) for (const b of spawns.slice(i + 1)) if (a.area === b.area) expect(dist(a.pos, b.pos)).toBeGreaterThan(1.2);
  });

  it('주인공 둘레가 비면 곧 다시 채우고, 전체 수는 늘지 않는다', () => {
    const w = worldIn('valley', 90);
    const area = w.map.spawns[Math.floor(w.map.spawns.length / 2)].area!;
    w.player.pos = { ...area.center };
    const total = w.monsters.length;
    const near = () => w.monsters.filter((m) => m.alive && dist(m.pos, w.player.pos) < NEAR_DISTANCE).length;
    for (const m of w.monsters) if (dist(m.pos, w.player.pos) < NEAR_DISTANCE) m.takeDamage(1e9, { x: 1, y: 0 }, w.map.collision);
    expect(near()).toBe(0);
    let filled = Infinity;
    for (let t = 0; t < 30 && filled === Infinity; t++) {
      w.player.hp = w.player.maxHp;
      run(w, 1);
      if (near() >= 4) filled = t + 1;
      expect(w.monsters.filter((m) => m.alive).length).toBeLessThanOrEqual(total);
    }
    expect(filled).toBeLessThanOrEqual(20);
  });

  it('준보스 곁에는 일반 몬스터를 새로 채우지 않는다', () => {
    const w = worldIn('field', 90, { seed: 3 });
    run(w, 0.1);
    w.summonBoss('madBeast');
    const boss = w.bosses!.active!;
    boss.update = () => undefined;
    for (const m of w.monsters) if (m !== boss) m.takeDamage(1e9, { x: 1, y: 0 }, w.map.collision);
    const seen = new Set<Monster>();
    for (let t = 0; t < 60; t += DT) {
      w.update(DT, IDLE);
      for (const m of w.monsters) if (m !== boss && m.alive && !seen.has(m)) {
        seen.add(m);
        expect(dist(m.pos, boss.pos)).toBeGreaterThan(10);
      }
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it.each(IDS)('%s: 자동사냥이 이동만 되풀이하지 않는다', (id) => {
    const z = zoneDef(id);
    const w = worldIn(id, Math.min(100, z.level[1] / 10 + 6), { seed: 5 });
    w.player.autoAttack = true;
    w.toggleAutoHunt();
    let [idle, longest, kills] = [0, 0, 0];
    for (let t = 0; t < 180; t += DT) {
      w.player.hp = w.player.maxHp;
      w.update(DT, IDLE);
      kills += w.drainEvents().filter((e) => e.type === 'monsterDeath').length;
      idle = w.autoHunt.state === 'attack' ? 0 : idle + DT;
      longest = Math.max(longest, idle);
    }
    expect(kills).toBeGreaterThan(15);
    expect(longest).toBeLessThan(9);
  });
});

describe('새 공격 방식', () => {
  const duel = (type: MonsterType, seconds: number) => {
    const w = worldIn('forest', toOldLevel(MONSTERS[type].level), { seed: 2 });
    const m = new Monster(type, { x: w.player.pos.x + 3, y: w.player.pos.y });
    w.monsters = [m];
    const seen = { shots: new Set<string>(), hidden: false, slow: false, curse: false, poison: false, dash: false, events: [] as WorldEvent[] };
    for (let t = 0; t < seconds; t += DT) {
      w.player.hp = w.player.maxHp;
      w.update(DT, IDLE);
      seen.events.push(...w.drainEvents());
      for (const s of w.monsterShots) seen.shots.add(s.kind);
      seen.hidden ||= m.hidden;
      seen.dash ||= m.state === 'dash';
      seen.slow ||= w.player.slow !== null;
      seen.curse ||= w.player.curse !== null;
      seen.poison ||= w.player.poison !== null;
    }
    return seen;
  };

  it('사냥터의 콘셉트마다 공격이 다르다', () => {
    expect(duel('boar', 15).dash).toBe(true);
    expect(duel('bear', 20)).toMatchObject({ slow: true });
    expect(duel('banditArcher', 8).shots).toEqual(new Set(['enemyArrow']));
    expect(duel('ninja', 8).shots).toEqual(new Set(['shuriken']));
    expect(duel('thiefAssassin', 15)).toMatchObject({ poison: true });
    expect(duel('eggGhost', 15)).toMatchObject({ curse: true });
    expect(duel('reaper', 15).events.some((e) => e.type === 'blink')).toBe(true);
    expect(duel('reaper', 8).shots).toEqual(new Set(['soulFire']));
  });

  it('레벨 차이가 크면 피해와 경험치의 배율이 달라지고, 알맞은 사냥터에서는 1이다', () => {
    expect(levelFactor(300, 320)).toEqual({ dealt: 1, taken: 1, exp: 1 });
    expect(levelFactor(100, 300).dealt).toBeLessThan(0.5);
    expect(levelFactor(100, 300).taken).toBeGreaterThan(1.4);
    expect(levelFactor(600, 50).exp).toBeLessThan(0.2);
    for (const z of ZONES) for (const m of z.monsters) if (MONSTERS[m.type].level - z.level[0] <= 50) expect(levelFactor(z.level[0], MONSTERS[m.type].level).dealt).toBe(1);
  });
});

describe('알맞은 사냥터 알림과 저장', () => {
  it('추천 레벨에 이르면 알맞은 사냥터라는 알림이 한 번 온다', () => {
    const w = worldIn('forest', 7);
    expect([...w.unlocked]).toEqual(['forest']);
    w.player.exp = 0;
    w.player.level = 95;
    (w as unknown as { collect(d: unknown): void }).collect({ kind: 'exp', amount: 1e5, itemId: '', source: null });
    const events = w.drainEvents().filter((e) => e.type === 'zoneUnlocked');
    expect(events[0]).toEqual({ type: 'zoneUnlocked', zone: 'field' });
    expect(w.canTravel('field')).toBe('ok');
    expect(new Set(events.map((e) => JSON.stringify(e))).size).toBe(events.length);
  });

  it('0.6.0의 기록을 잃는 것 없이 옮긴다', () => {
    const w = new World(createZoneMap('forest'), seededRandom(1));
    expect(restore(w, structuredClone(V06_SAVE))).toBe(true);
    const { player } = w;
    const old = V06_SAVE as unknown as { level: number; exp: number; gold: number; inventory: { itemId: string; count: number; enhancementLevel: number }[]; equipped: Record<string, { itemId: string } | null>; progress: Record<string, unknown>; skills: Record<string, { mastery: number; isLearned: boolean }> };
    expect(player).toMatchObject({ ...convertLevel(old.level, old.exp), gold: old.gold });
    const strip = (i: { itemId: string; count: number; enhancementLevel: number }) => [i.itemId, i.count, i.enhancementLevel];
    expect(player.inventory.items.map(strip)).toEqual(old.inventory.map(strip));
    for (const slot of EQUIP_SLOTS) expect(player.inventory.equipped[slot]?.itemId ?? null).toBe(old.equipped[slot]?.itemId ?? null);
    for (const [id, s] of Object.entries(old.skills)) expect(player.skills.states[id as 'heavyShot']).toMatchObject({ mastery: s.mastery, isLearned: s.isLearned });
    expect(w.progress.forest).toEqual(old.progress.forest);
    expect(w.progress.field).toEqual(old.progress.village);
    expect(w.progress.stronghold).toEqual(old.progress.temple);
    expect(w.zone?.id).toBe('stronghold');
    expect(w.previousZone).toBe('field');
    for (const id of ['forest', 'field', 'valley', 'blackwood', 'stronghold'] as const) expect(w.unlocked.has(id)).toBe(true);
    // 다시 저장하고 불러와도 같다.
    const b = new World(createZoneMap('forest'), seededRandom(2));
    restore(b, JSON.parse(JSON.stringify(snapshot(w))));
    expect(snapshot(b)).toEqual(snapshot(w));
  });

  it('주문서와 유니크, 개발자 상점에서 받은 아이템, 열린 사냥터가 저장된다', () => {
    const storage = new MemoryStorage();
    const a = worldIn('coast', 62, { can: ['devShop'] });
    for (const [id, n] of [[scrollId('coast'), 3], ['uCoastQuiver', 1], ['bow6', 1]] as const) expect(a.devShop.grant(id, n)).toBe('ok');
    expect(useItem(a.player, uidOf(a, 'uCoastQuiver'))).toBe('ok');
    saveOf(a, storage).save();
    // 권한이 없는 계정으로 이어 해도 아이템은 그대로 남는다.
    const b = worldIn('forest', 1);
    expect(saveOf(b, storage).load()).toBe('loaded');
    expect(snapshot(b)).toEqual(snapshot(a));
    expect(b.devShop.available).toBe(false);
    expect(b.player.inventory.countOf(scrollId('coast'))).toBe(3);
    expect(b.zone?.id).toBe('coast');
  });
});

describe('그래픽 자료', () => {
  it('몬스터마다 시트와 표시 정보가 있고, 사냥터마다 지면이 있다', () => {
    const sheets = atlas.sheets as unknown as Record<string, { frames: number[] }>;
    for (const t of TYPES) {
      expect(sheets[t].frames.length, t).toBe(160 * 6);
      expect(MONSTER_SHEETS[t].headY).toBeGreaterThan(30);
      expect(MONSTER_SHEETS[t].glow === undefined, t).toBe(MONSTERS[t].rank === 'normal');
    }
    for (const id of IDS) expect((atlas.ground as Record<string, string[]>)[id].length).toBeGreaterThan(15);
  });
});
