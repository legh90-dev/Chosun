/** 계정, 공개 가입, 캐릭터 저장을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:server */
import { readFileSync } from 'node:fs';
import { signup } from '../../supabase/functions/signup/signup.ts';
import { signupDeps, startDb } from './db.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [server] ${name}${detail ? `  (${detail})` : ''}`);
};
/** 오류의 낱말을 돌려준다. 성공했으면 null */
const reason = (promise) => promise.then(() => null, (e) => e.message);

// 초대로 가입해 놀던 사람이 있는 상태에서 공개 가입으로 바꾼다.
const db = await startDb(25433, '20261226000004');
try {
  const { pool, as, rpc } = db;
  const uid = async (login) => (await pool.query('select id from public.profiles where login_id = $1', [login])).rows[0]?.id;
  const join = async (loginId, source, extra = {}) => signup({ loginId, password: 'password1', ...extra }, signupDeps(db, source));
  const guest = (await pool.query(`insert into auth.users (email, password) values ('invited@players.chosun-rpg.invalid', 'password1') returning id`)).rows[0].id;
  const code = (await pool.query(`select private.new_invite(null, 'player', 3, 7, '시험') as code`)).rows[0].code;
  await rpc('service_role', null, 'signup_finish', { code, new_login_id: 'invited', new_user_id: guest });
  const hero = await rpc('authenticated', guest, 'create_character', { new_name: '옛사람', new_class: 'archer' });
  await pool.query(`update public.characters set state = state || '{"level": 11, "gold": 115}', level = 11, gold = 115 where id = $1`, [hero]);
  const everything = async () => JSON.stringify([await pool.query('select * from auth.users order by id'), await pool.query('select * from public.profiles order by id'), await pool.query('select * from public.characters order by id'), await pool.query('select * from public.invites order by id'), await pool.query('select * from public.invite_uses')].map((r) => r.rows));
  const before = await everything();
  await db.migrate('20261226000004', '~');
  check('공개 가입으로 바꿔도 초대로 만든 계정, 캐릭터, 초대 기록이 한 글자도 바뀌지 않는다', (await everything()) === before);
  await pool.query(readFileSync('supabase/rollback/open_signup.sql', 'utf8'));
  check('되돌리면 초대 방식이 다시 되고, 기록은 그대로다', (await everything()) === before && (await rpc('service_role', null, 'signup_check', { code, new_login_id: 'someone' })) === 'ok');
  await db.migrate('20261226000004', '20261226000006');
  check('초대로 가입한 사람은 그대로 캐릭터에 들어간다', (await rpc('service_role', null, 'play_enter', { who: guest, character_id: hero })).state.level === 11);

  // --- 공개 가입 ---
  check('초대 코드 없이 가입된다', (await join('boss', 'a')) === 'ok');
  check('같은 아이디로 두 번 가입할 수 없다', (await join('alice', 'a')) === 'ok' && (await join('alice', 'b')) === 'taken' && (await join('invited', 'b')) === 'taken');
  await join('bobby', 'a', { role: 'admin', level: 1000, gold: 9999, code: 'x', userId: guest });
  const [boss, alice, bob] = [await uid('boss'), await uid('alice'), await uid('bobby')];
  check('가입할 때 관리자나 레벨을 적어 보내도 일반 회원이 된다', (await pool.query(`select role from public.profiles`)).rows.every((r) => r.role === 'player'));
  const race = await Promise.all(Array.from({ length: 8 }, (_, i) => join('samename', `race${i}`)));
  check('같은 아이디로 여덟 명이 동시에 가입해도 한 명만 된다', race.filter((r) => r === 'ok').length === 1 && race.filter((r) => r === 'taken').length === 7 && (await pool.query(`select 1 from auth.users where email like 'samename@%'`)).rowCount === 1, race.join());
  const stray = async (name, age) => pool.query(`insert into auth.users (email, created_at) values ($1, now() - $2::interval)`, [`${name}@players.chosun-rpg.invalid`, age]);
  await stray('halfway', '11 minutes');
  await stray('justnow', '1 minute');
  check('가입이 끊겨 아이디만 차지한 계정은 10분 뒤에 치워져 다시 가입된다', (await join('halfway', 'c')) === 'ok' && (await join('justnow', 'c')) === 'taken');
  const flooded = await Promise.all(Array.from({ length: 14 }, (_, i) => join(`flood${i}`, 'flooder')));
  check('한 곳에서 한 시간에 열 명까지만 가입되고, 다른 곳은 그대로 된다', flooded.filter((r) => r === 'ok').length === 10 && flooded.filter((r) => r === 'later').length === 4 && (await join('neighbor', 'other')) === 'ok', flooded.join());
  const probing = [];
  for (let i = 0; i < 32; i++) probing.push(await join('alice', 'prober'));
  check('한 곳에서 아이디를 마구 넣어 보면 잠시 막는다', probing.filter((r) => r === 'taken').length === 30 && probing.at(-1) === 'busy');
  await pool.query(`insert into private.signup_tries select now() - interval '2 hours', 'x' || g, true from generate_series(1, 300) g`);
  check('하루에 가입할 수 있는 전체 수를 넘으면 받지 않는다', (await join('toomany', 'new')) === 'later');
  await pool.query(`update private.signup_tries set at = now() - interval '25 hours'`);
  check('하루가 지나면 다시 받고, 접속한 곳의 기록은 지워진다', (await join('nextday', 'new')) === 'ok' && (await pool.query('select 1 from private.signup_tries')).rowCount === 1);
  await pool.query(`update public.profiles set role = 'admin' where id = $1`, [boss]);
  const closedInvites = [];
  for (const [name, args] of [['admin_create_invite', {}], ['admin_invites', {}], ['admin_revoke_invite', { invite_id: 1 }]]) closedInvites.push(await reason(rpc('authenticated', boss, name, args)));
  for (const [name, args] of [['signup_check', { code, new_login_id: 'x' }], ['signup_finish', { code, new_login_id: 'x', new_user_id: boss }]]) for (const role of ['anon', 'authenticated', 'service_role']) closedInvites.push(await reason(rpc(role, alice, name, args)));
  check('초대 코드 함수는 관리자도 서버도 부를 수 없다', closedInvites.every((r) => /permission denied/.test(r ?? '')), closedInvites.join('|'));
  const opened = [];
  for (const role of ['anon', 'authenticated']) opened.push(await reason(rpc(role, alice, 'signup_open', { new_login_id: 'sneaky', new_user_id: alice })), await reason(rpc(role, alice, 'signup_open_check', { new_login_id: 'sneaky', new_email: 'x', source: 'x' })));
  check('새 가입 함수도 기기에서 바로 부를 수 없다', opened.every((r) => /permission denied/.test(r ?? '')), opened.join('|'));
  for (const [name, args] of [['admin_restore_character', { backup_id: 1 }]]) {
    check(`일반 계정은 ${name}을 쓸 수 없다`, (await reason(rpc('authenticated', alice, name, args))) === 'denied');
  }

  // --- 직접 접근 ---
  const tables = ['profiles', 'invites', 'invite_uses', 'characters', 'character_backups'];
  const tries = [];
  for (const t of tables) {
    tries.push(await reason(as('anon', null, `select * from public.${t}`)));
    tries.push(await reason(as('authenticated', alice, `delete from public.${t}`)));
    tries.push(await reason(as('authenticated', alice, `insert into public.${t} default values`)));
  }
  tries.push(await reason(as('authenticated', alice, `update public.profiles set role = 'admin'`)), await reason(as('authenticated', alice, 'update public.characters set gold = 999')), await reason(as('authenticated', alice, 'select * from public.invites')), await reason(as('authenticated', alice, 'select * from private.starters')));
  check('로그인하지 않으면 읽을 수 없고, 로그인해도 표를 직접 고칠 수 없다', tries.every((t) => /permission denied/.test(t ?? '')), tries.filter((t) => !/permission denied/.test(t ?? '')).join('|'));
  const open = (await pool.query(`select p.proname, r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace cross join (values ('anon'), ('authenticated')) r(rolname)
    where n.nspname in ('public', 'private') and has_function_privilege(r.rolname, p.oid, 'execute')`)).rows;
  const allowed = ['admin_restore_account', 'admin_restore_character', 'create_character', 'delete_character', 'rename_character', 'ranking', 'ranking_by', 'board_delete', 'board_edit', 'board_finish', 'market_box', 'board_list', 'board_read', 'board_write'];
  check('손님이 부를 수 있는 함수는 없고, 회원이 부를 수 있는 것은 정해진 것뿐이다', open.every((o) => o.rolname === 'authenticated') && open.map((o) => o.proname).sort().join() === allowed.sort().join(), open.map((o) => o.proname).join());
  check('가입용 함수는 회원도 부를 수 없다', /permission denied/.test(await reason(rpc('authenticated', alice, 'signup_finish', { code: 'x', new_login_id: 'x', new_user_id: alice }))));
  const { rows: rls } = await pool.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and relkind = 'r' and not relrowsecurity`);
  check('모든 표에 RLS가 켜져 있다', rls.length === 0, rls.map((r) => r.relname).join());

  // --- 캐릭터 ---
  const make = (user, name, cls = 'archer') => rpc('authenticated', user, 'create_character', { new_name: name, new_class: cls });
  const bow = await make(alice, '홍길동');
  await make(alice, '검은매', 'swordsman');
  const mine = await as('authenticated', alice, 'select * from public.characters order by created_at');
  check('궁수와 검객을 만들면 첫 기록이 들어 있다', mine.length === 2 && mine[0].state.name === '홍길동' && mine[0].state.inventory.length === 3 && mine[1].state.equipped.weapon?.itemId === 'longsword1');
  check('남의 캐릭터는 보이지 않는다', (await as('authenticated', bob, 'select * from public.characters')).length === 0);
  const bad = [await reason(make(bob, '홍길동')), await reason(make(bob, 'A')), await reason(make(bob, '<b>나쁨')), await reason(make(bob, '도사님', 'taoist')), await reason(make(bob, null))];
  check('같은 이름, 잘못된 이름, 준비 중인 직업은 거절한다', bad.join() === 'duplicate,name,name,class,name', bad.join());
  const flood = await Promise.all(Array.from({ length: 9 }, (_, i) => reason(make(bob, `분신${i}`))));
  check('동시에 아홉을 만들어도 다섯까지만 만들어진다', flood.filter((r) => r === null).length === 5 && flood.filter((r) => r === 'full').length === 4, flood.join());

  // --- 들어가기. 성장의 저장은 play.mjs가 시험한다 ---
  const enter = (user, id) => rpc('service_role', null, 'play_enter', { who: user, character_id: id });
  const closed = [await reason(rpc('authenticated', alice, 'save_character', { character_id: bow, play_session: bow, new_rev: 9, new_state: {} })), await reason(rpc('authenticated', alice, 'enter_character', { character_id: bow }))];
  check('기록을 통째로 보내던 옛 저장 함수는 없다', closed.every((r) => /does not exist/.test(r ?? '')), closed.join('|'));
  check('남의 캐릭터에는 들어갈 수도, 지울 수도, 이름을 바꿀 수도 없다', [await reason(enter(bob, bow)), await reason(rpc('authenticated', bob, 'delete_character', { character_id: bow })), await reason(rpc('authenticated', bob, 'rename_character', { character_id: bow, new_name: '도둑' }))].every((r) => r === 'missing'));
  await enter(alice, bow);
  await pool.query(`update public.characters set state = state || '{"level": 20, "exp": 34, "gold": 567}', level = 20, gold = 567 where id = $1`, [bow]);
  await rpc('authenticated', alice, 'rename_character', { character_id: bow, new_name: '길동이' });
  check('이름을 바꾸면 기록 안의 이름도 바뀐다', (await enterless(bow)).name === '길동이' && (await enterless(bow)).state.name === '길동이');

  // --- 백업과 복구 ---
  await rpc('authenticated', alice, 'delete_character', { character_id: bow });
  check('지운 캐릭터는 목록에서 사라진다', !(await as('authenticated', alice, 'select id from public.characters')).some((c) => c.id === bow));
  const saved = (await pool.query(`select id from public.character_backups where character_id = $1 and reason = 'delete'`, [bow])).rows[0];
  await rpc('authenticated', boss, 'admin_restore_character', { backup_id: saved.id });
  const back = (await as('authenticated', alice, 'select * from public.characters where id = $1', [bow]))[0];
  check('관리자가 지운 캐릭터를 되살리면 레벨과 골드가 그대로다', back?.level === 20 && Number(back.gold) === 567 && back.name === '길동이');
  await pool.query(`update public.character_backups set created_at = now() - interval '30 days' where reason = 'daily'`);
  await enter(alice, bow);
  check('들어갈 때 하루 한 번 백업하고, 오래 쉬었어도 마지막 백업은 남는다', (await pool.query(`select 1 from public.character_backups where character_id = $1 and reason = 'daily'`, [bow])).rowCount === 2);

  // --- 정지 ---
  await pool.query('update public.profiles set suspended = true where id = $1', [bob]);
  check('정지된 계정은 아무것도 할 수 없다', (await reason(make(bob, '새이름'))) === 'suspended');

  /** 기록을 서버 쪽에서 그대로 본다 */
  async function enterless(id) {
    return (await pool.query('select * from public.characters where id = $1', [id])).rows[0];
  }
} finally {
  await db.stop();
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
