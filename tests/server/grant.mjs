/** 관리자 상점을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:grant */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { kit } from './town-kit.mjs';

const { check, db, pool, rpc, person, make, row, play, session, enter, fill, rested, have, send, reason, end } = await kit('grant', 25456, '20261230000013');
try {
  const boss = await person('boss', 'admin');
  const user = await person('user');
  const mine = await make(boss, '운영궁수');
  const other = await make(user, '이용자궁수');
  await enter(boss, mine);
  await enter(user, other);
  await fill(other, [{ itemId: 'bow3', enhancementLevel: 10 }, { itemId: 'hide', count: 7 }], 500);
  const prints = async () => JSON.stringify((await pool.query('select id, rev, state from public.characters order by id')).rows);
  const before = await prints();
  await db.migrate('20261230000013', '20261230000014');
  check('DB 변경은 있던 캐릭터의 기록을 바꾸지 않는다', (await prints()) === before);
  const { rows: [t] } = await pool.query(`select relrowsecurity as rls, has_table_privilege('authenticated', oid, 'select') or has_table_privilege('anon', oid, 'select') as open from pg_class where oid = 'private.grant_log'::regclass`);
  check('지급 기록은 RLS가 켜져 있고 회원이 읽을 수 없다', t.rls && !t.open);

  const grant = (who, id, item, count = 1, o = {}) => send(who, id, 'grant', { item, count }, o);
  const logs = async () => (await pool.query('select * from private.grant_log order by at')).rows;

  // --- 받기 ---
  await fill(mine, [{ itemId: 'hide', count: 5 }, { itemId: 'bow3', enhancementLevel: 2 }], 1000);
  const got = await grant(boss, mine, 'bow6');
  let s = (await row(mine)).state;
  const gift = s.inventory.find((i) => i.itemId === 'bow6');
  check('관리자는 값을 내지 않고 받고, 지급품으로 표시된다', got.result === 'ok' && gift.granted === true && gift.bound === true && gift.enhancementLevel === 0 && s.gold === 1000 && got.full.state.inventory.some((i) => i.itemId === 'bow6' && i.granted));
  await grant(boss, mine, 'hide', 50);
  s = (await row(mine)).state;
  check('가지고 있던 보통 물건과 겹치지 않는다', JSON.stringify(s.inventory.filter((i) => i.itemId === 'hide').map((i) => [i.count, !!i.granted]).sort()) === '[[5,false],[50,true]]');
  const log = await logs();
  check('누가 언제 무엇을 몇 개 받았는지 남는다', log.length === 2 && log.every((l) => l.owner === boss && l.character_id === mine && Date.now() - l.at < 60_000) && log.map((l) => `${l.item_id}${l.count}`).join() === 'bow61,hide50' && log[1].rev === (await row(mine)).rev);

  // --- 권한 ---
  const steady = await prints();
  const no = await grant(user, other, 'bow6');
  check('관리자가 아니면 받을 수 없고 시도가 적힌다', no.result === 'denied' && !no.full && (await prints()) === steady && (await pool.query(`select count(*)::int n from private.play_rejects where who = $1 and why = 'denied'`, [user])).rows[0].n === 1);
  check('기기가 스스로 관리자라고 보내도 소용없다', (await send(user, other, 'grant', { item: 'bow6', count: 1, role: 'admin', admin: true })).result === 'denied');
  check('관리자도 다른 사람의 캐릭터에는 줄 수 없다', (await send(boss, other, 'grant', { item: 'bow6', count: 1 })).error === 'missing' && (await prints()) === steady);
  check('회원은 자기 권한을 관리자로 바꿀 수 없다', /permission denied/.test((await reason(db.as('authenticated', user, `update public.profiles set role = 'admin' where id = $1`, [user]))) ?? '') && (await pool.query('select role from public.profiles where id = $1', [user])).rows[0].role === 'player');
  const at = { character_id: mine, play_session: session[mine] };
  const direct = await Promise.all(['anon', 'authenticated'].flatMap((r) => [
    reason(rpc(r, boss, 'grant_load', { who: boss, ...at, request: randomUUID() })),
    reason(rpc(r, boss, 'grant_commit', { who: boss, ...at, base_rev: 1, base_seq: 0, at_ms: 1, new_state: {}, new_play: {}, request: randomUUID(), item: 'bow6', amount: 1 }))]));
  check('기기가 지급 함수를 바로 부를 수 없다', direct.every((m) => /permission denied/.test(m ?? '')), direct.join('|'));

  // 읽은 뒤에 권한을 거둔 경우
  const { playWith } = await import('./playkit.mjs');
  const slowly = playWith({ ...db, rpc: async (r, u, name, args) => { const out = await rpc(r, u, name, args); if (name === 'grant_load') await pool.query(`update public.profiles set role = 'player' where id = $1`, [boss]); return out; } });
  const late = await grant(boss, mine, 'bow6', 1, { deps: slowly });
  check('받는 도중에 권한을 거두면 주지 않는다', late.result === 'denied' && (await prints()) === steady && (await logs()).length === 2, JSON.stringify(late).slice(0, 80));
  check('권한을 거둔 뒤에는 곧바로 막힌다', (await grant(boss, mine, 'bow6')).result === 'denied');
  await pool.query(`update public.profiles set role = 'admin' where id = $1`, [boss]);

  // --- 잘못된 요청 ---
  const bad = [];
  for (const [item, count] of [['nothing', 1], ['bow6', 0], ['bow6', -1], ['bow6', 10_000], ['__proto__', 1]]) bad.push((await grant(boss, mine, item, count)).result);
  check('없는 아이템이나 이상한 수량은 주지 않는다', bad.every((r) => r === 'invalid') && (await prints()) === steady, bad.join());
  check('모양이 틀린 요청은 거절한다', (await grant(boss, mine, 'bow6', 1.5)).error === 'form' && (await grant(boss, mine, 5)).error === 'form' && (await grant(boss, mine, 'bow6', '1')).error === 'form');
  await rested();
  check('가방에 자리가 없으면 하나도 주지 않는다', (await grant(boss, mine, 'bow6', 300)).result === 'full' && (await prints()) === steady);

  // --- 반복 전송 ---
  const same = randomUUID();
  const twice = [await grant(boss, mine, 'armor3', 1, { request: same }), await grant(boss, mine, 'armor3', 1, { request: same })];
  check('같은 요청을 다시 보내도 한 번만 준다', twice.every((r) => r.result === 'ok') && have((await row(mine)).state, 'armor3') === 1);
  await rested();
  const burst = randomUUID();
  const all = await Promise.all(Array.from({ length: 6 }, () => grant(boss, mine, 'armor4', 1, { request: burst })));
  check('같은 요청 여섯 개가 한꺼번에 와도 한 번만 준다', have((await row(mine)).state, 'armor4') === 1 && all.every((r) => r.result === 'ok' || r.error === 'busy'), all.map((r) => r.result ?? r.error).join());

  // --- 팔기, 창고, 장터 ---
  await rested();
  let n = 0;
  const report = async (events) => play(boss, { op: 'report', v: 15, character: mine, session: session[mine], known: n, batches: [{ n: ++n, events }], mark: 0, settings: null });
  s = (await row(mine)).state;
  const uid = (id, granted = true) => s.inventory.find((i) => i.itemId === id && !!i.granted === granted).uid;
  await report([['sell', uid('bow6'), 1]]);
  await report([['sells', [[uid('hide'), 50]], true]]);
  s = (await row(mine)).state;
  check('지급품은 화면을 거치지 않고 요청해도 팔리지 않는다', s.gold === 1000 && have(s, 'bow6') === 1 && have(s, 'hide') === 55);
  await report([['sells', [[uid('hide', false), 1], [uid('hide'), 1]], true]]);
  check('보통 물건과 섞어 팔아도 하나도 팔리지 않는다', (await row(mine)).state.gold === 1000);
  const into = await send(boss, mine, 'storage', { moves: [['in', uid('bow6'), 1]] });
  const mixed = await send(boss, mine, 'storage', { moves: [['in', uid('hide', false), 5], ['in', uid('hide'), 50]] });
  check('지급품은 창고에 들어가지 않고, 섞어 보내면 모두 옮기지 않는다', into.result === 'granted' && mixed.result === 'granted' && (await pool.query('select count(*)::int n from private.storage_items')).rows[0].n === 0 && have((await row(mine)).state, 'hide') === 55);
  const post = await reason(rpc('authenticated', boss, 'board_write', { board_name: 'trade', character_id: mine, title: '팝니다', body: '', request: randomUUID(), pinned: false, offer: { itemId: 'bow6', count: 1, enhancementLevel: 0, price: 10 } }));
  check('지급품은 장터에 올릴 수 없다', post === 'item', post);
  await report([['sort']]);
  s = (await row(mine)).state;
  check('가방을 정리해도 표시가 남고 보통 물건과 섞이지 않는다', s.inventory.find((i) => i.itemId === 'bow6').granted && s.inventory.filter((i) => i.itemId === 'hide').length === 2);

  // --- 강화, 다시 접속, 버리기 ---
  await fill(mine, [...s.inventory, { itemId: 'starIron', count: 50 }].map(({ uid: _, ...i }) => i), 100_000_000);
  s = (await row(mine)).state;
  const up = await send(boss, mine, 'forge', { uid: uid('bow6'), level: 0 });
  check('강화해도 지급품 표시가 남는다', up.success && up.full.state.inventory.find((i) => i.itemId === 'bow6').granted === true);
  await enter(boss, mine);
  n = 0;
  s = (await row(mine)).state;
  check('다시 접속해도 표시가 남는다', s.inventory.find((i) => i.itemId === 'bow6').granted === true);
  await report([['discard', uid('hide'), 20], ['discard', uid('bow6'), 1]]);
  s = (await row(mine)).state;
  check('지급품은 버릴 수 있다', have(s, 'bow6') === 0 && s.inventory.find((i) => i.itemId === 'hide' && i.granted).count === 30);
  await report([['discard', uid('hide', false), 1]]);
  check('보통 물건은 버릴 수 없다', (await row(mine)).state.inventory.find((i) => i.itemId === 'hide' && !i.granted).count === 5);

  // --- DB의 마지막 확인 ---
  await rested();
  await enter(boss, mine);
  const { rev, state } = await row(mine);
  const commit = (next, more = {}) => rpc('service_role', null, 'grant_commit', { who: boss, character_id: mine, play_session: session[mine], base_rev: rev, base_seq: 0, at_ms: Date.now(), new_state: next, new_play: {}, request: randomUUID(), item: 'bow6', amount: 1, ...more });
  const bow = { uid: 9001, itemId: 'bow6', count: 1, enhancementLevel: 0, bound: true, granted: true };
  const plus = (i, more = {}) => ({ ...state, inventory: [...state.inventory, i], ...more });
  const wrong = [plus({ ...bow, granted: false }), plus(bow, { gold: state.gold + 1 }), plus(bow, { level: state.level + 1 }), plus({ ...bow, enhancementLevel: 7 }), { ...state, inventory: [...state.inventory, bow, { ...bow, uid: 9002 }] }, { ...state, inventory: [bow] }];
  const why = [];
  for (const w of wrong) why.push(await reason(commit(w)));
  check('서버 함수의 셈이 틀리면(표시 없음, 골드, 레벨, 단계, 수량, 다른 물건) DB가 저장하지 않는다', why.every((w) => w === 'unequal') && (await row(mine)).rev === rev, why.join());
  check('한도를 넘는 수는 DB도 받지 않는다', (await reason(commit(plus(bow), { amount: 10_000 }))) === 'form');

  // --- 되돌리기 ---
  await pool.query(readFileSync('supabase/rollback/admin_grant.sql', 'utf8'));
  check('되돌려도 캐릭터의 기록은 그대로다', (await row(mine)).rev === rev && (await pool.query(`select to_regclass('private.grant_log') as t`)).rows[0].t === null);
  await db.migrate('20261230000013', '20261230000014');
  await enter(boss, mine);
  check('다시 적용하면 이어서 쓸 수 있다', (await grant(boss, mine, 'bow6')).result === 'ok');
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 600));
}
await end();
