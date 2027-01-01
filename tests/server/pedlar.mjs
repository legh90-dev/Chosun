/** 보따리상의 공통 재고를 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:pedlar */
import { randomUUID } from 'node:crypto';
import { kit } from './town-kit.mjs';
import { playWith } from './playkit.mjs';

const { check, db, pool, rpc, person, make, row, enter, fill, rested, have, send, session, reason, play, end } = await kit('pedlar', 25452);
try {
  // 시험하는 사이에 입고 시각을 넘지 않게 한다.
  const H6 = 6 * 60 * 60 * 1000;
  const wait = H6 - (Date.now() % H6);
  if (wait < 45_000) await new Promise((r) => setTimeout(r, wait + 1000));
  const people = [];
  for (let i = 0; i < 12; i++) {
    const who = await person(`buyer${i}`);
    const id = await make(who, `손님${i}`, i % 2 ? 'swordsman' : 'archer');
    await enter(who, id);
    await fill(id, [], 10_000_000);
    people.push({ who, id });
  }
  const [a, b, c] = people;
  const look = (p, deps = play) => deps(p.who, { op: 'pedlar', v: 16, character: p.id });
  const buy = (p, g, count = 1, o = {}, price = g.price) => send(p.who, p.id, 'pedlar', { slot: g.slot, period: o.period ?? shelf.period, count, price }, o);
  const goods = async () => (await pool.query('select * from private.pedlar_goods order by period, slot')).rows;

  // --- 입고 ---
  const views = await Promise.all(people.map((p) => look(p)));
  const shelf = views[0].pedlar;
  const face = (v) => JSON.stringify([v.pedlar.period, v.pedlar.next, v.pedlar.goods]);
  check('열두 명이 한꺼번에 처음 열어도 입고는 한 번이고 모두 같은 상품을 본다', views.every((v) => face(v) === face(views[0])) && (await pool.query('select count(*)::int as n from private.pedlar_visits')).rows[0].n === 1 && shelf.goods.length >= 6);
  check('다음 입고는 여섯 시간 간격의 정해진 시각이다', shelf.next % H6 === 0 && shelf.next - shelf.now <= H6 && shelf.next > shelf.now && shelf.period === Math.floor(shelf.now / H6));
  check('다른 난수로 다시 열어도 상품이 바뀌지 않는다', face(await look(a, playWith(db, () => 0))) === face(views[0]));
  const forced = await rpc('service_role', null, 'pedlar_open', { who: a.who, new_period: shelf.period, goods: [{ slot: 9, itemId: 'bow6', price: 1, total: 99, each: 99 }] });
  check('이미 열린 입고에는 상품을 더 넣을 수 없다', JSON.stringify(forced.goods) === JSON.stringify(shelf.goods));
  await rpc('service_role', null, 'pedlar_open', { who: a.who, new_period: shelf.period + 1, goods: [{ slot: 1, itemId: 'bow6', price: 1, total: 99, each: 99 }] });
  check('다음 입고를 미리 정할 수 없다', (await goods()).every((g) => Number(g.period) === shelf.period));
  const names = [['pedlar_view', { who: a.who }], ['pedlar_open', { who: a.who, new_period: shelf.period, goods: [] }], ['pedlar_load', { who: a.who, character_id: a.id, play_session: session[a.id], request: randomUUID() }], ['pedlar_commit', { who: a.who, character_id: a.id, play_session: session[a.id], base_rev: 1, base_seq: 0, at_ms: 1, new_state: {}, new_play: {}, request: randomUUID(), buy_period: 1, buy_slot: 1, buy_count: 1 }]];
  const denied = await Promise.all(['anon', 'authenticated'].flatMap((role) => names.map(([n, args]) => reason(rpc(role, a.who, n, args)))));
  check('기기가 입고와 구매 함수를 바로 부를 수 없다', denied.every((m) => /permission denied/.test(m ?? '')), denied.join('|'));

  // --- 구매 ---
  const iron = shelf.goods.find((g) => g.itemId === 'starIron');
  const got = await buy(a, iron, 3);
  const s = (await row(a.id)).state;
  check('사면 골드를 내고 아이템을 받으며 재고가 바로 준다', got.result === 'ok' && have(s, 'starIron') === 3 && s.gold === 10_000_000 - iron.price * 3 && Number((await row(a.id)).gold) === s.gold && got.pedlar.goods.find((g) => g.slot === iron.slot).left === iron.total - 3);
  const seen = (await look(b)).pedlar.goods.find((g) => g.slot === iron.slot);
  check('다른 사람에게도 줄어든 재고가 보이고, 산 수는 자기 것만 보인다', seen.left === iron.total - 3 && seen.mine === 0 && (await look(a)).pedlar.goods.find((g) => g.slot === iron.slot).mine === 3);
  check('계정마다 정해진 수를 넘게 살 수 없다', (await buy(a, iron, 8)).result === 'limit' && (await buy(a, iron, 7)).result === 'ok' && (await buy(a, iron, 1)).result === 'limit');
  const second = await make(a.who, '둘째손님', 'swordsman');
  await enter(a.who, second);
  await fill(second, [], 10_000_000);
  check('같은 계정의 다른 캐릭터로도 더 살 수 없다', (await buy({ who: a.who, id: second }, iron, 1)).result === 'limit');
  await rested();
  const steady = (await row(b.id)).rev;
  const bad = [await buy(b, iron, 1, {}, 1), await buy(b, iron, 0), await buy(b, iron, -5), await buy(b, { slot: 19, price: 1 }), await buy(b, iron, 1, { period: shelf.period - 1 }), await buy(b, iron, 1, { period: shelf.period + 1 })].map((r) => r.result);
  check('값을 바꾸거나 수량이 이상하거나 이번 입고의 상품이 아니면 팔지 않는다', bad.join() === 'changed,changed,changed,closed,closed,closed' && (await row(b.id)).rev === steady, bad.join());
  check('모양이 틀린 요청은 거절한다', (await buy(b, iron, 1.5)).error === 'form' && (await buy(b, iron, '1')).error === 'form');
  await fill(c.id, [], 10);
  check('골드가 모자라면 살 수 없다', (await buy(c, iron)).result === 'gold');
  await fill(c.id, Array.from({ length: 300 }, () => ({ itemId: 'bow1' })), 10_000_000);
  check('가방에 자리가 없으면 살 수 없다', (await buy(c, iron)).result === 'full');
  check('남의 캐릭터로 살 수 없다', (await buy({ who: b.who, id: a.id }, iron)).error === 'missing');

  // --- 반복 전송 ---
  const same = randomUUID();
  const twice = [await buy(b, iron, 2, { request: same }), await buy(b, iron, 2, { request: same })];
  check('같은 요청을 다시 보내도 한 번만 산다', twice.every((t) => t.result === 'ok') && have((await row(b.id)).state, 'starIron') === 2);
  await rested();
  const gear = shelf.goods.find((g) => g.slot === 4);
  const burst = randomUUID();
  const all = await Promise.all(Array.from({ length: 6 }, () => buy(b, gear, 1, { request: burst })));
  check('같은 요청 여섯 개가 한꺼번에 와도 한 번만 산다', have((await row(b.id)).state, gear.itemId) === 1 && all.every((r) => r.result === 'ok' || r.error === 'busy') && all.some((r) => r.result === 'ok'), all.map((r) => r.result ?? r.error).join());

  // --- 동시 구매 ---
  await rested();
  for (const p of people) await fill(p.id, [], 10_000_000);
  await pool.query(`insert into private.pedlar_goods (period, slot, item_id, price, total, each_limit) values ($1, 15, 'bow5', 100, 1, 1), ($1, 16, 'armor3', 100, 5, 1)`, [shelf.period]);
  const rare = { slot: 15, price: 100 };
  const rush = await Promise.all(people.map((p) => buy(p, rare)));
  const winners = rush.filter((r) => r.result === 'ok').length;
  const held = async (item) => (await Promise.all(people.map((p) => row(p.id)))).reduce((n, r) => n + have(r.state, item), 0);
  check('하나 남은 전설 장비를 열두 명이 한꺼번에 사도 한 명만 산다', winners === 1 && (await held('bow5')) === 1 && rush.filter((r) => r.result === 'sold_out').length === 11, rush.map((r) => r.result ?? r.error).join());
  const paid = (await Promise.all(people.map((p) => row(p.id)))).filter((r) => r.state.gold !== 10_000_000).length;
  check('사지 못한 사람의 골드는 줄지 않는다', paid === 1);
  await rested();
  const rush2 = await Promise.all(people.map((p) => buy(p, { slot: 16, price: 100 })));
  const left = (await goods()).find((g) => g.slot === 16);
  check('다섯 개를 열두 명이 한꺼번에 사면 다섯 명만 사고 재고는 0에서 멈춘다', rush2.filter((r) => r.result === 'ok').length === 5 && left.sold === 5 && (await held('armor3')) === 5);
  check('재고는 산 기록의 합과 같다', (await pool.query(`select count(*)::int as n from private.pedlar_goods g where g.sold <> coalesce((select sum(b.count) from private.pedlar_buys b where b.period = g.period and b.slot = g.slot), 0)`)).rows[0].n === 0);
  check('DB가 재고보다 많이 팔린 기록을 받지 않는다', /check constraint/.test((await reason(pool.query('update private.pedlar_goods set sold = total + 1'))) ?? '') && /check constraint/.test((await reason(pool.query('update private.pedlar_goods set sold = -1'))) ?? ''));

  // --- 다음 입고 ---
  await rested();
  const old = await goods();
  // 시계를 돌리는 대신 이번 입고를 앞의 것으로 바꾼다.
  await pool.query('alter table private.pedlar_goods drop constraint pedlar_goods_period_fkey, drop constraint pedlar_goods_pkey cascade');
  await pool.query('update private.pedlar_visits set period = period - 1; update private.pedlar_goods set period = period - 1; update private.pedlar_buys set period = period - 1');
  await pool.query('alter table private.pedlar_goods add primary key (period, slot)');
  const fresh = await look(b, playWith(db, () => 0.01));
  check('때가 되면 새 상품이 들어오고 산 수도 새로 센다', fresh.pedlar.goods.length === 8 && fresh.pedlar.goods.every((g) => g.mine === 0 && g.left === g.total) && (await goods()).length === old.length + 8);
  check('전설은 많아야 하나다', fresh.pedlar.goods.filter((g) => g.slot === 8).length === 1 && fresh.pedlar.goods.find((g) => g.slot === 8).total === 1);
  check('앞 입고의 상품은 더 살 수 없다', (await buy(b, iron, 1, { period: shelf.period - 1 })).result === 'closed');
  await pool.query('update public.profiles set suspended = true where id = $1', [b.who]);
  check('정지된 계정은 볼 수 없다', (await look(b)).error === 'suspended');
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 600));
}
await end();
