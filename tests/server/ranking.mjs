/** 랭킹을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:ranking */
import { readFileSync } from 'node:fs';
import { startDb } from './db.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [ranking] ${name}${detail ? `  (${detail})` : ''}`);
};
const reason = (promise) => promise.then(() => null, (e) => e.message);
const db = await startDb(55436);
try {
  const { pool, as, rpc } = db;
  const person = async (login) => {
    const { rows: [{ id }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [`${login}@players.chosun-rpg.invalid`]);
    await pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [id, login]);
    return id;
  };
  const make = (who, name, cls) => rpc('authenticated', who, 'create_character', { new_name: name, new_class: cls });
  const grow = (id, level, exp) => pool.query(`update public.characters set level = $2::int, state = state || jsonb_build_object('level', $2::int, 'exp', $3::int) where id = $1`, [id, level, exp]);
  const rank = async (who, from = 1) => {
    await pool.query('delete from private.throttle');
    return rpc('authenticated', who, 'ranking', { from_rank: from });
  };
  const order = async (who) => (await rank(who)).rows.map((r) => r.name).join();
  const [alice, bob, carol] = [await person('alice'), await person('bobby'), await person('carol')];
  const ids = {};
  for (const [who, name, cls, level, exp] of [[alice, '첫째', 'archer', 30, 10], [bob, '둘째', 'swordsman', 30, 500], [alice, '셋째', 'swordsman', 30, 10], [bob, '넷째', 'archer', 9, 9000], [alice, '다섯째', 'archer', 100, 0]]) {
    ids[name] = await make(who, name, cls);
    await grow(ids[name], level, exp);
  }

  check('레벨, 그 레벨의 경험치, 만든 순서대로 매긴다', (await order(alice)) === '다섯째,둘째,첫째,셋째,넷째', await order(alice));
  const mine = await rank(alice);
  check('한 계정의 캐릭터가 저마다 순위에 오르고, 내 순위가 모두 온다', mine.total === 5 && mine.mine.map((r) => `${r.rank}${r.name}`).join() === '1다섯째,3첫째,4셋째' && mine.rows.filter((r) => r.mine).length === 3);
  check('다른 사람이 보면 순위는 같고 내 것 표시만 다르다', (await order(bob)) === (await order(alice)) && (await rank(bob)).rows.filter((r) => r.mine).map((r) => r.name).join() === '둘째,넷째');
  check('순위, 이름, 직업, 레벨, 내 것인지만 나간다', [...mine.rows, ...mine.mine].every((r) => Object.keys(r).sort().join() === 'classId,level,mine,name,rank') && Object.keys(mine).sort().join() === 'hidden,mine,rows,total' && mine.hidden === false);
  const text = JSON.stringify(mine);
  check('계정, 아이디, 캐릭터 번호, 경험치와 골드가 들어 있지 않다', ![alice, bob, carol, 'alice', 'bobby', 'invalid', 'exp', 'gold', ...Object.values(ids)].some((v) => text.includes(v)));

  // --- 바뀌면 곧바로 ---
  await grow(ids.넷째, 31, 0);
  check('레벨이 오르면 순위가 바뀐다', (await order(alice)) === '다섯째,넷째,둘째,첫째,셋째');
  await grow(ids.셋째, 30, 11);
  check('같은 레벨에서 경험치가 앞서면 순위가 바뀐다', (await order(alice)) === '다섯째,넷째,둘째,셋째,첫째');
  await rpc('authenticated', alice, 'delete_character', { character_id: ids.다섯째 });
  const gone = await rank(alice);
  check('지운 캐릭터는 빠지고 뒤의 순위가 당겨진다', gone.total === 4 && gone.rows[0].name === '넷째' && gone.rows[0].rank === 1 && gone.mine.map((r) => r.rank).join() === '3,4');
  await rpc('authenticated', alice, 'rename_character', { character_id: ids.첫째, new_name: '새이름' });
  check('이름을 바꾸면 새 이름으로 나온다', (await order(alice)).endsWith('새이름'));

  // --- 관리자 ---
  const chief = await person('chief');
  await pool.query(`update public.profiles set role = 'admin' where id = $1`, [chief]);
  const was = [await order(alice), JSON.stringify((await rank(alice)).mine)];
  for (const [name, level] of [['관리하나', 900], ['관리둘', 30]]) await grow(await make(chief, name, 'swordsman'), level, 5);
  check('관리자 계정의 캐릭터는 레벨이 높아도 목록과 인원에 없고, 남의 순위를 밀어내지 않는다', (await order(alice)) === was[0] && JSON.stringify((await rank(alice)).mine) === was[1] && (await rank(alice)).total === 4);
  const seen = await rank(chief);
  check('관리자도 랭킹은 보고, 자기 캐릭터가 빠졌음을 안다', seen.rows.length === 4 && seen.mine.length === 0 && seen.hidden === true && !seen.rows.some((r) => r.mine));
  await pool.query(`update public.profiles set role = 'player' where id = $1`, [chief]);
  check('관리자에서 물러나면 다시 순위에 오른다', (await order(alice)).startsWith('관리하나,') && (await rank(chief)).mine.length === 2);
  await pool.query(`update public.profiles set role = 'admin' where id = $1`, [chief]);

  // --- 권한 ---
  const before = JSON.stringify((await pool.query('select * from public.characters order by id')).rows);
  check('로그인하지 않으면 볼 수 없다', /permission denied/.test(await reason(rpc('anon', null, 'ranking', {})) ?? ''));
  const { rows: [{ id: stranger }] } = await pool.query(`insert into auth.users (email) values ('x@example.invalid') returning id`);
  check('회원 정보가 없거나 정지된 계정은 볼 수 없다', (await reason(rank(stranger))) === 'not_member' && (await pool.query('update public.profiles set suspended = true where id = $1', [carol]), await reason(rank(carol))) === 'suspended');
  const writes = await Promise.all([`update public.characters set level = 1000 where id = '${ids.첫째}' returning id`, `insert into public.characters (owner, name, class_id, state) values ('${alice}', '가짜', 'archer', '{}') returning id`, `delete from public.characters returning id`].map((q) => reason(as('authenticated', alice, q))));
  check('회원이 순위를 정하는 기록을 직접 고칠 수 없다', writes.every((w) => /permission denied/.test(w ?? '')), writes.join('|'));
  check('레벨이나 경험치를 붙여 부를 수 없다', /does not exist/.test(await reason(rpc('authenticated', alice, 'ranking', { from_rank: 1, level: 1000 })) ?? ''));
  for (const from of [0, -5, 2147483647, null]) await rank(alice, from);
  check('이상한 순위를 물어도 탈이 없고, 물어보아도 기록은 그대로다', JSON.stringify((await pool.query('select * from public.characters order by id')).rows) === before);
  await pool.query('delete from private.throttle');
  const rush = await Promise.all(Array.from({ length: 30 }, () => reason(rpc('authenticated', alice, 'ranking', {}))));
  check('짧은 동안 마구 부르면 늦춘다', rush.filter((r) => r === 'slow').length >= 15 && rush.some((r) => r === null), `${rush.filter((r) => r === 'slow').length}/30`);

  // --- 많을 때 ---
  await pool.query(`insert into public.characters (owner, name, class_id, level, state, created_at) select $1, 'bot' || g, 'archer', 1 + (g * 7919) % 1000, jsonb_build_object('exp', (g * 31) % 50), now() + make_interval(secs => g) from generate_series(1, 10000) g`, [bob]);
  await pool.query('analyze public.characters');
  const all = [];
  for (const from of [1, 51, 101]) all.push(...(await rank(alice, from)).rows);
  const want = (await pool.query(`select name from public.characters where deleted_at is null order by level desc, (state->>'exp')::int desc, created_at, id limit 150`)).rows.map((r) => r.name);
  check('쪽을 넘겨도 빠지거나 겹치지 않고 이어진다', all.map((r) => r.name).join() === want.join() && all.every((r, i) => r.rank === i + 1));
  const far = await rank(alice);
  const spot = await rank(alice, far.mine[0].rank);
  check('목록에 없는 내 순위도 정확하다', far.mine[0].rank > 50 && spot.rows[0].name === far.mine[0].name && spot.rows[0].mine, `${far.mine[0].rank}위`);
  const t = performance.now();
  for (let i = 0; i < 20; i++) await rank(alice);
  const ms = (performance.now() - t) / 20;
  check('캐릭터가 만 명이어도 한 번에 50ms 안에 답한다', ms < 50, `${ms.toFixed(1)}ms`);

  const kept = JSON.stringify((await pool.query('select * from public.characters order by id')).rows);
  await pool.query(readFileSync('supabase/rollback/ranking_admin.sql', 'utf8'));
  const first = readFileSync('supabase/migrations/20261226000006_ranking.sql', 'utf8');
  check('관리자 제외만 되돌리면 함수가 처음 것과 똑같아진다', first.includes((await pool.query(`select prosrc from pg_proc where proname = 'ranking'`)).rows[0].prosrc) && (await rank(alice)).rows[0].level === 1000);
  await pool.query(readFileSync('supabase/rollback/ranking.sql', 'utf8'));
  check('되돌려도 캐릭터 기록은 그대로다', JSON.stringify((await pool.query('select * from public.characters order by id')).rows) === kept && /does not exist/.test(await reason(rpc('authenticated', alice, 'ranking', {})) ?? ''));
  await pool.query(readFileSync('supabase/migrations/20261226000006_ranking.sql', 'utf8'));
  check('다시 적용하면 다시 된다', (await rank(alice)).total === 10006);
} finally {
  await db.stop();
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
