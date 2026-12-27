import { describe, expect, it } from 'vitest';
import { earnedPoints, noAttributes } from '../../src/data/attributes';
import { BAG_SIZE, ITEMS, RESET_ITEM, bulkSellKind, itemDef } from '../../src/data/items';
import { MONSTERS } from '../../src/data/monsters';
import { SKILLS, trainPerSec, type SkillId } from '../../src/data/skills';
import { ZONES } from '../../src/data/zones';
import { MAX_CREDIT, TICKETS, growthMark, type LedgerEvent } from '../../src/online/growth';
import { equipSkill, investAttributes, resetAttributes, sortBag, takeOff, unequipSkill, useItem } from '../../src/systems/actions';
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
    g.run(300, 20, () => expect(g.server.last.mark).toBe(growthMark(g.world, g.world.zone!.id)));
    expect(g.server.rejects).toEqual([]);
    expect(g.server.state).toMatchObject({ level: g.world.player.level, exp: g.world.player.exp, gold: g.world.player.gold, inventory: g.world.player.inventory.items, equipped: g.world.player.inventory.equipped, nextUid: g.world.player.inventory.nextUid, progress: g.world.progress });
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

describe('숙련의 한도', () => {
  /** 무공은 쓴 횟수, 심법은 겪은 횟수를 한 번씩 센다 */
  const passive = (id: SkillId) => SKILLS[id].mode === 'passive';
  const uses = (id: SkillId, count: number) => Array.from({ length: count }, () => ['train', id, ...(passive(id) ? [0, 0, 0, 1] : [1, 0, 0, 0])]);
  const fair = (id: SkillId, sec: number) => Math.floor(sec * trainPerSec(id, passive(id) ? 'practice' : 'use'));
  it.each(['archer', 'swordsman'] as const)('%s: 끊긴 동안 처음 쓴 무공과 심법의 숙련도 흐른 시간만큼은 모두 인정하고, 그보다 많으면 거절한다', (cls) => {
    const ids = ['slots', 'passiveSlots'].flatMap((k) => (strong(cls, 200)[k] as (SkillId | null)[]).filter((id) => id !== null));
    expect(ids.length).toBeGreaterThan(3);
    for (const id of ids) {
      const s = new FakeServer(strong(cls, 200));
      s.now += 10_000;
      s.report([]);
      s.now += 110_000;
      expect([id, s.report(uses(id, fair(id, 110))).rejects]).toEqual([id, []]);
      expect(s.report(uses(id, fair(id, 110))).rejects.length).toBeGreaterThan(fair(id, 110) / 2);
    }
  });
  it('끊긴 동안 장착한 무공도 그동안의 시간만큼 인정하고, 뺐다 껴도 새로 주지 않는다', () => {
    const s = new FakeServer(strong('archer', 200));
    const [id] = s.state.slots as SkillId[];
    s.report([['skill', id, -1]]);
    s.play.train = {};
    s.now += 110_000;
    expect(s.report([['skill', id, 0], ...uses(id, fair(id, 110))]).rejects).toEqual([]);
    for (let i = 0; i < 5; i++) expect(s.report([['skill', id, -1], ['skill', id, 0], ...uses(id, 5)]).rejects.length).toBeGreaterThanOrEqual(i ? 5 : 0);
  });
});

describe('능력에 견준 처치 속도', () => {
  it('1레벨은 지옥문의 몬스터를 사냥 속도로 잡을 수 없다', () => {
    const s = new FakeServer({ ...starter(), zone: 'hellgate' });
    const { type } = ZONES.at(-1)!.monsters[0];
    s.now += 600_000;
    s.report(Array.from({ length: TICKETS }, (_, i) => ['kill', type, i + 1, i]));
    expect(s.last.changes.kills[type] ?? 0).toBeLessThanOrEqual(1);
  });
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

describe('아이템 장부', () => {
  type Stack = { uid: number; itemId: string; count: number };
  const bag = (s: FakeServer) => s.state.inventory as Stack[];
  const give = (state: ReturnType<typeof starter>, ...items: [string, number][]) => ({ ...state, inventory: [...(state.inventory as object[]), ...items.map(([itemId, count]) => ({ itemId, count, enhancementLevel: 0 }))] });
  const uid = (s: FakeServer, item: string) => bag(s).find((i) => i.itemId === item)!.uid;

  it('번호가 없던 기록에 번호를 붙여도 가진 것은 그대로다', () => {
    const state = give(starter('swordsman'), ['shoes1', 1]);
    const s = new FakeServer(state);
    const strip = (v: unknown) => (v as Stack[]).map(({ itemId, count }) => [itemId, count]);
    expect(strip(s.state.inventory)).toEqual(strip(state.inventory));
    expect((s.state.equipped as Record<string, Stack>).weapon.itemId).toBe('longsword1');
    const uids = [...bag(s), (s.state.equipped as Record<string, Stack>).weapon].map((i) => i.uid);
    expect(new Set(uids).size).toBe(uids.length);
  });
  it('장비를 차고 벗고 비법서를 익힌다. 없는 것, 다른 직업의 것, 레벨이 모자란 것은 안 된다', () => {
    const high = [...ITEMS.values()].find((i) => i.type === 'equipment' && i.slot === 'helmet' && i.level > 50)!;
    const s = new FakeServer(give(starter('archer'), ['shoes1', 1], ['longsword1', 1], ['book_flash', 1], [high.id, 1]));
    const [shoes, sword, other, tall, book] = ['shoes1', 'longsword1', 'book_flash', high.id, 'book_heavyShot'].map((i) => uid(s, i));
    expect(s.report([['use', shoes], ['off', 'shoes'], ['use', shoes], ['use', shoes], ['use', sword], ['use', other], ['use', tall], ['use', book], ['use', book], ['off', 'ring'], ['off', 'constructor'], ['use', 999], ['use', null]]).rejects.map((r) => r[0]))
      .toEqual(['item', 'class', 'class', 'level', 'item', 'invalid', 'form', 'item', 'item']);
    expect((s.state.equipped as Record<string, Stack>).shoes.uid).toBe(shoes);
    expect((s.state.skills as Record<string, { isLearned: boolean }>).heavyShot.isLearned).toBe(true);
    expect(s.last.changes.spent).toEqual({ book_heavyShot: 1 });
  });
  it('물약은 가진 만큼만 마실 수 있다', () => {
    const s = new FakeServer(starter());
    const potion = uid(s, 'hpPotion');
    expect(s.report([1, 2, 3, 4].map(() => ['drink', potion])).rejects.map((r) => r[0])).toEqual(['item']);
    expect(bag(s).some((i) => i.itemId === 'hpPotion')).toBe(false);
    expect(s.report([['drink', uid(s, 'book_heavyShot')]]).rejects).toHaveLength(1);
  });
  it('가방이 가득 차면 줍지 못하고, 자리를 만들면 주울 수 있다', () => {
    const s = new FakeServer(give(starter(), ...Array.from({ length: BAG_SIZE - 3 }, (): [string, number] => ['shoes1', 1])));
    s.play.ground = [[1, [['item', 'gloves1']]]];
    s.play.no = 1;
    expect(s.report([['pick', 1, 0]]).rejects[0][0]).toBe('full');
    expect(s.report([['sell', uid(s, 'shoes1'), 1], ['pick', 1, 0], ['pick', 1, 0]]).rejects.map((r) => r[0])).toEqual(['pick']);
    expect(bag(s).at(-1)!.itemId).toBe('gloves1');
  });
  it('주문서는 그 사냥터에서만 쓰이고, 한 장에 보스 하나다', () => {
    const s = new FakeServer(give(strong('archer', 990, 'forest'), ['scroll_forest', 2], ['scroll_field', 1]));
    s.now += 100_000;
    const [here, there, { lord }] = [uid(s, 'scroll_forest'), uid(s, 'scroll_field'), ZONES[0]];
    expect(s.report([['kill', lord.type, 1, -1], ['scroll', there], ['scroll', here], ['scroll', here], ['kill', lord.type, 2, -1], ['kill', lord.type, 3, -1]]).rejects.map((r) => r[0])).toEqual(['boss', 'zone', 'boss', 'boss']);
    expect(bag(s).find((i) => i.itemId === 'scroll_forest')!.count).toBe(1);
  });
  it('사냥하며 줍고, 마시고, 갈아입고, 팔고, 정리해도 기록이 같다', () => {
    const g = playOnline(give({ ...strong('swordsman', 60), gold: 5000 }, ['hpPotion', 99]), 9);
    const { player, shop, potions } = g.world;
    if (!potions.config.hp.on) potions.toggle('hp');
    g.world.toggleAutoHunt();
    const kinds = new Set<string>();
    g.run(400, 20, (events) => {
      for (const [kind] of events) kinds.add(kind);
      expect(g.server.rejects).toEqual([]);
      expect(g.server.state).toMatchObject({ inventory: player.inventory.items, equipped: player.inventory.equipped, nextUid: player.inventory.nextUid, gold: player.gold });
      const gear = player.inventory.items.find((i) => itemDef(i.itemId).type === 'equipment');
      if (gear) useItem(player, gear.uid);
      const junk = player.inventory.items.find((i) => bulkSellKind(itemDef(i.itemId)) === 'normal');
      if (junk) shop.sellMany([{ uid: junk.uid, count: junk.count }]);
      sortBag(player);
      takeOff(player, 'ring');
    });
    expect([...kinds].sort()).toEqual(expect.arrayContaining(['drink', 'kill', 'off', 'pick', 'sells', 'sort', 'use']));
  }, 60_000);
});

describe('능력치 장부', () => {
  const plan = (over: object) => ({ ...noAttributes(), ...over });
  it('받은 포인트 안에서만 투자할 수 있다', () => {
    const s = new FakeServer({ ...starter(), level: 11 });
    expect(earnedPoints(11)).toBe(30);
    const bad: unknown[] = [null, 5, {}, { agi: 1 }, plan({}), plan({ agi: 31 }), plan({ agi: -5, str: 6 }), plan({ agi: 0.5 }), plan({ agi: '3' }), plan({ agi: NaN }), plan({ agi: 1e308 })];
    expect(s.report(bad.map((p) => ['invest', p])).rejects).toHaveLength(bad.length);
    expect(s.state.attributes).toEqual(noAttributes());
    expect(s.report([['invest', plan({ agi: 20, extra: 999 })], ['invest', plan({ vit: 10 })], ['invest', plan({ vit: 1 })]]).rejects.map((r) => r[0])).toEqual(['points']);
    expect(s.state.attributes).toEqual(plan({ agi: 20, vit: 10 }));
  });
  it('레벨이 오른 만큼 서버가 포인트를 더 준다', () => {
    const s = new FakeServer(starter());
    expect(s.report([['invest', plan({ agi: 1 })]]).rejects).toHaveLength(1);
    s.now += 20_000;
    s.report(Array.from({ length: 12 }, (_, i) => [rabbit(i + 1), ['pick', i + 1, 0]]).flat());
    const points = earnedPoints(s.state.level as number);
    expect(s.report([['invest', plan({ agi: points })], ['invest', plan({ agi: 1 })]]).rejects).toHaveLength(1);
    expect(s.state.attributes).toEqual(plan({ agi: points }));
  });
  it('환골탈태단이 있어야 되돌릴 수 있고, 한 번에 하나가 사라진다. 기기의 기록과 같다', () => {
    const base = starter();
    const g = playOnline({ ...base, level: 11, inventory: [...(base.inventory as object[]), { itemId: RESET_ITEM, count: 1, enhancementLevel: 0 }] }, 2);
    const { player } = g.world;
    const pill = player.inventory.items.find((i) => i.itemId === RESET_ITEM)!.uid;
    expect(investAttributes(player, plan({ agi: 30 }), () => true)).toBe('ok');
    expect(resetAttributes(player, pill, () => true)).toBe('ok');
    expect(investAttributes(player, plan({ vit: 30 }), () => true)).toBe('ok');
    const answer = g.sync();
    expect([answer.rejects, answer.mark]).toEqual([[], growthMark(g.world, 'forest')]);
    expect(g.server.state.attributes).toEqual(plan({ vit: 30 }));
    expect(g.server.report([['reset', pill], ['reset', 1]]).rejects).toHaveLength(2);
    expect(g.server.state.attributes).toEqual(plan({ vit: 30 }));
  });
});

describe('무공 장부', () => {
  const skilled = () => new FakeServer(strong('archer', 60, 'forest'));
  const mastery = (s: FakeServer, id: string) => (s.state.skills as Record<string, { mastery: number }>)[id].mastery;
  it('익힌 무공만, 맞는 칸에만 장착한다', () => {
    const s = skilled();
    const before = JSON.stringify([s.state.slots, s.state.passiveSlots]);
    expect(s.report([['skill', 'skyStep', 0], ['skill', 'flash', 0], ['skill', 'heavyShot', 9], ['skill', 'heavyShot', 0.5], ['skill', 'none', 0], ['skill', '__proto__', 0], ['skill', 'skyStep', -1]]).rejects).toHaveLength(7);
    expect(JSON.stringify([s.state.slots, s.state.passiveSlots])).toBe(before);
    expect(s.report([['skill', 'heavyShot', -1], ['skill', 'heavyShot', 2]]).rejects).toEqual([]);
    expect((s.state.slots as string[])[2]).toBe('heavyShot');
  });
  it('숙련도는 재사용 시간 안에서 가능한 만큼만 오른다', () => {
    const s = skilled();
    const entered = s.now;
    s.report([['skill', 'heavyShot', -1]]);
    s.now += 61_000;
    expect(s.report([['train', 'heavyShot', 1, 0, 0, 0]]).rejects[0][0]).toBe('unequipped');
    s.report([['skill', 'heavyShot', 0]]);
    const start = mastery(s, 'heavyShot');
    expect(s.report([['train', 'heavyShot', 999, 0, 0, 0], ['train', 'heavyShot', -1, 0, 0, 0], ['train', 'heavyShot', 1], ['train', 'skyStep', 1, 0, 0, 0], ['train', 'heavyShot', 0, 0, 0, 1], ['train', 'insight', 1, 0, 0, 0]]).rejects.map((r) => r[0]))
      .toEqual(['fast', 'form', 'form', 'unlearned', 'fast', 'fast']);
    expect(mastery(s, 'heavyShot')).toBe(start);
    // 한 시간이 지난 것처럼 되풀이해도, 들어온 때부터 재사용 시간(6초)마다 한 번꼴을 넘지 못한다.
    let used = 0;
    for (let t = 0; t < 180; t++) {
      s.now += 20_000;
      while (s.report([['train', 'heavyShot', 1, 0, 0, 0]]).rejects.length === 0) used++;
    }
    const fair = (s.now - entered) / 1000 / 6;
    expect(used).toBeLessThanOrEqual(fair + 5);
    expect(used).toBeGreaterThan(fair - 5);
  });
  it('무공을 바꿔 가며 사냥해도 숙련도가 기기와 같고 거절되지 않는다', () => {
    const g = playOnline(strong('archer', 200), 4);
    const { player } = g.world;
    g.world.toggleAutoHunt();
    let n = 0;
    g.run(300, 10, () => {
      expect(g.server.rejects).toEqual([]);
      expect(g.server.last.mark).toBe(growthMark(g.world, g.world.zone!.id));
      if (n++ % 2) equipSkill(player, 'heavyShot', n % 3);
      else unequipSkill(player, 'heavyShot');
    });
    expect(mastery(g.server, 'heavyShot')).toBeGreaterThan(0);
    expect(mastery(g.server, 'heavyShot')).toBe(player.skills.states.heavyShot.mastery);
  }, 60_000);
});
