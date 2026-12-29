import { describe, expect, it } from 'vitest';
import { Player } from '../../src/characters/Player';
import { equipmentStats } from '../../src/characters/Inventory';
import { ENHANCE, ENHANCE_BONUS, ENHANCE_ITEM, ENHANCED_STATS, MAX_ENHANCE, enhanceQuote, enhanceable, stackName } from '../../src/data/enhance';
import { ITEMS, itemDef, sellPrice } from '../../src/data/items';
import { PEDLAR_MS, checkPedlar, pedlarGear, pedlarPeriod, rollRestock, type PedlarGood } from '../../src/data/pedlar';
import { STAT_KEYS } from '../../src/data/stats';
import { checkForge, forge } from '../../src/systems/forge';
import { restorePlayer, snapshot } from '../../src/systems/save';
import { LocalTown } from '../../src/systems/localTown';
import { seededRandom } from '../../src/systems/math';
import { createZoneMap } from '../../src/data/gameMap';
import { World } from '../../src/systems/World';

const smith = (level = 0, item = 'bow3') => {
  const player = new Player({ x: 0, y: 0 });
  player.gold = 1e12;
  player.inventory.add(ENHANCE_ITEM, 9000);
  const stack = player.inventory.put({ itemId: item, count: 1, enhancementLevel: level })!;
  return { player, uid: player.inventory.items.find((i) => i.itemId === item)!.uid, stack };
};
const gear = [...ITEMS.values()].filter((i) => i.type === 'equipment');

describe('장비 강화', () => {
  it('+7까지 정해 준 확률이고, +3까지는 실패가 없으며 그 위의 실패는 모두 부서진다', () => {
    expect(ENHANCE.map((s) => s.chance)).toEqual([1, 1, 1, 0.7, 0.7, 0.7, 0.4]);
    expect(ENHANCE.map((s) => s.breaks)).toEqual([false, false, false, true, true, true, true]);
    expect(MAX_ENHANCE).toBe(7);
    for (const { chance, breaks } of ENHANCE) expect(breaks).toBe(chance < 1);
  });
  it('단계마다 2만 번 시도하면 정한 확률만큼 성공하고, 나머지는 장비가 사라진다', () => {
    const rand = seededRandom(1234);
    ENHANCE.forEach(({ chance }, level) => {
      const { player } = smith(level);
      const N = 20_000;
      let won = 0;
      for (let i = 0; i < N; i++) {
        const { uid } = player.inventory.items.find((s) => s.itemId === 'bow3')!;
        const { result, done } = forge(player, uid, level, rand);
        expect(result).toBe('ok');
        const stack = player.inventory.find(uid);
        if (done!.success) {
          won++;
          expect(stack!.enhancementLevel).toBe(level + 1);
          stack!.enhancementLevel = level;
        } else {
          expect([stack, done!.broken, level >= 3]).toEqual([undefined, true, true]);
          player.inventory.put({ itemId: 'bow3', count: 1, enhancementLevel: level });
        }
        player.gold = 1e12;
        player.inventory.add(ENHANCE_ITEM, done!.iron);
      }
      // 표준편차의 네 배
      expect(Math.abs(won / N - chance)).toBeLessThanOrEqual(4 * Math.sqrt((chance * (1 - chance)) / N));
    });
  });
  it('+3까지는 가장 나쁜 수를 뽑아도 성공한다', () => {
    const { player, uid } = smith();
    for (let level = 0; level < 3; level++) expect(forge(player, uid, level, () => 0.9999999999).done).toMatchObject({ success: true, broken: false, to: level + 1 });
  });
  it('강화할 수 있는 모든 장비가 +3까지는 어떤 수를 뽑아도 남고, +4부터의 실패는 부서지며, +7부터는 시도조차 되지 않는다', () => {
    const gears = [...ITEMS.values()].filter((d) => enhanceable(d.id));
    expect(gears.length).toBeGreaterThan(50);
    for (const { id } of gears) for (let level = 0; level <= 10; level++) for (const roll of [0, 0.3999, 0.4, 0.6999, 0.7, 0.999999]) {
      const p = new Player({ x: 1, y: 1 });
      p.gold = 1e12;
      p.inventory.items.length = 0;
      p.inventory.put({ itemId: id, count: 1, enhancementLevel: level });
      p.inventory.add(ENHANCE_ITEM, 100);
      const { result, done } = forge(p, p.inventory.items[0].uid, level, () => roll);
      const left = p.inventory.items.find((i) => i.itemId === id)?.enhancementLevel ?? null;
      const wins = level < 3 || roll < (level < 6 ? 0.7 : 0.4);
      expect([id, level, roll, result, left]).toEqual([id, level, roll, level >= 7 ? 'max' : 'ok', level >= 7 ? level : wins ? level + 1 : null]);
      expect(p.gold === 1e12 && p.inventory.countOf(ENHANCE_ITEM) === 100).toBe(level >= 7);
      if (done) expect([1e12 - p.gold, 100 - p.inventory.countOf(ENHANCE_ITEM)]).toEqual([done.gold, done.iron]);
    }
  });

  it('+4부터 실패하면 그 장비만 사라지고, 성공했을 때와 같은 골드와 운철을 쓴다', () => {
    for (const level of [3, 4, 5, 6]) {
      const [a, b] = [smith(level), smith(level)];
      const twin = a.player.inventory.put({ itemId: 'bow3', count: 1, enhancementLevel: level, bound: true });
      expect(twin).toBeTruthy();
      const quote = enhanceQuote({ itemId: 'bow3', enhancementLevel: level })!;
      const { done } = forge(a.player, a.uid, level, () => ENHANCE[level].chance);
      expect(done).toMatchObject({ success: false, broken: true, from: level, to: level });
      expect(a.player.inventory.find(a.uid)).toBeUndefined();
      expect(a.player.inventory.items.filter((i) => i.itemId === 'bow3').map((i) => [i.enhancementLevel, i.bound])).toEqual([[level, true]]);
      expect(forge(b.player, b.uid, level, () => ENHANCE[level].chance - 1e-9).done).toMatchObject({ success: true, broken: false, to: level + 1 });
      for (const { player } of [a, b]) expect([player.gold, player.inventory.countOf(ENHANCE_ITEM)]).toEqual([1e12 - quote.gold, 9000 - quote.iron]);
      expect(checkForge(a.player, a.uid)).toBe('missing');
    }
  });
  it('차고 있던 장비가 부서지면 칸이 비고 능력치도 곧바로 빠진다', () => {
    const { player, uid } = smith(5);
    player.level = itemDef('bow3').level;
    player.refreshStats();
    const bare = { ...player.stats };
    player.inventory.equip(uid);
    player.refreshStats();
    expect(player.stats.attack).toBeGreaterThan(bare.attack);
    expect(forge(player, uid, 5, () => 0.99).done!.broken).toBe(true);
    expect(player.inventory.equipped.weapon).toBeNull();
    expect(player.stats).toEqual(bare);
  });
  it('+7과 그 위의 장비는 강화할 수 없고 아무것도 쓰지 않는다', () => {
    for (const level of [7, 8, 9, 10]) {
      const { player, uid } = smith(level);
      expect(enhanceQuote({ itemId: 'bow3', enhancementLevel: level })).toBeNull();
      expect(forge(player, uid, level, () => 0)).toEqual({ result: 'max', done: null });
      expect([player.inventory.find(uid)!.enhancementLevel, player.gold, player.inventory.countOf(ENHANCE_ITEM)]).toEqual([level, 1e12, 9000]);
    }
  });
  it('이미 있던 +8~+10은 저장하고 불러와도 단계와 능력치가 그대로이고 입을 수 있다', () => {
    expect(ENHANCE_BONUS).toEqual([0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.22, 0.26, 0.3, 0.4]);
    for (const level of [8, 9, 10]) {
      const { player, uid } = smith(level);
      player.level = itemDef('bow3').level;
      expect(player.inventory.equip(uid)).toBe(true);
      player.refreshStats();
      const saved = JSON.parse(JSON.stringify(player.inventory.equipped.weapon)) as Record<string, unknown>;
      const world = new World(createZoneMap('forest'));
      const data = { ...snapshot(world), level: player.level, equipped: { weapon: saved } };
      restorePlayer(world.player, data);
      const back = world.player;
      expect(back.inventory.equipped.weapon).toMatchObject({ itemId: 'bow3', enhancementLevel: level });
      expect(back.stats.attack).toBeCloseTo(player.stats.attack, 6);
      const [plain, high] = [0, level].map((enhancementLevel) => equipmentStats({ uid: 1, itemId: 'bow3', count: 1, enhancementLevel }));
      expect(high.attack! / plain.attack!).toBeCloseTo(1 + ENHANCE_BONUS[level], 6);
    }
  });
  it('모든 장비의 비용은 단계가 오를수록 비싸고, 강화해서 팔아 이득을 볼 수 없다', () => {
    for (const def of gear) {
      let last = 0;
      for (let level = 0; level < MAX_ENHANCE; level++) {
        const q = enhanceQuote({ itemId: def.id, enhancementLevel: level })!;
        expect(q.gold).toBeGreaterThan(last);
        expect(Number.isSafeInteger(q.gold) && Number.isSafeInteger(q.iron) && q.iron > 0).toBe(true);
        last = q.gold;
      }
    }
    expect(sellPrice(itemDef('bow3'))).toBeLessThan(itemDef('bow3').price);
  });
  it('공격, 방어, HP, 내력만 오르고 확률과 속도는 그대로다', () => {
    for (const def of gear) {
      const [a, b] = [0, 10].map((enhancementLevel) => equipmentStats({ uid: 1, itemId: def.id, count: 1, enhancementLevel }));
      for (const k of STAT_KEYS) expect(b[k] ?? 0).toBeCloseTo((a[k] ?? 0) * (ENHANCED_STATS.has(k) ? 1.4 : 1), 6);
      if (!enhanceable(def.id)) expect(b).toEqual(a);
    }
  });
  it('이름 앞에 단계를 붙인다', () => {
    expect(stackName({ itemId: 'bow3', enhancementLevel: 0 })).toBe(itemDef('bow3').name);
    expect(stackName({ itemId: 'bow3', enhancementLevel: 7 })).toBe(`+7 ${itemDef('bow3').name}`);
  });
});

describe('보따리상', () => {
  it('10만 번 입고해도 전설은 많아야 하나이고 정한 확률만큼만 나온다', () => {
    const rand = seededRandom(77);
    const N = 100_000;
    let [hero, legend] = [0, 0];
    for (let i = 0; i < N; i++) {
      const goods = rollRestock(rand);
      const grades = goods.map((g) => itemDef(g.itemId).grade);
      const legends = goods.filter((_, n) => grades[n] === 'legend');
      if (legends.length > 1 || legends.some((g) => g.total !== 1 || g.each !== 1)) throw new Error('전설이 둘');
      if (new Set(goods.map((g) => g.slot)).size !== goods.length || goods.some((g) => !(g.price > 0) || g.total < 1 || g.each > g.total)) throw new Error('이상한 상품');
      hero += goods.some((g) => g.slot === 7) ? 1 : 0;
      legend += legends.length;
    }
    expect(Math.abs(hero / N - 0.5)).toBeLessThan(0.007);
    expect(Math.abs(legend / N - 0.03)).toBeLessThan(0.0025);
  });
  it('어느 구간에나 상품이 있고, 사서 되팔아 이득을 볼 수 없다', () => {
    for (const [grade, bands] of [['rare', [[1, 150], [151, 450], [451, 1000]]], ['hero', [[1, 300], [301, 650], [651, 1000]]], ['legend', [[1, 300], [301, 650], [651, 1000]]]] as const) for (const [min, max] of bands) expect(pedlarGear(grade, min, max).length).toBeGreaterThan(0);
    const rand = seededRandom(5);
    for (let i = 0; i < 2000; i++) for (const g of rollRestock(rand)) expect(sellPrice(itemDef(g.itemId))).toBeLessThan(g.price);
  });
  it('한국 시각 03, 09, 15, 21시에 바뀐다', () => {
    for (const hour of ['03', '09', '15', '21']) {
      const at = Date.parse(`2026-12-27T${hour}:00:00+09:00`);
      expect(pedlarPeriod(at)).toBe(pedlarPeriod(at - 1) + 1);
      expect(at % PEDLAR_MS).toBe(0);
    }
  });
  it('살 수 없는 까닭을 가린다', () => {
    const player = new Player({ x: 0, y: 0 });
    player.gold = 100;
    const good: PedlarGood = { slot: 1, itemId: 'starIron', price: 50, total: 5, each: 3, left: 4, mine: 1 };
    const ask = (count: number, seen = 50, g: PedlarGood | undefined = good) => checkPedlar(player, g, count, seen);
    expect([ask(1), ask(2), ask(3), ask(5), ask(1, 40), ask(0), checkPedlar(player, undefined, 1, 50)]).toEqual(['ok', 'ok', 'limit', 'sold_out', 'changed', 'changed', 'closed']);
    player.gold = 99;
    expect(ask(2)).toBe('gold');
  });
});

describe('혼자 하는 시험판의 마을', () => {
  const start = () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    const world = new World(createZoneMap('forest'));
    world.player.gold = 1e9;
    let now = PEDLAR_MS * 100 + 5;
    const open = () => new LocalTown(world, store, () => undefined, seededRandom(3), () => now);
    return { world, open, later: (ms: number) => (now += ms) };
  };
  it('다시 열어도 재고가 이어지고 여섯 시간 뒤에 바뀐다', async () => {
    const { world, open, later } = start();
    const { pedlar } = await open().pedlar(null);
    const g = pedlar.goods[0];
    expect((await open().pedlar({ period: pedlar.period, slot: g.slot, count: 2, price: g.price })).result).toBe('ok');
    expect(world.player.gold).toBe(1e9 - g.price * 2);
    expect((await open().pedlar(null)).pedlar.goods[0]).toMatchObject({ left: g.total - 2, mine: 2 });
    later(PEDLAR_MS);
    expect((await open().pedlar({ period: pedlar.period, slot: g.slot, count: 1, price: g.price })).result).toBe('closed');
    expect((await open().pedlar(null)).pedlar.goods[0]).toMatchObject({ left: g.total, mine: 0 });
  });
  it('글을 쓰고 고치고 찾고 지운다', async () => {
    const { board } = start().open();
    const draft = { board: 'free' as const, title: '제목', body: '내용', pinned: false, offer: null };
    const id = await board.write(draft, 'r');
    await board.edit(id, { ...draft, title: '새 제목' });
    expect((await board.list({ board: 'free', page: 1, search: '새 제', onlyOpen: false })).total).toBe(1);
    await board.remove(id);
    await expect(board.read(id)).rejects.toMatchObject({ code: 'missing' });
    expect((await board.list({ board: 'notice', page: 1, search: '', onlyOpen: false })).rows[0].pinned).toBe(true);
  });
});
