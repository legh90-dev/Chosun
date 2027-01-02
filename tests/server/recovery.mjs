/** 창고를 쓴 뒤의 캐릭터 복원과 계정 복원을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:recovery */
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { startDb } from './db.mjs';
import { playWith } from './playkit.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [recovery] ${name}${detail ? `  (${detail})` : ''}`);
};
const reason = (promise) => promise.then(() => null, (e) => e.message);
const V = 16;
const db = await startDb(25438);
try {
  const { pool, rpc } = db;
  const play = playWith(db);
  const person = async (login, role = 'player') => {
    const { rows: [{ id }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [login]);
    await pool.query('insert into public.profiles (id, login_id, role) values ($1, $2, $3)', [id, login, role]);
    return id;
  };
  const [boss, alice] = [await person('chief', 'admin'), await person('alice')];
  const make = (name, cls) => rpc('authenticated', alice, 'create_character', { new_name: name, new_class: cls });
  const [bow, sword] = [await make('활잡이', 'archer'), await make('칼잡이', 'swordsman')];
  const row = async (id) => (await pool.query('select * from public.characters where id = $1', [id])).rows[0];
  const session = {};
  // 한 번 들어가면 기록이 온라인의 모양을 갖춘다
  const settle = async (id) => void (await play(alice, { op: 'enter', v: V, character: id }));
  await settle(bow);
  await settle(sword);
  const move = async (id, moves) => {
    await pool.query('delete from private.throttle');
    session[id] = (await play(alice, { op: 'enter', v: V, character: id })).session;
    const got = await play(alice, { op: 'storage', v: V, character: id, session: session[id], request: randomUUID(), moves });
    if (got.result !== 'ok') throw new Error(`옮기지 못함: ${JSON.stringify(got).slice(0, 200)}`);
    return got.storage;
  };
  const stored = async () => (await pool.query('select * from private.storage_items where owner = $1 order by stored_at, id', [alice])).rows;
  const setState = (id, change) => pool.query('update public.characters set state = state || $2::jsonb, gold = coalesce(($2::jsonb ->> \'gold\')::bigint, gold), rev = rev + 1 where id = $1', [id, JSON.stringify(change)]);
  const fill = (id, items, more = {}) => setState(id, { nextUid: 1000, equipped: {}, gold: 0, ...more, inventory: items.map((i, n) => ({ uid: n + 1, count: 1, enhancementLevel: 0, ...i })) });
  const save = async (id) => (await pool.query('insert into public.character_backups (character_id, reason, rev, state) select id, \'test\', rev, state from public.characters where id = $1 returning id', [id])).rows[0].id;
  const restore = (id) => rpc('authenticated', boss, 'admin_restore_character', { backup_id: id });
  const restoreAll = (id) => rpc('authenticated', boss, 'admin_restore_account', { backup_id: id });
  const lastBackup = async (id, why = 'restore') => (await pool.query('select id from public.character_backups where character_id = $1 and reason = $2 order by id desc limit 1', [id, why])).rows[0].id;
  const has = async (id, item) => {
    const { state } = await row(id);
    return [...state.inventory, ...Object.values(state.equipped ?? {}).filter(Boolean)].filter((i) => i.itemId === item).reduce((n, i) => n + i.count, 0);
  };
  const kept = async (item) => (await stored()).filter((i) => i.item_id === item).reduce((n, i) => n + i.count, 0);
  /** 활, 칼, 창고에 있는 수 */
  const where = async (item) => [await has(bow, item), await has(sword, item), await kept(item)].join('/');
  const find = async (item) => (await stored()).find((i) => i.item_id === item).id;
  /** 옮긴 기록을 모두 더한 것이 늘 지금의 창고와 같아야 한다 */
  const explained = async () => {
    const { rows } = await pool.query(`select k from (
      select concat_ws('/', item_id, level, bound, item) k, sum(case kind when 'in' then count else -count end) n from private.storage_moves where owner = $1 group by 1
      union all select concat_ws('/', item_id, level, bound, case when item_id like 'longsword%' then id end), -sum(count) from private.storage_items where owner = $1 group by 1) t group by k having sum(n) <> 0`, [alice]);
    return rows.length === 0;
  };
  const clean = () => pool.query('delete from private.storage_items; delete from private.storage_moves');
  const GEAR = { itemId: 'longsword1', enhancementLevel: 4, bound: true };

  // --- 캐릭터만 되살리기 ---
  await fill(bow, [GEAR, { itemId: 'hide', count: 100 }]);
  await fill(sword, []);
  let b = await save(bow);
  await move(bow, [['in', 1, 1], ['in', 2, 60]]);
  await restore(b);
  check('백업 뒤에 넣은 것이 복제되지 않는다', (await where('longsword1')) === '0/0/1' && (await where('hide')) === '40/0/60' && (await explained()), `검 ${await where('longsword1')}, 가죽 ${await where('hide')}`);

  await clean(); await fill(bow, [GEAR, { itemId: 'hide', count: 100 }]); await fill(sword, []);
  await move(bow, [['in', 1, 1], ['in', 2, 60]]);
  b = await save(sword);
  await move(sword, [['out', await find('longsword1'), 1], ['out', await find('hide'), 60]]);
  await restore(b);
  const back = (await row(sword)).state.inventory.find((i) => i.itemId === 'longsword1');
  check('백업 뒤에 꺼낸 것이 사라지지 않고 강화와 귀속과 고유 번호도 그대로다', (await where('longsword1')) === '0/1/0' && (await where('hide')) === '40/60/0' && back.enhancementLevel === 4 && back.bound === true && !!back.id, `검 ${await where('longsword1')}, 가죽 ${await where('hide')}`);
  if (process.argv[2] === 'repro') throw new Error('재현만');
  const entered = await play(alice, { op: 'enter', v: V, character: sword });
  check('되살린 캐릭터로 들어가면 게임 규칙이 그 가방을 그대로 받아들인다', entered.state?.inventory.some((i) => i.id === back.id && i.bound && i.enhancementLevel === 4) && (await where('hide')) === '40/60/0');

  await clean(); await fill(bow, [GEAR]); await fill(sword, []);
  b = await save(bow);
  await move(bow, [['in', 1, 1]]);
  await move(sword, [['out', await find('longsword1'), 1]]);
  await restore(b);
  check('다른 캐릭터에게 간 장비가 둘이 되지 않는다', (await where('longsword1')) === '0/1/0' && (await explained()));

  await clean(); await fill(sword, []); await fill(bow, [], { equipped: { weapon: { uid: 5, count: 1, ...GEAR } } });
  b = await save(bow);
  await fill(bow, [{ ...GEAR, uid: 5 }]);
  await move(bow, [['in', 5, 1]]);
  await restore(b);
  check('백업 때 차고 있던 장비를 벗어 넣었어도 복제되지 않는다', (await where('longsword1')) === '0/0/1' && (await row(bow)).state.equipped.weapon === null, await where('longsword1'));

  await clean(); await fill(bow, [{ itemId: 'hide', count: 50 }, GEAR]);
  b = await save(bow);
  await move(bow, [['in', 1, 50], ['in', 2, 1]]);
  await move(bow, [['out', await find('hide'), 50], ['out', await find('longsword1'), 1]]);
  await restore(b);
  check('넣었다가 도로 꺼낸 것은 백업 때 그대로다', (await where('hide')) === '50/0/0' && (await where('longsword1')) === '1/0/0', `${await where('hide')} ${await where('longsword1')}`);

  // --- 없던 일이 된 성장에서 나온 것 ---
  await clean(); await fill(bow, [], { gold: 5000 }); await fill(sword, []);
  b = await save(bow);
  await fill(bow, [{ itemId: 'hpPotion', count: 30 }], { gold: 0 });
  await move(bow, [['in', 1, 30]]);
  await restore(b);
  check('백업 뒤에 산 것을 넣고 되살리면, 돈이 돌아오는 대신 창고의 물건을 거둔다', (await where('hpPotion')) === '0/0/0' && Number((await row(bow)).gold) === 5000 && (await explained()));
  await restore(b);
  check('같은 백업으로 한 번 더 되살려도 결과가 같다', (await where('hpPotion')) === '0/0/0' && Number((await row(bow)).gold) === 5000 && (await explained()));
  await restore(await lastBackup(bow));
  await clean(); await fill(bow, [], { gold: 5000 });
  b = await save(bow);
  await fill(bow, [{ itemId: 'hpPotion', count: 30 }], { gold: 0 });
  await move(bow, [['in', 1, 30]]);
  await restore(b);
  await restore(await lastBackup(bow));
  check('되살린 것을 다시 무르면 거둔 물건이 돌아오고 돈은 도로 준다', (await where('hpPotion')) === '30/0/0' && Number((await row(bow)).gold) === 0 && (await explained()));

  await clean(); await fill(bow, [], { gold: 5000 }); await fill(sword, []);
  b = await save(bow);
  await fill(bow, [{ itemId: 'hpPotion', count: 30 }], { gold: 0 });
  await move(bow, [['in', 1, 30]]);
  await move(sword, [['out', await find('hpPotion'), 20]]);
  const mark = JSON.stringify([await row(bow), await row(sword), await stored()]);
  check('거둘 것을 다른 캐릭터가 이미 가져갔으면 멈추고 아무것도 바꾸지 않는다', (await reason(restore(b))) === 'storage_short' && JSON.stringify([await row(bow), await row(sword), await stored()]) === mark);

  await clean(); await fill(bow, [{ itemId: 'hide', count: 300 }]); await fill(sword, []);
  await move(bow, [['in', 1, 300]]);
  await fill(bow, Array.from({ length: 300 }, () => ({ ...GEAR, bound: false })));
  b = await save(bow);
  await fill(bow, []);
  await move(bow, [['out', await find('hide'), 300]]);
  check('되살린 가방이 300칸을 넘으면 멈춘다', (await reason(restore(b))) === 'bag_full' && (await where('hide')) === '300/0/0');

  await clean(); await fill(bow, [GEAR]);
  await rpc('authenticated', alice, 'delete_character', { character_id: bow });
  await restore(await lastBackup(bow, 'delete'));
  check('지운 캐릭터를 되살릴 수 있다', (await row(bow)).deleted_at === null && (await where('longsword1')) === '1/0/0');

  // --- 계정 전체 ---
  await clean(); await pool.query('delete from private.account_backups');
  await fill(bow, [GEAR, { itemId: 'hide', count: 100 }], { gold: 10 }); await fill(sword, [{ itemId: 'hpPotion', count: 5 }]);
  const first = [await where('longsword1'), await where('hide'), await where('hpPotion')];
  const before = await save(bow);
  await move(bow, [['in', 1, 1], ['in', 2, 60]]);
  const auto = (await pool.query('select * from private.account_backups')).rows;
  check('그날 처음 옮기기 직전에 계정 전체가 저절로 백업된다', auto.length === 1 && auto[0].reason === 'daily' && auto[0].data.characters.length === 2 && auto[0].data.items.length === 0 && auto[0].data.characters.find((c) => c.id === bow).state.inventory.length === 2);
  await move(sword, [['out', await find('longsword1'), 1], ['in', 1, 5]]);
  check('하루에 한 번만 백업한다', (await pool.query('select count(*)::int n from private.account_backups')).rows[0].n === 1);
  const between = await save(sword);
  const late = [await where('longsword1'), await where('hide'), await where('hpPotion')];
  await restoreAll(auto[0].id);
  check('계정 복원은 모든 캐릭터와 창고를 같은 때로 되돌린다', JSON.stringify([await where('longsword1'), await where('hide'), await where('hpPotion')]) === JSON.stringify(first) && (await explained()), first.join(' '));
  await restore(between);
  check('계정 복원 뒤에 그사이의 캐릭터 백업을 써도 복제되지 않는다', (await where('longsword1')) === '1/0/0' && (await where('hpPotion')) === '0/5/0' && (await explained()), `${await where('longsword1')} ${await where('hpPotion')}`);
  await restore(before);
  check('계정 복원 뒤에 더 앞의 캐릭터 백업을 써도 맞다', (await where('longsword1')) === '1/0/0' && (await where('hide')) === '100/0/0' && (await explained()));
  const undo = (await pool.query(`select id from private.account_backups where reason = 'restore' and jsonb_array_length(data -> 'items') > 0 order by id limit 1`)).rows[0].id;
  await restoreAll(undo);
  check('계정 복원도 다시 무를 수 있다', JSON.stringify([await where('longsword1'), await where('hide'), await where('hpPotion')]) === JSON.stringify(late) && (await explained()), late.join(' '));
  await move(sword, []);
  check('복원 뒤에도 창고를 그대로 쓴다', (await move(sword, [['in', (await row(sword)).state.inventory[0].uid, 1]])).some((i) => i.itemId === 'longsword1') && (await explained()));

  const third = await make('새사람', 'archer');
  await move(third, [['out', await find('hide'), 10]]);
  const mark2 = JSON.stringify([await row(bow), await row(sword), await stored()]);
  check('백업 뒤에 만든 캐릭터가 창고를 썼으면 계정 복원을 멈춘다', (await reason(restoreAll(auto[0].id))) === 'new_character' && JSON.stringify([await row(bow), await row(sword), await stored()]) === mark2);
  const { rows: [{ id: fresh }] } = await pool.query(`insert into private.account_backups (owner, reason, storage_rev, data) select $1, 'test', (select rev from private.storages where owner = $1), private.account_state($1) returning id`, [alice]);
  await pool.query(`update private.storage_items set status = 'listed' where id = $1`, [await find('hide')]);
  const stopped = await reason(restoreAll(fresh));
  check('판매 등록된 것이 있으면 계정 복원을 멈춘다', stopped === 'listed', `${stopped}`);
  await pool.query(`update private.storage_items set status = 'stored'`);

  // --- 옮기는 동안의 백업과 복원 ---
  await clean(); await fill(bow, [{ itemId: 'hide', count: 500 }]); await fill(sword, []); await fill(third, []);
  await move(bow, [['in', 1, 250]]);
  b = await save(sword);
  let odd = 0;
  let busy = true;
  await pool.query('delete from private.throttle');
  const names = { [bow]: 1, [sword]: 1 };
  for (const id of Object.keys(names)) session[id] = (await play(alice, { op: 'enter', v: V, character: id })).session;
  const watch = (async () => { while (busy) {
    const { rows: [{ data }] } = await pool.query(`with s as (insert into private.account_backups (owner, reason, storage_rev, data) select $1, 'watch', 0, private.account_state($1) returning data) select data from s`, [alice]);
    const n = [...data.characters.flatMap((c) => c.state.inventory), ...data.items].filter((i) => (i.itemId ?? i.item_id) === 'hide').reduce((a, i) => a + i.count, 0);
    if (n !== 500) odd++;
  } })();
  for (let i = 0; i < 12; i++) {
    await pool.query('delete from private.throttle');
    const [hide] = await stored();
    const mine = (await row(bow)).state.inventory.find((x) => x.itemId === 'hide');
    await Promise.all([
      play(alice, { op: 'storage', v: V, character: bow, session: session[bow], request: randomUUID(), moves: [['in', mine.uid, 3]] }),
      play(alice, { op: 'storage', v: V, character: sword, session: session[sword], request: randomUUID(), moves: [['out', hide.id, 5]] }),
      ...(i % 4 === 3 ? [restore(b)] : []),
    ]);
    if (i % 4 === 3) session[sword] = (await play(alice, { op: 'enter', v: V, character: sword })).session;
  }
  busy = false;
  await watch;
  const total = (await where('hide')).split('/').reduce((a, n) => a + Number(n), 0);
  check('옮기는 도중에 뜬 계정 백업도 늘 앞뒤가 맞고, 복원이 겹쳐도 전체 수가 그대로다', odd === 0 && total === 500 && (await explained()), `어긋난 백업 ${odd}, 합 ${total}`);

  // --- 권한과 되돌리기 ---
  const denied = [];
  for (const [role, who] of [['authenticated', alice], ['anon', null]]) for (const name of ['admin_restore_character', 'admin_restore_account']) denied.push(await reason(rpc(role, who, name, { backup_id: 1 })));
  denied.push(await reason(db.as('authenticated', alice, 'select * from private.account_backups')), await reason(db.as('service_role', null, 'select * from private.account_backups')));
  check('관리자가 아니면 복원할 수 없고 계정 백업도 볼 수 없다', denied.every((m) => /denied/.test(m ?? '')), denied.join(', '));
  // 되돌리는 차례는 나중에 더한 것부터다.
  await pool.query(readFileSync('supabase/rollback/market.sql', 'utf8'));
  await pool.query(readFileSync('supabase/rollback/recovery.sql', 'utf8'));
  const first1 = readFileSync('supabase/migrations/20261226000001_accounts.sql', 'utf8');
  const body = (await pool.query(`select prosrc from pg_proc where proname = 'admin_restore_character'`)).rows[0].prosrc;
  check('되돌리면 복원 함수가 처음 것과 똑같아진다', first1.includes(body) && (await pool.query(`select count(*)::int n from pg_proc where proname = 'admin_restore_account'`)).rows[0].n === 0);
} catch (e) {
  check('끝까지 실행된다', false, `${e.stack}`.slice(0, 900));
} finally {
  await db.stop();
}
console.log(failed ? `\n${failed}개 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
