import { describe, expect, it } from 'vitest';
import { MAX_LEVEL } from '../../src/data/levels';
import { BAG_SIZE, itemDef } from '../../src/data/items';
import { createZoneMap } from '../../src/data/gameMap';
import type { ClassId } from '../../src/data/classes';
import { ZONES } from '../../src/data/zones';
import { equipSkill, sortBag, takeOff, useItem } from '../../src/systems/actions';
import { MemoryStorage, Roster, SaveGame } from '../../src/systems/roster';
import { World } from '../../src/systems/World';
import { seeded } from '../helpers/archerTrace';
import { strong } from '../helpers/ledger';

/** 저장되는 것 가운데 성장과 소지품. uid는 켜 있는 동안만 쓰는 번호라 기기에 저장하지 않는다 */
const growth = ({ player: p }: World) => JSON.parse(JSON.stringify({ level: p.level, exp: p.exp, gold: p.gold, points: p.attributes, items: p.inventory.items, equipped: p.inventory.equipped, slots: p.skills.slots, passive: p.skills.passiveSlots }, (key, v: unknown) => (key === 'uid' ? undefined : v)));

/** 어떤 순서로 조작해도 지켜져야 하는 것 */
function sound(world: World, where: string): void {
  const { player: p } = world;
  const { items, equipped } = p.inventory;
  const uids = [...items, ...Object.values(equipped)].flatMap((s) => (s ? [s.uid] : []));
  const broken = [
    [p.level, p.exp, p.gold, p.hp, p.mp, p.pos.x, p.pos.y].some((n) => !Number.isFinite(n)) && '숫자가 아닌 값',
    (p.hp < 0 || p.hp > p.maxHp) && 'HP의 범위',
    (p.mp < 0 || p.mp > p.stats.maxMp) && 'MP의 범위',
    (p.gold < 0 || !Number.isInteger(p.gold)) && '골드',
    (p.level < 1 || p.level > MAX_LEVEL || p.exp < 0) && '레벨과 경험치',
    p.pointsLeft < 0 && '남은 능력치 포인트',
    p.alive !== p.hp > 0 && '쓰러짐',
    items.length > BAG_SIZE && '가방의 크기',
    items.some((s) => s.count < 1 || !Number.isInteger(s.count) || !itemDef(s.itemId)) && '아이템의 개수',
    new Set(uids).size !== uids.length && '같은 번호의 아이템이 둘',
    world.map.collision.pointBlocked(p.pos, 'walk') && '벽 속에 있음',
    world.monsters.some((m) => !Number.isFinite(m.pos.x) || !Number.isFinite(m.hp)) && '몬스터의 값',
  ].filter(Boolean);
  if (broken.length > 0) throw new Error(`${where}: ${broken.join(', ')} ${JSON.stringify({ hp: p.hp, maxHp: p.maxHp, mp: p.mp, gold: p.gold, pos: p.pos, alive: p.alive })}`);
}

describe('무작위로 플레이하기', () => {
  const CASES = [1, 2, 3, 4, 5, 6].map((seed) => [seed, (seed % 2 ? 'archer' : 'swordsman') as ClassId, [1, 1, 60, 60, 600, 600][seed - 1]] as const);
  it.each(CASES)('이동, 공격, 마을, 사망, 장비, 상점이 뒤섞여도 기록이 어긋나지 않고 재접속해도 같다 (%i, %s, Lv.%i)', (seed, classId, level) => {
    const rand = seeded(seed * 97);
    const roster = new Roster(new MemoryStorage());
    const made = roster.create('시험자', classId);
    if (!made.ok) throw new Error('만들지 못함');
    if (level > 1) roster.write(made.id, { ...strong(classId, level), name: '시험자' });
    const enter = (): { world: World; save: SaveGame } => {
      const world = new World(createZoneMap('forest'), rand, () => 1.8e12, { classId });
      const save = new SaveGame(world, roster, made.id);
      expect(save.load()).toBe('loaded');
      return { world, save };
    };
    let { world, save } = enter();
    let deaths = 0;
    for (let turn = 0; turn < 160; turn++) {
      const { player } = world;
      const { inventory } = player;
      const act = Math.floor(rand() * 12);
      const some = inventory.items[Math.floor(rand() * inventory.items.length)];
      const earned = player.level * 1e9 + player.exp;
      if (act === 0) world.travel(ZONES[Math.floor(rand() * ZONES.length)].id);
      else if (act === 1) world.goTown();
      else if (act === 2) world.toggleAutoHunt();
      else if (act === 3 && some) useItem(player, some.uid);
      else if (act === 4 && some) world.shop.sell(some.uid, 1);
      else if (act === 5) world.shop.buy(world.shop.offers('goods').fixed[0], 1 + Math.floor(rand() * 3));
      else if (act === 6) takeOff(player, 'weapon');
      else if (act === 7) sortBag(player);
      else if (act === 8) equipSkill(player, player.skills.slots[0] ?? 'volley', Math.floor(rand() * 3));
      else if (act === 9) player.takeDamage(player.maxHp * 2);
      else if (act === 10 && world.zone) world.summonBoss(world.zone.midBoss.type);
      sound(world, `${turn}번째 조작 ${act}`);
      const [x, y] = [Math.floor(rand() * 3) - 1, Math.floor(rand() * 3) - 1];
      for (let i = 0; i < 90; i++) {
        // 느린 기기처럼 화면 사이가 길 때도 있다.
        world.update(rand() < 0.05 ? 0.4 : 1 / 30, { move: turn % 3 === 0 ? { x, y } : { x: 0, y: 0 }, attack: rand() < 0.5, skill: rand() < 0.05, slot: Math.floor(rand() * 3) });
        if (i % 10 === 0) sound(world, `${turn}번째 ${i}틱`);
      }
      world.drainEvents();
      expect(player.level * 1e9 + player.exp).toBeGreaterThanOrEqual(earned);
      if (!player.alive) {
        deaths++;
        world.revivePlayer();
        sound(world, '되살아남');
      }
      if (rand() < 0.1) {
        expect(save.save()).toBe(true);
        const before = growth(world);
        ({ world, save } = enter());
        expect(growth(world)).toEqual(before);
        sound(world, '재접속');
      }
    }
    expect(deaths).toBeGreaterThan(0);
  }, 60000);

  it('사냥터를 옮겨도 사냥을 다시 켤 수 있고, 새 사냥터에서 잡고 줍는다', () => {
    const world = new World(createZoneMap('forest'), seeded(5), () => 1.8e12, { classId: 'archer' });
    const roster = new Roster(new MemoryStorage());
    const made = roster.create('여행자', 'archer');
    if (!made.ok) throw new Error('만들지 못함');
    roster.write(made.id, { ...strong('archer', 900), name: '여행자' });
    new SaveGame(world, roster, made.id).load();
    for (const { id } of ZONES) {
      if (world.zone!.id !== id) expect(world.travel(id)).toBe('ok');
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
      const [kills, gold] = [world.progress[id].kills, world.player.gold];
      for (let i = 0; i < 30 * 40; i++) {
        world.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
        if (!world.player.alive) { world.revivePlayer(); world.toggleAutoHunt(); }
      }
      world.drainEvents();
      sound(world, id);
      expect(world.progress[id].kills, id).toBeGreaterThan(kills);
      expect(world.player.gold, id).toBeGreaterThan(gold);
    }
  }, 60000);
});
