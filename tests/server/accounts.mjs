/** 계정, 초대, 캐릭터 저장을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:server */
import { signup } from '../../supabase/functions/signup/signup.ts';
import { signupDeps, startDb } from './db.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [server] ${name}${detail ? `  (${detail})` : ''}`);
};
/** 오류의 낱말을 돌려준다. 성공했으면 null */
const reason = (promise) => promise.then(() => null, (e) => e.message);

const db = await startDb(55433);
try {
  const { pool, as, rpc } = db;
  const deps = signupDeps(db);
  const invite = async (role = 'player', uses = 1) => (await pool.query('select private.new_invite(null, $1, $2, 7, $3) as code', [role, uses, '시험'])).rows[0].code;
  const uid = async (login) => (await pool.query('select id from public.profiles where login_id = $1', [login])).rows[0]?.id;
  const join = async (loginId, code) => signup({ loginId, password: 'password1', code }, deps);

  // --- 초대와 가입 ---
  const first = await invite('admin');
  check('초대 코드는 XXXX-XXXX-XXXX 꼴이고 DB에는 해시만 남는다', /^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){2}$/.test(first) && !(await pool.query('select * from public.invites')).rows.some((r) => JSON.stringify(r).includes(first)));
  check('틀린 코드로는 가입할 수 없고 계정도 남지 않는다', (await join('intruder', 'AAAA-BBBB-CCCC')) === 'invite' && (await pool.query('select 1 from auth.users')).rowCount === 0);
  check('소문자와 붙임표 없이 넣어도 된다', (await join('boss', first.toLowerCase().replaceAll('-', ''))) === 'ok');
  check('쓴 코드는 다시 쓸 수 없다', (await join('second', first)) === 'invite');
  const boss = await uid('boss');
  const code = await rpc('authenticated', boss, 'admin_create_invite', { uses: 1, days: 7, memo: '가족' });
  const race = await Promise.all(Array.from({ length: 8 }, (_, i) => join(`racer${i}`, code)));
  check('한 번짜리 코드를 여덟 명이 동시에 써도 한 명만 가입된다', race.filter((r) => r === 'ok').length === 1 && (await pool.query('select 1 from auth.users')).rowCount === 2, race.join(','));
  const many = await rpc('authenticated', boss, 'admin_create_invite', { uses: 5 });
  check('같은 아이디로 두 번 가입할 수 없다', (await join('alice', many)) === 'ok' && (await join('alice', many)) === 'taken');
  await join('bobby', many);
  const [alice, bob] = [await uid('alice'), await uid('bobby')];
  const list = await rpc('authenticated', boss, 'admin_invites');
  check('관리자는 누가 어느 코드를 썼는지 본다', list.find((i) => i.uses === 2)?.used_by.join() === 'alice,bobby');
  await rpc('authenticated', boss, 'admin_revoke_invite', { invite_id: list.find((i) => i.uses === 2).id });
  check('폐기한 코드는 쓸 수 없다', (await join('late', many)) === 'invite');
  const old = await invite();
  await pool.query(`update public.invites set expires_at = now() - interval '1 second' where uses = 0`);
  check('기간이 지난 코드는 쓸 수 없다', (await join('late', old)) === 'invite');
  for (const [name, args] of [['admin_create_invite', {}], ['admin_invites', {}], ['admin_revoke_invite', { invite_id: 1 }], ['admin_restore_character', { backup_id: 1 }]]) {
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
  check('손님이 부를 수 있는 함수는 없고, 회원이 부를 수 있는 것은 정해진 아홉 개다', open.every((o) => o.rolname === 'authenticated') && open.length === 9, open.map((o) => o.proname).join());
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

  // --- 저장 ---
  const enter = (user, id) => rpc('authenticated', user, 'enter_character', { character_id: id });
  const save = (user, id, session, rev, state) => rpc('authenticated', user, 'save_character', { character_id: id, play_session: session, new_rev: rev, new_state: state });
  const phone = await enter(alice, bow);
  const grown = { ...phone.state, level: 12, exp: 34, gold: 567, inventory: [{ itemId: 'hpPotion', count: 9, enhancementLevel: 0 }] };
  check('저장한 것이 그대로 돌아온다', (await save(alice, bow, phone.session, phone.rev + 1, grown)) === phone.rev + 1 && JSON.stringify(sorted((await enterless(bow)).state)) === JSON.stringify(sorted(grown)));
  check('이미 받은 번호나 앞선 번호는 버린다', (await reason(save(alice, bow, phone.session, phone.rev + 1, grown))) === 'stale');
  check('남의 캐릭터에는 들어갈 수도, 저장할 수도, 지울 수도 없다', [await reason(enter(bob, bow)), await reason(save(bob, bow, phone.session, 99, grown)), await reason(rpc('authenticated', bob, 'delete_character', { character_id: bow })), await reason(rpc('authenticated', bob, 'rename_character', { character_id: bow, new_name: '도둑' }))].every((r) => r === 'missing'));
  const tablet = await enter(alice, bow);
  check('다른 기기에서 들어오면 최신 기록을 받고, 앞의 기기는 저장할 수 없다', tablet.state.level === 12 && (await reason(save(alice, bow, phone.session, tablet.rev + 1, { ...grown, gold: 1 }))) === 'taken_over');
  let rev = tablet.rev;
  const refuse = {
    '다른 직업': { ...grown, classId: 'swordsman' }, '옛 버전': { ...grown, version: 4 }, '1,001레벨': { ...grown, level: 1001 }, '0레벨': { ...grown, level: 0 }, '음수 골드': { ...grown, gold: -1 }, '소수 레벨': { ...grown, level: 12.5 },
    '골드 없음': { ...grown, gold: undefined }, '가방 301칸': { ...grown, inventory: Array(301).fill(grown.inventory[0]) }, '가방이 글자': { ...grown, inventory: 'x' }, '너무 큼': { ...grown, junk: 'x'.repeat(140000) }, 배열: [1],
  };
  const results = {};
  for (const [name, state] of Object.entries(refuse)) results[name] = await reason(save(alice, bow, tablet.session, ++rev, state));
  results['빈 기록'] = await reason(save(alice, bow, tablet.session, ++rev, null));
  check('형식이 어긋난 기록은 받지 않는다', Object.values(results).every((r) => r === 'invalid'), Object.entries(results).filter(([, r]) => r !== 'invalid').map(String).join('|'));
  check('레벨이 내려간 기록으로 덮지 않는다', (await reason(save(alice, bow, tablet.session, ++rev, { ...grown, level: 3 }))) === 'regress');
  check('거절된 뒤에도 원래 기록은 그대로다', JSON.stringify(sorted((await enterless(bow)).state)) === JSON.stringify(sorted(grown)));
  await save(alice, bow, tablet.session, ++rev, { ...grown, name: '가짜이름', level: 20 });
  check('저장으로 이름을 바꿀 수 없다', (await enterless(bow)).state.name === '홍길동');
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

  // --- 정지와 마구잡이 시도 ---
  await pool.query('update public.profiles set suspended = true where id = $1', [bob]);
  check('정지된 계정은 아무것도 할 수 없다', (await reason(make(bob, '새이름'))) === 'suspended');
  for (let i = 0; i < 40; i++) await join('guesser', `WRONG-${i}`);
  const fresh = await invite();
  check('틀린 코드가 짧은 동안 많이 들어오면 잠시 모두 막는다', (await join('honest', fresh)) === 'busy');

  /** 기록을 서버 쪽에서 그대로 본다 */
  async function enterless(id) {
    return (await pool.query('select * from public.characters where id = $1', [id])).rows[0];
  }
  function sorted(v) {
    return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : Array.isArray(v) ? v.map(sorted) : v;
  }
} finally {
  await db.stop();
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
