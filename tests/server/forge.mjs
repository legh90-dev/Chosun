/** 장비 강화를 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:forge */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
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
  // 앞의 규칙으로 +10까지 올린 장비와 기록이 있는 채로 이번 변경만 다시 적용해 본다
  await pool.query(readFileSync('supabase/rollback/forge_break.sql', 'utf8'));
  await fill(bow, [{ itemId: 'bow3', uid: 1, enhancementLevel: 10 }, { itemId: 'armor3', uid: 2, enhancementLevel: 8 }], 1000);
  await pool.query(`insert into private.forge_log (character_id, request, owner, item_id, from_level, to_level, success, chance, roll, gold, iron, rev) values ($1, gen_random_uuid(), $2, 'bow3', 9, 10, true, 0.2, 0.1, 5, 5, 1), ($1, gen_random_uuid(), $2, 'bow3', 8, 8, false, 0.4, 0.9, 5, 5, 1)`, [bow, alice]);
  const [high, notes] = [await everything(), (await pool.query('select * from private.forge_log order by gold, to_level')).rows];
  await db.migrate('20261229000012', '20261230');
  const kept12 = (await pool.query('select * from private.forge_log order by gold, to_level')).rows;
  check('이번 변경을 적용해도 +8 이상의 장비와 앞의 강화 기록은 그대로다', (await everything()) === high && kept12.length === 2 && kept12.every((r, i) => !r.broken && Object.entries(notes[i]).every(([k, v]) => String(r[k]) === String(v))));
  await pool.query('delete from private.forge_log');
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
  await forge(1, 1, { deps: unlucky });
  const safe = await forge(1, 2, { deps: unlucky });
  check('+2와 +3은 가장 나쁜 수를 뽑아도 성공하고 장비가 남는다', safe.success && !safe.broken && have((await row(bow)).state, 'bow3', 3) === 1);
  for (let n = 3; n < 7; n++) await forge(1, n, { deps: lucky });
  const top = await row(bow);
  check('+7까지 오른다', have(top.state, 'bow3', 7) === 1);
  const rows = await log();
  check('성공이 모두 까닭과 함께 남는다', rows.length === 7 && rows.every((r) => r.success && !r.broken && r.roll < r.chance && Number(r.gold) > 0 && r.iron > 0 && r.owner === alice));
  check('쓴 골드와 운철을 모두 더하면 줄어든 만큼이다', rows.reduce((n, r) => n + Number(r.gold), 0) === 1_000_000 - top.state.gold && rows.reduce((n, r) => n + r.iron, 0) === 500 - have(top.state, 'starIron'));

  // --- 끝(+7)과 그 위 ---
  await rested();
  const eight = [await forge(1, 7, { deps: lucky }), await send(alice, bow, 'forge', { uid: 1, level: 7, to: 8, chance: 1, force: true }, { deps: lucky }), await forge(1, 6, { deps: lucky }), await forge(1, 3, { deps: lucky }), await forge(1, 8, { deps: lucky }), await forge(1, -1, { deps: lucky })];
  check('+8 요청을 서버에 바로 보내거나 단계를 속여도 오르지 않고 아무것도 쓰지 않는다', eight.map((e) => e.result ?? e.error).join() === 'max,max,changed,changed,changed,changed' && (await row(bow)).rev === top.rev && (await log()).length === 7, eight.map((e) => e.result ?? e.error).join());
  for (const level of [8, 9, 10]) {
    await rested();
    const gear = { itemId: 'bow3', uid: 1, enhancementLevel: level, id: randomUUID() };
    await fill(bow, [gear, { ...IRON, uid: 2 }], 1_000_000);
    const old = await row(bow);
    const deny = await forge(1, level, { deps: lucky });
    const still = await row(bow);
    // 입고, 벗고, 창고에 넣었다 꺼내고, 다시 들어온다
    await pool.query(`update public.characters set level = 300, state = state || '{"level": 300}', rev = rev + 1 where id = $1`, [bow]);
    await enter(alice, bow);
    const wear = await playWith(db)(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events: [['use', 1]] }] });
    const worn = (await row(bow)).state.equipped.weapon;
    await playWith(db)(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 1, batches: [{ n: 2, events: [['off', 'weapon']] }] });
    const uid = (await row(bow)).state.inventory.find((i) => i.itemId === 'bow3')?.uid;
    const inn = await send(alice, bow, 'storage', { moves: [['in', uid, 1]] });
    const out = await send(alice, bow, 'storage', { moves: [['out', inn.storage?.[0]?.id, 1]] });
    check(`이미 있던 +${level}은 강화만 막히고, 입고 벗고 창고에 넣고 꺼내도 단계가 그대로다`, deny.result === 'max' && still.rev === old.rev && JSON.stringify(still.state) === JSON.stringify(old.state) && worn?.enhancementLevel === level && inn.storage?.[0]?.enhancementLevel === level && have((await row(bow)).state, 'bow3', level) === 1 && out.storage?.length === 0,
      JSON.stringify([deny.result, wear.error, worn, uid, inn.error ?? inn.result, inn.storage?.length, out.error ?? out.result]).slice(0, 300));
  }
  await pool.query('update public.characters set level = 1, state = state || \'{"level": 1}\', rev = rev + 1 where id = $1', [bow]);
  await enter(alice, bow);

  // --- 부서짐 ---
  for (const level of [3, 4, 5, 6]) {
    await rested();
    const twin = randomUUID();
    await fill(bow, [{ itemId: 'bow3', uid: 1, enhancementLevel: level, id: randomUUID() }, { itemId: 'bow3', uid: 5, enhancementLevel: level, id: twin, bound: true }, { ...IRON, uid: 2 }, { itemId: 'hide', count: 7, uid: 3 }], 1_000_000, { equipped: {} });
    const was = await row(bow);
    const request = randomUUID();
    const lost = await forge(1, level, { deps: unlucky, request });
    const now = await row(bow);
    const { rows: [note] } = await pool.query('select * from private.forge_log where request = $1', [request]);
    const [gold, iron] = [was.state.gold - now.state.gold, 500 - have(now.state, 'starIron')];
    check(`+${level + 1}에 실패하면 두드린 장비만 사라지고, 서버의 기록과 기기가 받은 기록이 같다`, lost.result === 'ok' && !lost.success && lost.broken && now.rev === was.rev + 1 && !now.state.inventory.some((i) => i.uid === 1) && now.state.inventory.find((i) => i.itemId === 'bow3')?.id === twin && have(now.state, 'bow3') === 1 && have(now.state, 'hide') === 7 && isDeepStrictEqual(lost.full.state.inventory, now.state.inventory) && lost.full.state.gold === now.state.gold, JSON.stringify(lost).slice(0, 200));
    check(`+${level + 1}: 줄어든 골드와 운철이 적어 둔 값과 같다`, gold > 0 && iron > 0 && Number(note.gold) === gold && note.iron === iron && Number(now.gold) === now.state.gold && note.broken && !note.success && note.to_level === level && note.roll >= note.chance, `${gold}냥 ${iron}개`);
    const again = await forge(1, level, { deps: lucky, request });
    check(`+${level + 1}: 같은 요청을 다시 보내도 부서졌다는 답만 오고 더 쓰지 않는다`, again.result === 'ok' && again.broken && !again.success && (await row(bow)).rev === now.rev && (await forge(1, level, { deps: lucky })).result === 'missing');
  }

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
  check('남의 캐릭터와 지난 접속으로는 할 수 없다', (await send(bob, bow, 'forge', { uid: 1, level: 1 })).error === 'missing' && (await playWith(db)(alice, { op: 'forge', v: 16, character: bow, session: randomUUID(), request: randomUUID(), uid: 1, level: 1 })).error === 'taken_over');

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
  let { rev } = cur;
  const commit = (state, attempt) => reason(rpc('service_role', null, 'forge_commit', { who: alice, character_id: bow, play_session: session[bow], base_rev: rev, base_seq: seq, at_ms: Date.now(), new_state: state, new_play: mem, request: randomUUID(), attempt }));
  const paid = { ...cur.state, gold: cur.state.gold - 200, inventory: cur.state.inventory.map((i) => (i.itemId === 'starIron' ? { ...i, count: i.count - 2 } : i)) };
  const lose = { itemId: 'bow3', from: 4, to: 4, success: false, broken: true, chance: 0.7, roll: 0.9, gold: 200, iron: 2 };
  const gone = { ...paid, equipped: { ...paid.equipped, weapon: null } };
  const up = (by) => ({ ...paid, equipped: { ...paid.equipped, weapon: { ...paid.equipped.weapon, enhancementLevel: 4 + by } } });
  const wrong = [await commit(up(1), lose), await commit(up(2), { ...lose, success: true, to: 5, roll: 0.1 }), await commit({ ...gone, gold: cur.state.gold }, lose), await commit({ ...gone, level: 900 }, lose), await commit(up(1), { ...lose, success: true, to: 5 }), await commit({ ...gone, inventory: [...paid.inventory, { uid: 77, itemId: 'bow6', count: 1, enhancementLevel: 0 }] }, lose)];
  check('셈이 맞지 않는 결과는 DB가 저장하지 않는다', wrong.every((w) => w === 'unequal') && (await row(bow)).rev === cur.rev, wrong.join());
  const at = (lvl) => ({ ...cur.state, equipped: { ...cur.state.equipped, weapon: { ...cur.state.equipped.weapon, enhancementLevel: lvl } } });
  let level;
  const against = async (lvl, to, attempt) => {
    // 표의 값만 잠깐 바꾸어 견준 뒤 돌려놓는다. rev는 그대로다
    await pool.query('update public.characters set state = $2 where id = $1', [bow, JSON.stringify(at(lvl))]);
    const why = await commit({ ...at(to ?? 0), gold: paid.gold, inventory: paid.inventory, equipped: { ...paid.equipped, weapon: to === null ? null : at(to).equipped.weapon } }, { ...lose, broken: false, success: true, roll: 0, from: lvl, to: to ?? lvl, ...attempt });
    level = Object.values((await row(bow)).state.equipped).find((i) => i?.itemId === 'bow3')?.enhancementLevel;
    await pool.query('update public.characters set state = $2 where id = $1', [bow, JSON.stringify(cur.state)]);
    return why;
  };
  const past = [await against(7, 8), await against(8, 9), await against(9, 10)];
  const soft = [await commit(paid, { ...lose, broken: false }), await commit(paid, { ...lose, broken: undefined }), await against(2, 2, { success: false, roll: 0.9 }), await against(2, null, { success: false, broken: true, roll: 0.9 })];
  check('서버 함수가 잘못되어 +8 이상이나 부서지지 않은 실패, +3 이하의 실패를 보내도 DB가 저장하지 않는다', [...past, ...soft].every((w) => w === 'unequal') && (await row(bow)).rev === cur.rev, [...past, ...soft].join());
  check('맞는 결과는 저장한다', (await commit(gone, lose)) === null && (await row(bow)).rev === cur.rev + 1);
  // 위의 거절이 다른 까닭이 아니라 단계 때문임을, 같은 방법으로 보낸 +7이 저장되는 것으로 확인한다
  rev++;
  check('같은 방법으로 보낸 +6에서 +7은 DB가 저장한다', (await against(6, 7)) === null && level === 7 && (await row(bow)).rev === rev + 1);

  // --- 확률: 서버의 길을 그대로 지나며 센다 ---
  const { rows: [{ n: tries }] } = await pool.query('select count(*)::int as n from private.forge_log');
  await fill(bow, [{ itemId: 'starIron', count: 9999, uid: 2 }, ...Array.from({ length: 150 }, (_, i) => ({ itemId: 'bow1', enhancementLevel: 3, uid: i + 10 }))], 900_000_000);
  const many150 = await row(bow);
  for (let i = 0; i < 150; i++) {
    if (i % 15 === 0) await rested();
    await forge(i + 10, 3);
  }
  const { rows: [r] } = await pool.query(`select count(*)::int as n, count(*) filter (where success)::int as won, count(*) filter (where broken)::int as broke, sum(gold)::bigint as gold, sum(iron)::int as iron from private.forge_log where item_id = 'bow1'`);
  // 150번에 70%면 표준편차가 5.6번이다. 네 배를 벗어날 확률은 만에 하나보다 작다.
  check('+4를 150번 시도하면 약 70%가 성공한다', r.n === 150 && Math.abs(r.won - 105) <= 23, `${r.won}/150, 앞의 기록 ${tries}`);

  const after150 = await row(bow);
  check('150번 뒤에 남은 장비는 성공한 수와 같고, 쓴 골드와 운철의 합도 기록과 같다', r.won + r.broke === 150 && have(after150.state, 'bow1', 4) === r.won && have(after150.state, 'bow1', 3) === 0 && many150.state.gold - after150.state.gold === Number(r.gold) && 9999 - have(after150.state, 'starIron') === r.iron, `남음 ${have(after150.state, 'bow1', 4)}, 부서짐 ${r.broke}`);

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
  await pool.query(readFileSync('supabase/rollback/forge_break.sql', 'utf8'));
  check('이번 변경만 되돌려도 캐릭터는 그대로다', (await everything()) === last);
  await pool.query(readFileSync('supabase/rollback/market.sql', 'utf8'));
  await pool.query(readFileSync('supabase/rollback/board.sql', 'utf8'));
  await pool.query(readFileSync('supabase/rollback/forge_pedlar.sql', 'utf8'));
  const { rows: left } = await pool.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and proname ~ '^(forge|pedlar|board|post|holdings|shift|same_but|clean_text|ranking_by)' union all select tablename from pg_tables where tablename ~ '^(forge|pedlar|posts)'`);
  check('되돌리면 새 표와 함수만 사라지고 캐릭터는 그대로다', left.length === 0 && (await everything()) === last, left.map((l) => l.proname).join());
  await db.migrate('20261227000010', '20261230');
  check('되돌린 뒤에 다시 적용할 수 있다', (await everything()) === last);
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 600));
}
await end();
