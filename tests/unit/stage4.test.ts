import { describe, expect, it } from 'vitest';
import { Player } from '../../src/characters/Player';
import { equipmentStats } from '../../src/characters/Inventory';
import { ENHANCE, ENHANCE_ITEM, ENHANCED_STATS, MAX_ENHANCE, enhanceQuote, enhanceable, stackName } from '../../src/data/enhance';
import { ITEMS, itemDef, sellPrice } from '../../src/data/items';
import { PEDLAR_MS, checkPedlar, pedlarGear, pedlarPeriod, rollRestock, type PedlarGood } from '../../src/data/pedlar';
import { STAT_KEYS } from '../../src/data/stats';
import { checkForge, forge } from '../../src/systems/forge';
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
  it('확률은 정해 준 표와 같다', () => {
    expect(ENHANCE.map((s) => s.chance)).toEqual([1, 1, 1, 0.7, 0.7, 0.7, 0.4, 0.4, 0.4, 0.2]);
    expect(MAX_ENHANCE).toBe(10);
    ENHANCE.forEach((s, i) => expect(s.bonus).toBeGreaterThan(i ? ENHANCE[i - 1].bonus : 0));
  });
  it('단계마다 2만 번 시도하면 정한 확률만큼 성공한다', () => {
    const rand = seededRandom(1234);
    ENHANCE.forEach(({ chance }, level) => {
      const { player, uid } = smith(level);
      const N = 20_000;
      let won = 0;
      for (let i = 0; i < N; i++) {
        const { result, done } = forge(player, uid, level, rand);
        expect(result).toBe('ok');
        if (done!.success) won++;
        const stack = player.inventory.find(uid)!;
        expect(stack.enhancementLevel).toBe(level + (done!.success ? 1 : 0));
        stack.enhancementLevel = level;
        player.gold = 1e12;
        player.inventory.add(ENHANCE_ITEM, done!.iron);
      }
      // 표준편차의 네 배
      expect(Math.abs(won / N - chance)).toBeLessThanOrEqual(4 * Math.sqrt((chance * (1 - chance)) / N));
    });
  });
  it('실패해도 장비와 단계가 남고 골드와 운철만 줄어든다', () => {
    const { player, uid } = smith(9);
    const quote = enhanceQuote({ itemId: 'bow3', enhancementLevel: 9 })!;
    const { done } = forge(player, uid, 9, () => 0.2);
    expect(done).toMatchObject({ success: false, from: 9, to: 9 });
    expect(player.inventory.find(uid)!.enhancementLevel).toBe(9);
    expect(player.gold).toBe(1e12 - quote.gold);
    expect(player.inventory.countOf(ENHANCE_ITEM)).toBe(9000 - quote.iron);
    expect(forge(player, uid, 9, () => 0.19999).done!.success).toBe(true);
    expect(checkForge(player, uid)).toBe('max');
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
