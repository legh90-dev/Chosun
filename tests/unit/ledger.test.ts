import { describe, expect, it } from 'vitest';
import { itemDef } from '../../src/data/items';
import { MONSTERS } from '../../src/data/monsters';
import { ZONES } from '../../src/data/zones';
import { MAX_CREDIT, TICKETS, growthMark, type LedgerEvent } from '../../src/online/growth';
import { FakeServer, playOnline, starter, strong } from '../helpers/ledger';

/** 서버가 연 첫 표로 토끼를 잡는다 */
const rabbit = (no: number, ticket = no - 1): LedgerEvent => ['kill', 'rabbit', no, ticket];

describe('경험치 장부', () => {
  it('잡고 주우면 서버가 정한 만큼 오르고 레벨도 서버가 올린다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    const kills = Array.from({ length: 12 }, (_, i) => [rabbit(i + 1), ['pick', i + 1, 0] as LedgerEvent]).flat();
    expect(s.report(kills).rejects).toEqual([]);
    expect(s.last.changes.exp).toBe(12 * Math.round(MONSTERS.rabbit.exp));
    expect(s.state.level).toBeGreaterThan(1);
  });
  it('같은 처치와 같은 전리품은 두 번 세지 않는다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    expect(s.report([rabbit(1), ['pick', 1, 0], ['pick', 1, 0], rabbit(1, 1), rabbit(2, 0)]).rejects.map((r) => r[0])).toEqual(['pick', 'repeat', 'ticket']);
    const { exp } = s.state;
    s.report([['pick', 1, 0]]);
    expect(s.state.exp).toBe(exp);
  });
  it('꾸며 낸 것은 받지 않는다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    const before = JSON.stringify(s.state);
    const bad: unknown[] = [null, 'x', [], ['exp', 999], ['constructor'], ['__proto__'], ['kill'], ['kill', '__proto__', 1, 0], ['kill', 'imugi', 1, -1], ['kill', 'demon', 1, 0], ['kill', 'rabbit', 1.5, 0], ['kill', 'rabbit', 1, TICKETS],
      ['kill', 'fightingCock', 1, -1], ['boss', 'fightingCock'], ['boss', 'rabbit'], ['pick', 1, 0], ['pick', null, null], ['zone', 'nowhere'], ['zone', 'forest']];
    expect(s.report(bad).rejects).toHaveLength(bad.length);
    expect(JSON.stringify(s.state)).toBe(before);
  });
  it('기기가 보낸 시간이 아니라 서버 시계로 잡을 수 있는 만큼만 인정한다', () => {
    const s = new FakeServer(starter());
    const flood = (from: number) => Array.from({ length: TICKETS }, (_, i) => rabbit(from + i, -1));
    const accepted = () => s.last.changes.kills.rabbit ?? 0;
    s.report(flood(1));
    const burst = accepted();
    expect(burst).toBeLessThan(20);
    s.report(flood(1000));
    expect(accepted()).toBe(0);
    s.now += 3600_000;
    s.report(Array.from({ length: 2000 }, (_, i) => rabbit(5000 + i, -1)));
    expect(accepted()).toBeLessThanOrEqual(MAX_CREDIT / 0.6);
  });
  it('보스는 조건을 채워 나타난 것만, 한 번만 잡을 수 있다', () => {
    const s = new FakeServer(strong('archer', 60, 'forest'));
    const { midBoss } = ZONES[0];
    let no = 0;
    const hunt = (n: number) => { s.now += n * 2000; return s.report(Array.from({ length: n }, () => ['kill', 'rabbit', ++no, s.play.used.rabbit?.[0] === undefined ? no - 1 : s.play.used.rabbit[0] + ((no - 1) % n)])); };
    // 표 가운데 준보스가 나타날 차례인 것에서 멈춘다.
    const lucky = () => s.play.boss.due;
    for (let i = 0; i < 2000 && !(lucky() && s.play.boss.kills >= midBoss.minKills); i++) hunt(1);
    expect(lucky()).toBe(true);
    s.now += 60_000;
    expect(s.report([['boss', midBoss.type], ['kill', midBoss.type, ++no, -1], ['kill', midBoss.type, ++no, -1]]).rejects.map((r) => r[0])).toEqual(['boss']);
    expect(s.state.progress).toMatchObject({ forest: { bossKills: 1, towardLord: 1 } });
    // 대기 시간이 지나기 전에는 조건을 채워도 나타나지 않는다.
    s.play.boss.due = true;
    s.play.boss.kills = 99;
    s.now += 30_000;
    expect(s.report([['boss', midBoss.type]]).rejects[0][0]).toBe('soon');
  });
});

describe('실제 사냥과 서버의 장부', () => {
  const cases = [['archer', 1], ['swordsman', 1], ['archer', 300], ['swordsman', 700], ['archer', 990], ['swordsman', 990]] as const;
  it.each(cases)('%s %i레벨: 정상 사냥은 하나도 거절되지 않고 기록이 같다', (cls, level) => {
    const g = playOnline(level === 1 ? starter(cls) : strong(cls, level), level);
    g.world.toggleAutoHunt();
    g.run(300);
    expect(g.server.rejects).toEqual([]);
    expect(g.server.state).toMatchObject({ level: g.world.player.level, exp: g.world.player.exp, gold: g.world.player.gold, progress: g.world.progress });
    expect(g.server.play.no).toBeGreaterThan(30);
  }, 60_000);
  it('강한 캐릭터가 약한 사냥터를 휩쓸어도 거절되지 않는다', () => {
    for (const cls of ['archer', 'swordsman'] as const) {
      const g = playOnline(strong(cls, 990, 'forest'), 3);
      g.world.toggleAutoHunt();
      let low = Infinity;
      g.run(300, 10, () => (low = Math.min(low, g.server.play.credit)));
      expect(g.server.rejects).toEqual([]);
      expect(low).toBeGreaterThan(5);
    }
  }, 60_000);
});

describe('골드 장부', () => {
  const rich = (gold: number, cls: 'archer' | 'swordsman' = 'archer') => new FakeServer({ ...starter(cls), gold });
  const count = (s: FakeServer, item: string) => (s.state.inventory as { itemId: string; count: number }[]).reduce((n, i) => n + (i.itemId === item ? i.count : 0), 0);
  it('주운 골드는 서버가 정한 액수다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    const [ticket] = s.tickets().rabbit!;
    s.report([rabbit(1), ['pick', 1, 1], ['pick', 1, 1]]);
    expect(s.state.gold).toBe(ticket.gold);
    expect(s.last.changes.gold).toEqual({ hunt: ticket.gold });
  });
  it('물건을 사면 값만큼 줄고, 모자라면 아무것도 바뀌지 않는다', () => {
    const s = rich(1000);
    const { price } = itemDef('hpPotion');
    expect(s.report([['buy', 'hpPotion', price, null, 5]]).rejects).toEqual([]);
    expect([s.state.gold, count(s, 'hpPotion')]).toEqual([1000 - price * 5, 8]);
    const before = JSON.stringify(s.state);
    expect(s.report([['buy', 'hpPotion', price, null, 90]]).rejects.map((r) => r[0])).toEqual(['gold']);
    expect(JSON.stringify(s.state)).toBe(before);
  });
  it('값, 수량, 상품을 속일 수 없다', () => {
    const s = rich(1000);
    const before = JSON.stringify(s.state);
    const bad: unknown[] = [['buy', 'hpPotion', 1, null, -5], ['buy', 'hpPotion', 1, null, 0.5], ['buy', 'hpPotion', 1, null, 1e9], ['buy', 'hpPotion', 1, null, '1'], ['buy', 'nothing', 1, null, 1], ['buy', 'hpPotion', 1, 0, 1], ['buy', 'hpPotion', 1, 'x', 1],
      ['buy', 'book_volley', 1, 0, 1], ['buy', null, 1, null, 1], ['sell', 999, 1], ['sell', 2, -1], ['sell', 2, 99], ['sell', 2, null], ['sells', [], false], ['sells', [[2, 1], [2, 1]], false], ['sells', 'x', true], ['sells', [[1, 1]], false], ['sells', [[null, 1]], true]];
    expect(s.report(bad).rejects).toHaveLength(bad.length);
    expect(JSON.stringify(s.state)).toBe(before);
    // 고정 상품은 기기가 적은 값이 아니라 정해진 값을 받는다.
    s.report([['buy', 'hpPotion', 1, null, 1]]);
    expect(s.state.gold).toBe(1000 - itemDef('hpPotion').price);
  });
  it('진열된 랜덤 상품은 그 값에 한 번만 살 수 있고, 갱신은 서버 시각으로만 된다', () => {
    const s = rich(1e9);
    s.restock();
    const random = (s.state.shop as { random: { itemId: string; price: number }[] }).random;
    expect(random.length).toBeGreaterThan(0);
    const [{ itemId, price }] = random;
    expect(s.report([['buy', itemId, price - 1, 0, 1], ['buy', itemId, price, 0, 1], ['buy', itemId, price, 0, 1]]).rejects.map((r) => r[0])).toEqual(['invalid', expect.stringMatching(/sold|learned/)]);
    expect(s.state.gold).toBe(1e9 - price);
    const kept = JSON.stringify(s.state.shop);
    s.now += 1000;
    s.restock();
    expect(JSON.stringify(s.state.shop)).toBe(kept);
    s.now += 24 * 3600_000;
    s.restock();
    expect(JSON.stringify(s.state.shop)).not.toBe(kept);
  });
  it('기기의 상점에서 사고판 것이 서버와 같다', () => {
    const g = playOnline({ ...starter(), gold: 5000 }, 1);
    const { shop, player } = g.world;
    const fixed = shop.offers('goods').fixed[0];
    expect(shop.buy(fixed, 7)).toBe('ok');
    shop.sell(player.inventory.items.find((i) => i.itemId === 'hpPotion')!.uid, 2);
    shop.sellMany([{ uid: player.inventory.items.find((i) => i.itemId === 'mpPotion')!.uid, count: 1 }]);
    const answer = g.sync();
    expect([answer.events.length, answer.rejects]).toEqual([3, []]);
    expect(answer.mark).toBe(growthMark(g.world, g.world.zone!.id));
    expect(g.server.state.gold).toBe(player.gold);
  });
});
