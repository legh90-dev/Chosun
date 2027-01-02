/** 계정 공유 창고를 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:storage */
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { startDb } from './db.mjs';
import { playWith } from './playkit.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [storage] ${name}${detail ? `  (${detail})` : ''}`);
};
const reason = (promise) => promise.then(() => null, (e) => e.message);
const V = 16;
// 창고가 없던 DB에서 시작해, 있던 캐릭터에 변경을 더한다.
const db = await startDb(25437, '20261226000007');
try {
  const { pool, as, rpc, migrate } = db;
  const play = playWith(db);
  const person = async (login) => {
    const { rows: [{ id }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [login]);
    await pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [id, login]);
    return id;
  };
  const make = (who, name, cls) => rpc('authenticated', who, 'create_character', { new_name: name, new_class: cls });
  const row = async (id) => (await pool.query('select * from public.characters where id = $1', [id])).rows[0];
  const [alice, bob] = [await person('alice'), await person('bobby')];
  const [bow, sword, other] = [await make(alice, '활잡이', 'archer'), await make(alice, '칼잡이', 'swordsman'), await make(bob, '남의것', 'archer')];

  // --- 변경의 적용 ---
  const everything = async () => JSON.stringify((await pool.query('select to_jsonb(c) as c from public.characters c order by id')).rows);
  const was = await everything();
  await migrate('20261226000007', '~');
  check('창고를 더해도 있던 캐릭터의 기록은 한 글자도 바뀌지 않는다', (await everything()) === was);

  const enter = (who, id) => play(who, { op: 'enter', v: V, character: id });
  const session = { [bow]: (await enter(alice, bow)).session, [sword]: (await enter(alice, sword)).session, [other]: (await enter(bob, other)).session };
  const rested = () => pool.query('delete from private.throttle');
  const ask = (id, moves, { request = randomUUID(), who = id === other ? bob : alice, deps = play } = {}) => deps(who, { op: 'storage', v: V, character: id, session: session[id], request, moves });
  /** 가방을 시험에 맞게 채운다 */
  const fillBag = async (id, items) => {
    const inventory = items.map((i, n) => ({ uid: n + 1, count: 1, enhancementLevel: 0, ...i }));
    await pool.query(`update public.characters set state = state || $2::jsonb, rev = rev + 1 where id = $1`, [id, JSON.stringify({ inventory, nextUid: 1000 })]);
  };
  const bag = async (id) => (await row(id)).state.inventory;
  const stored = async (who = alice) => (await pool.query('select * from private.storage_items where owner = $1 order by stored_at, id', [who])).rows;
  const wipe = () => pool.query('delete from private.storage_items');
  const world = async () => {
    const sum = {};
    for (const i of [...(await bag(bow)), ...(await bag(sword)), ...(await stored())]) sum[i.itemId ?? i.item_id] = (sum[i.itemId ?? i.item_id] ?? 0) + i.count;
    return JSON.stringify(Object.entries(sum).sort());
  };

  // --- 권한 ---
  const empty = await ask(bow, []);
  check('처음에는 빈 창고가 보이고, 보기만 해서는 캐릭터가 바뀌지 않는다', empty.result === 'ok' && empty.storage.length === 0 && !empty.full);
  for (const role of ['authenticated', 'anon']) {
    const tables = await Promise.all(['storages', 'storage_items', 'storage_moves'].map((t) => reason(as(role, alice, `select * from private.${t}`))));
    const calls = await Promise.all([rpc(role, alice, 'storage_load', { who: alice, character_id: bow, play_session: session[bow], request: randomUUID() }), rpc(role, alice, 'storage_commit', { who: alice, character_id: bow, play_session: session[bow], base_rev: 1, base_seq: 0, at_ms: 1, new_state: {}, new_play: {}, storage_rev: 0, request: randomUUID(), change: {} })].map(reason));
    check(`창고 표와 함수는 기기에서 바로 쓸 수 없다: ${role}`, [...tables, ...calls].every((m) => /permission denied/.test(m ?? '')));
  }

  // --- 옮기기 ---
  await fillBag(bow, [{ itemId: 'longsword1', enhancementLevel: 4, bound: true }, { itemId: 'hide', count: 120 }, { itemId: 'hpPotion', count: 9 }, { itemId: 'book_muhyeong' }]);
  await fillBag(sword, []);
  const start = await world();
  const put = await ask(bow, [['in', 1, 1], ['in', 2, 100], ['in', 3, 9], ['in', 4, 1]]);
  check('장비, 재료, 물약, 비법서를 한꺼번에 넣고 바뀐 가방을 돌려받는다', put.result === 'ok' && put.storage.length === 4 && put.full.state.inventory.length === 1 && put.full.state.inventory[0].count === 20 && (await world()) === start);
  const gear = put.storage.find((i) => i.itemId === 'longsword1');
  const got = await ask(sword, [['out', gear.id, 1], ['out', put.storage.find((i) => i.itemId === 'book_muhyeong').id, 1]]);
  const mine = got.full.state.inventory.find((i) => i.itemId === 'longsword1');
  check('궁수가 넣은 검과 비법서를 검객이 꺼내며, 강화와 귀속과 고유 번호가 그대로다', got.result === 'ok' && mine.enhancementLevel === 4 && mine.bound === true && mine.id === gear.id && (await world()) === start);
  const { rows: log } = await pool.query('select kind, item_id, count, character_id, item, bound, level from private.storage_moves where owner = $1 order by at, n', [alice]);
  check('옮긴 기록이 누가, 무엇을, 몇 개로 남는다', log.length === 6 && log[4].kind === 'out' && log[4].character_id === sword && log[4].item === gear.id && log[4].bound && log[4].level === 4);
  check('꺼낸 때를 알려 최근 출금 순으로 놓을 수 있다', (await ask(sword, [['out', got.storage.find((i) => i.itemId === 'hide').id, 1]])).storage.find((i) => i.itemId === 'hide').outAt > 0 && (await ask(bow, [])).storage.find((i) => i.itemId === 'hide').outAt > 0);

  // --- 반복 전송과 동시 요청 ---
  const same = randomUUID();
  const twice = [await ask(bow, [['in', 2, 5]], { request: same }), await ask(bow, [['in', 2, 5]], { request: same })];
  const storedHide = async () => (await stored()).filter((i) => i.item_id === 'hide').reduce((n, i) => n + i.count, 0);
  check('같은 요청을 다시 보내면 옮기지 않고 지금 상태만 알려 준다', twice.every((a) => a.result === 'ok') && (await storedHide()) === 104 && (await world()) === start);
  await rested();
  const again = randomUUID();
  await Promise.all(Array.from({ length: 8 }, () => ask(bow, [['in', 2, 5]], { request: again })));
  check('같은 입금이 여덟 번 동시에 와도 한 번만 옮긴다', (await storedHide()) === 109 && (await world()) === start);

  await rested();
  await fillBag(bow, []);
  await fillBag(sword, []);
  await wipe();
  await fillBag(bow, [{ itemId: 'longsword1' }]);
  const only = (await ask(bow, [['in', 1, 1]])).storage[0].id;
  const race = await Promise.all([ask(bow, [['out', only, 1]]), ask(sword, [['out', only, 1]]), ask(bow, [['out', only, 1]]), ask(sword, [['out', only, 1]])]);
  const count = [...(await bag(bow)), ...(await bag(sword))].filter((i) => i.itemId === 'longsword1').length;
  check('두 캐릭터가 같은 장비를 동시에 꺼내면 하나에게만 간다', count === 1 && (await stored()).length === 0 && race.filter((a) => a.result === 'ok').length === 1, race.map((a) => a.result ?? a.error).join());

  let kept = true;
  await fillBag(bow, [{ itemId: 'hide', count: 1000 }]);
  await fillBag(sword, [{ itemId: 'hide', count: 1000 }]);
  const first = await world();
  for (let i = 0; i < 12; i++) {
    await rested();
    const id = (await stored()).find((s) => s.item_id === 'hide')?.id;
    const uid = async (c) => (await bag(c)).find((s) => s.itemId === 'hide')?.uid;
    await Promise.all([ask(bow, [['in', await uid(bow), 7]]), ask(sword, [['in', await uid(sword), 11]]), ...(id ? [ask(bow, [['out', id, 3]]), ask(sword, [['out', id, 5]])] : [])]);
    kept &&= (await world()) === first;
  }
  check('두 캐릭터가 겹쳐 넣고 꺼내기를 되풀이해도 전체 수량이 늘거나 줄지 않는다', kept, await world());

  // --- 네트워크 끊김과 도중의 실패 ---
  await rested();
  const cut = playWith({ rpc: async (role, user, name, args) => { const r = await rpc(role, user, name, args); if (name === 'storage_commit') throw new Error('답이 끊김'); return r; } });
  const lost = randomUUID();
  const before = await storedHide();
  const uid = (await bag(bow))[0].uid;
  const broke = await reason(ask(bow, [['in', uid, 10]], { request: lost, deps: cut }));
  const retried = await ask(bow, [['in', uid, 10]], { request: lost });
  check('저장된 뒤 답이 끊겨도, 같은 번호로 다시 물으면 한 번만 옮겨져 있다', broke === '답이 끊김' && retried.result === 'ok' && (await storedHide()) === before + 10 && (await world()) === first);
  await pool.query(`create function private.boom() returns trigger language plpgsql as $$ begin raise exception 'boom' using errcode = 'XX000'; end $$;
    create trigger boom before insert on private.storage_moves for each row execute function private.boom()`);
  const [revBefore, storeBefore] = [(await row(bow)).rev, JSON.stringify(await stored())];
  const boom = await reason(ask(bow, [['in', uid, 10]]));
  await pool.query('drop trigger boom on private.storage_moves; drop function private.boom()');
  check('저장이 마지막에 실패하면 가방과 창고가 모두 처음으로 돌아간다', boom === 'boom' && (await row(bow)).rev === revBefore && JSON.stringify(await stored()) === storeBefore && (await world()) === first);

  // --- 자리 부족 ---
  await rested();
  await wipe();
  await fillBag(bow, Array.from({ length: 110 }, () => ({ itemId: 'longsword1' })));
  const hundred = await ask(bow, Array.from({ length: 100 }, (_, i) => ['in', i + 1, 1]));
  check('백 칸을 채운다', hundred.result === 'ok' && (await stored()).length === 100);
  const over = await ask(bow, [['in', 105, 1]]);
  check('창고가 가득 차면 거절하고 가방은 그대로다', over.result === 'storage_full' && (await bag(bow)).length === 10 && (await stored()).length === 100);
  await fillBag(sword, Array.from({ length: 300 }, () => ({ itemId: 'longsword1' })));
  const heavy = await ask(sword, [['out', (await stored())[0].id, 1]]);
  check('가방이 가득 차면 꺼낼 수 없고 창고는 그대로다', heavy.result === 'bag_full' && (await stored()).length === 100 && (await bag(sword)).length === 300);
  await fillBag(sword, Array.from({ length: 299 }, () => ({ itemId: 'longsword1' })));
  const some = await stored();
  check('여러 칸을 꺼낼 때 하나라도 못 들어가면 하나도 옮기지 않는다', (await ask(sword, [['out', some[0].id, 1], ['out', some[1].id, 1]])).result === 'bag_full' && (await stored()).length === 100 && (await bag(sword)).length === 299);

  // --- 다른 계정과 꾸며 낸 요청 ---
  await rested();
  const steal = await ask(other, [['out', some[0].id, 1]]);
  check('다른 계정의 창고 번호를 보내도 없는 것으로 답하고 보여 주지 않는다', steal.result === 'missing' && steal.storage.length === 0 && (await stored()).length === 100);
  check('남의 캐릭터나 남의 접속 번호로는 옮길 수 없다', (await ask(bow, [['out', some[0].id, 1]], { who: bob })).error === 'missing' && (await play(bob, { op: 'storage', v: V, character: other, session: session[bow], request: randomUUID(), moves: [] })).error === 'taken_over');
  for (const [name, moves] of [['수량이 0', [['in', 101, 0]]], ['수량이 음수', [['in', 101, -5]]], ['가진 것보다 많음', [['in', 101, 2]]]]) check(`꾸며 낸 요청을 거절한다: ${name}`, (await ask(bow, moves)).result === 'count');
  for (const [name, extra] of [['없는 동작', { moves: [['make', 'longsword9', 1]] }], ['소수', { moves: [['in', 101, 0.5]] }], ['요청 번호 없음', { request: undefined, moves: [] }]]) {
    check(`꾸며 낸 요청을 거절한다: ${name}`, (await play(alice, { op: 'storage', v: V, character: bow, session: session[bow], request: randomUUID(), ...extra })).error === 'form');
  }
  check('옛 화면에서는 창고를 쓸 수 없다', (await play(alice, { op: 'storage', v: 11, character: bow, session: session[bow], request: randomUUID(), moves: [] })).error === 'update');
  // 함수가 잘못 셈하더라도 DB가 막는다
  const load = async () => rpc('service_role', null, 'storage_load', { who: alice, character_id: bow, play_session: session[bow], request: randomUUID() });
  const commit = (got_, state, change) => rpc('service_role', null, 'storage_commit', { who: alice, character_id: bow, play_session: session[bow], base_rev: got_.rev, base_seq: got_.seq, at_ms: got_.now, new_state: state, new_play: got_.play, storage_rev: got_.storage_rev, request: randomUUID(), change });
  const g = await load();
  const line = { kind: 'in', itemId: 'longsword1', count: 1, enhancementLevel: 0, bound: false, item: null };
  const forged = [
    [{ ...g.state, inventory: [...g.state.inventory, { uid: 5000, itemId: 'longsword1', count: 1, enhancementLevel: 0 }] }, { gone: [], kept: [], moves: [line] }],
    [{ ...g.state, gold: g.state.gold + 1 }, { gone: [], kept: [], moves: [line] }],
    [g.state, { gone: [some[0].id], kept: [], moves: [line] }],
    [g.state, { gone: [], kept: [{ ...g.storage[0], count: 2 }], moves: [line] }],
  ];
  const stops = [];
  for (const [state, change] of forged) stops.push(await reason(commit(g, state, change)));
  check('가방과 창고의 합이나 골드가 달라지는 저장은 DB가 되돌린다', stops.every((m) => m === 'unequal') && (await stored()).length === 100, stops.join());
  await pool.query(`update private.storage_items set status = 'listed' where id = $1`, [some[0].id]);
  check('판매 등록 중으로 묶인 것은 꺼낼 수 없고, 풀면 다시 꺼낸다', (await ask(bow, [['out', some[0].id, 1]])).result === 'listed'
    && (await pool.query(`update private.storage_items set status = 'stored' where id = $1`, [some[0].id])).rowCount === 1 && (await ask(bow, [['out', some[0].id, 1]])).result === 'ok');

  // --- 이어지는 것 ---
  await rested();
  const next = await enter(alice, bow);
  check('다시 들어와도 창고가 그대로다', (await play(alice, { op: 'storage', v: V, character: bow, session: next.session, request: randomUUID(), moves: [] })).storage.length === 99);
  check('앞의 접속으로는 더 옮길 수 없다', (await ask(bow, [['in', 101, 1]])).error === 'taken_over');
  await rpc('authenticated', alice, 'delete_character', { character_id: bow });
  check('캐릭터를 지워도 창고는 남아 다른 캐릭터가 쓴다', (await ask(sword, [])).storage.length === 99);

  // --- 되돌리기 ---
  const undo = readFileSync('supabase/rollback/storage.sql', 'utf8');
  await pool.query(readFileSync('supabase/rollback/market.sql', 'utf8'));
  await pool.query(readFileSync('supabase/rollback/recovery.sql', 'utf8'));
  check('창고에 물건이 있으면 되돌리기가 멈춘다', /남아 있어/.test(await reason(pool.query(undo)) ?? '') && (await stored()).length === 99);
  await wipe();
  const chars = await everything();
  await pool.query(undo);
  check('비운 뒤에는 되돌릴 수 있고 캐릭터는 그대로다', (await everything()) === chars && (await pool.query(`select to_regclass('private.storage_items') as t`)).rows[0].t === null);
} catch (e) {
  check('끝까지 실행된다', false, `${e.stack}`.slice(0, 900));
} finally {
  await db.stop();
}
console.log(failed ? `\n${failed}개 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
