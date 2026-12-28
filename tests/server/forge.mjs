/** 장비 강화를 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:forge */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { kit } from './town-kit.mjs';
import { bundleIsFresh, playWith } from './playkit.mjs';

const { check, db, pool, rpc, person, make, row, enter, fill, rested, have, send, session, reason, end } = await kit('forge', 25451, '20261227000010');
try {
  const [alice, bob] = [await person('alice'), await person('bobby')];
  const [bow, other] = [await make(alice, '활잡이'), await make(bob, '남의것')];
  const everything = async () => JSON.stringify((await pool.query('select to_jsonb(c) as c from public.characters c order by id')).rows);
  const was = await everything();
  await db.migrate('20261227000010', '~');
  check('새 표와 함수를 더해도 있던 캐릭터의 기록은 한 글자도 바뀌지 않는다', (await everything()) === was);
  check('서버에 올릴 묶음이 지금 코드와 같다', bundleIsFresh);
  await enter(alice, bow);
  await enter(bob, other);
  const lucky = playWith(db, () => 0);
  const unlucky = playWith(db, () => 0.999999);
  const forge = (uid, level, o) => send(alice, bow, 'forge', { uid, level }, o);
  const log = async () => (await pool.query('select * from private.forge_log order by at, to_level')).rows;
  const IRON = { itemId: 'starIron', count: 500 };

  for (const role of ['anon', 'authenticated']) {
    const seen = await Promise.all(['forge_log', 'pedlar_goods', 'pedlar_visits', 'pedlar_buys', 'posts'].map((t) => reason(db.as(role, alice, `select * from private.${t}`))));
    const calls = await Promise.all([['forge_load', { who: alice, character_id: bow, play_session: session[bow], request: randomUUID() }], ['forge_commit', { who: alice, character_id: bow, play_session: session[bow], base_rev: 1, base_seq: 0, at_ms: 1, new_state: {}, new_play: {}, request: randomUUID(), attempt: {} }]].map(([n, a]) => reason(rpc(role, alice, n, a))));
    check(`표와 강화 함수에 기기가 바로 닿을 수 없다: ${role}`, [...seen, ...calls].every((m) => /permission denied/.test(m ?? '')), [...seen, ...calls].join('|'));
  }

  // --- 규칙 ---
  await fill(bow, [{ itemId: 'bow3', uid: 1 }, { ...IRON, uid: 2 }, { itemId: 'hide', count: 7, uid: 3 }], 1_000_000);
  const first = await forge(1, 0);
  const s1 = (await row(bow)).state;
  check('+1은 언제나 성공하고, 골드 50냥과 운철 하나를 쓴다', first.result === 'ok' && first.success && first.level === 1 && have(s1, 'bow3', 1) === 1 && have(s1, 'starIron') === 499 && s1.gold === 1_000_000 - 50, `${s1.gold} ${have(s1, 'starIron')}`);
  check('골드의 두 기록(표와 상태)이 같고 다른 물건은 그대로다', Number((await row(bow)).gold) === s1.gold && have(s1, 'hide') === 7 && first.full.state.gold === s1.gold);
  await forge(1, 1);
  await forge(1, 2);
  const before = await row(bow);
  const lost = await forge(1, 3, { deps: unlucky });
  const after = await row(bow);
  check('실패하면 장비와 단계는 그대로이고 골드와 운철만 준다', lost.result === 'ok' && !lost.success && lost.level === 3 && have(after.state, 'bow3', 3) === 1 && after.state.gold < before.state.gold && have(after.state, 'starIron') === have(before.state, 'starIron') - 2, `${before.state.gold} -> ${after.state.gold}`);
  for (let n = 3; n < 10; n++) await forge(1, n, { deps: lucky });
  const top = await row(bow);
  check('+10까지 오르고 더는 오르지 않는다', have(top.state, 'bow3', 10) === 1 && (await forge(1, 10, { deps: lucky })).result === 'max' && (await row(bow)).rev === top.rev);
  const rows = await log();
  check('성공과 실패가 모두 까닭과 함께 남는다', rows.length === 11 && rows.filter((r) => !r.success).length === 1 && rows.every((r) => r.success === (r.roll < r.chance) && Number(r.gold) > 0 && r.iron > 0 && r.owner === alice));
  check('쓴 골드와 운철을 모두 더하면 줄어든 만큼이다', rows.reduce((n, r) => n + Number(r.gold), 0) === 1_000_000 - top.state.gold && rows.reduce((n, r) => n + r.iron, 0) === 500 - have(top.state, 'starIron'));

  // --- 할 수 없는 일 ---
  await rested();
  await fill(bow, [{ itemId: 'bow3', uid: 1 }, { itemId: 'starIron', count: 1, uid: 2 }, { itemId: 'shoes1', uid: 3 }, { itemId: 'hide', count: 9, uid: 4 }], 60);
  const quiet = await row(bow);
  const no = async (uid, level) => (await forge(uid, level)).result;
  check('본 단계가 다르면, 없는 장비면, 오를 능력치가 없으면, 장비가 아니면 하지 않는다', [await no(1, 5), await no(99, 0), await no(3, 0), await no(4, 0)].join() === 'changed,missing,useless,useless');
  await forge(1, 0);
  check('골드가 모자라면 하지 않는다', (await no(1, 1)) === 'gold');
  await pool.query(`update public.characters set gold = 99999, state = state || '{"gold": 99999}', rev = rev + 1 where id = $1`, [bow]);
  check('운철이 모자라면 하지 않는다', (await no(1, 1)) === 'iron' && quiet.rev + 2 === (await row(bow)).rev);
  const cheat = await send(alice, bow, 'forge', { uid: 1, level: 1, success: true, chance: 1, gold: 0, to: 10 });
  check('성공했다거나 값이 없다고 보내도 읽지 않는다', cheat.result === 'iron');
  check('모양이 틀린 요청은 거절하고 적어 둔다', (await send(alice, bow, 'forge', { uid: '1', level: 1 })).error === 'form' && (await send(alice, bow, 'forge', { uid: 1, level: 1 }, { request: 'x' })).error === 'form' && (await pool.query(`select count(*)::int as n from private.play_rejects where why = 'form'`)).rows[0].n === 2);
  check('남의 캐릭터와 지난 접속으로는 할 수 없다', (await send(bob, bow, 'forge', { uid: 1, level: 1 })).error === 'missing' && (await playWith(db)(alice, { op: 'forge', v: 13, character: bow, session: randomUUID(), request: randomUUID(), uid: 1, level: 1 })).error === 'taken_over');

  // --- 장착한 장비 ---
  await rested();
  await fill(bow, [{ ...IRON, uid: 2 }], 1_000_000, { equipped: { weapon: { uid: 1, itemId: 'bow3', count: 1, enhancementLevel: 0, id: randomUUID(), bound: true } } });
  const worn = await forge(1, 0);
  check('차고 있는 장비도 강화하며 고유 번호와 귀속이 남는다', worn.success && worn.full.state.equipped.weapon.enhancementLevel === 1 && worn.full.state.equipped.weapon.bound && !!worn.full.state.equipped.weapon.id);

  // --- 반복 전송과 동시 요청 ---
  const same = randomUUID();
  const base = await row(bow);
  const twice = [await forge(1, 1, { request: same }), await forge(1, 1, { request: same, deps: unlucky }), await forge(1, 1, { request: same })];
  const one = await row(bow);
  check('같은 요청을 다시 보내면 다시 두드리지 않고 처음의 결과를 알려 준다', twice.every((t) => t.success && t.level === 2) && one.rev === base.rev + 1 && base.state.gold - one.state.gold === 100);
  await rested();
  const burst = randomUUID();
  const many = await Promise.all(Array.from({ length: 8 }, () => forge(1, 2, { request: burst })));
  const got = await row(bow);
  check('같은 요청 여덟 개가 한꺼번에 와도 한 번만 처리한다', have(got.state, 'bow3', 3) === 1 && got.rev === one.rev + 1 && many.some((m) => m.success) && many.every((m) => m.error === 'busy' || (m.success && m.level === 3)), many.map((m) => m.error ?? m.level).join());
  await rested();
  const start = await row(bow);
  const race = await Promise.all(Array.from({ length: 6 }, () => forge(1, 3, { deps: lucky })));
  const done = await row(bow);
  check('다른 요청 여섯 개가 한꺼번에 와도 본 단계에서 한 번만 오른다', race.filter((r) => r.result === 'ok').length === 1 && have(done.state, 'bow3', 4) === 1 && done.rev === start.rev + 1, race.map((r) => r.result ?? r.error).join());

  // --- DB의 다시 견주기 ---
  await rested();
  const cur = await row(bow);
  const { rows: [{ play: mem, seq }] } = await pool.query('select play, seq from private.play_sessions where character_id = $1', [bow]);
  const commit = (state, attempt) => reason(rpc('service_role', null, 'forge_commit', { who: alice, character_id: bow, play_session: session[bow], base_rev: cur.rev, base_seq: seq, at_ms: Date.now(), new_state: state, new_play: mem, request: randomUUID(), attempt }));
  const paid = { ...cur.state, gold: cur.state.gold - 200, inventory: cur.state.inventory.map((i) => (i.itemId === 'starIron' ? { ...i, count: i.count - 2 } : i)) };
  const lose = { itemId: 'bow3', from: 4, to: 4, success: false, chance: 0.7, roll: 0.9, gold: 200, iron: 2 };
  const up = (by) => ({ ...paid, equipped: { ...paid.equipped, weapon: { ...paid.equipped.weapon, enhancementLevel: 4 + by } } });
  const wrong = [await commit(up(1), lose), await commit(up(2), { ...lose, success: true, to: 5, roll: 0.1 }), await commit({ ...paid, gold: cur.state.gold }, lose), await commit({ ...paid, level: 900 }, lose), await commit(up(1), { ...lose, success: true, to: 5 }), await commit({ ...paid, inventory: [...paid.inventory, { uid: 77, itemId: 'bow6', count: 1, enhancementLevel: 0 }] }, lose)];
  check('셈이 맞지 않는 결과는 DB가 저장하지 않는다', wrong.every((w) => w === 'unequal') && (await row(bow)).rev === cur.rev, wrong.join());
  check('맞는 결과는 저장한다', (await commit(paid, lose)) === null && (await row(bow)).rev === cur.rev + 1);

  // --- 확률: 서버의 길을 그대로 지나며 센다 ---
  const { rows: [{ n: tries }] } = await pool.query('select count(*)::int as n from private.forge_log');
  await fill(bow, [{ itemId: 'starIron', count: 9999, uid: 2 }, ...Array.from({ length: 150 }, (_, i) => ({ itemId: 'bow1', enhancementLevel: 3, uid: i + 10 }))], 900_000_000);
  for (let i = 0; i < 150; i++) {
    if (i % 15 === 0) await rested();
    await forge(i + 10, 3);
  }
  const { rows: [r] } = await pool.query(`select count(*)::int as n, count(*) filter (where success)::int as won from private.forge_log where item_id = 'bow1'`);
  // 150번에 70%면 표준편차가 5.6번이다. 네 배를 벗어날 확률은 만에 하나보다 작다.
  check('+4를 150번 시도하면 약 70%가 성공한다', r.n === 150 && Math.abs(r.won - 105) <= 23, `${r.won}/150, 앞의 기록 ${tries}`);

  // --- 창고와 되살리기 ---
  await rested();
  const chief = await person('chief', 'admin');
  const id = randomUUID();
  await fill(bow, [{ itemId: 'bow3', uid: 1, id, enhancementLevel: 2 }, { ...IRON, uid: 2 }], 500_000, { equipped: {} });
  await rpc('service_role', null, 'play_load', { who: alice, character_id: bow, play_session: session[bow] });
  const { rows: [{ id: backup }] } = await pool.query(`insert into public.character_backups (character_id, reason, rev, state) select id, 'daily', rev, state from public.characters where id = $1 returning id`, [bow]);
  await forge(1, 2);
  const put = await send(alice, bow, 'storage', { moves: [['in', 1, 1]] });
  check('강화한 장비를 창고에 넣어도 단계가 남는다', put.result === 'ok' && put.storage[0].enhancementLevel === 3 && put.storage[0].id === id, JSON.stringify(put).slice(0, 300));
  await rpc('authenticated', chief, 'admin_restore_character', { backup_id: backup });
  const back = await row(bow);
  const { rows: kept } = await pool.query('select * from private.storage_items where owner = $1', [alice]);
  check('강화 앞의 백업으로 되살려도 장비가 둘이 되지 않는다', have(back.state, 'bow3') === 1 && have(back.state, 'bow3', 2) === 1 && kept.length === 0 && have(back.state, 'starIron') === 500 && back.state.gold === 500_000, JSON.stringify([kept.length, back.state.gold, back.state.inventory]).slice(0, 300));

  // --- 되돌리기 ---
  const last = await everything();
  await pool.query(readFileSync('supabase/rollback/board.sql', 'utf8'));
  await pool.query(readFileSync('supabase/rollback/forge_pedlar.sql', 'utf8'));
  const { rows: left } = await pool.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and proname ~ '^(forge|pedlar|board|post|holdings|shift|same_but|clean_text|ranking_by)' union all select tablename from pg_tables where tablename ~ '^(forge|pedlar|posts)'`);
  check('되돌리면 새 표와 함수만 사라지고 캐릭터는 그대로다', left.length === 0 && (await everything()) === last, left.map((l) => l.proname).join());
  await db.migrate('20261227000010', '~');
  check('되돌린 뒤에 다시 적용할 수 있다', (await everything()) === last);
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 600));
}
await end();
