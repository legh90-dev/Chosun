/**
 * 강화 정책(변경 12)을 운영에 올리는 일을 진짜 PostgreSQL에서 미리 해 본다. 사용법: npm run test:forge-release
 * 올리기 바로 앞의 운영과 같은 판(변경 11까지, 그때의 서버 묶음)에서 시작한다. 운영 서버에는 연결하지 않는다.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { playWith } from './playkit.mjs';
import { kit } from './town-kit.mjs';

/** 변경 12를 올리기 바로 앞(2026-12-29)까지 운영에 있던 판의 커밋. 옛 판에서 넘어오는 시험이므로 바꾸지 않는다 */
const LIVE = '5d48e23';
const old = join(mkdtempSync(join(tmpdir(), 'chosun-live-')), 'bundle.mjs');
writeFileSync(old, execFileSync('git', ['show', `${LIVE}:supabase/functions/play/bundle.js`], { maxBuffer: 1 << 24 }));
const { play: livePlay } = await import(pathToFileURL(old).href);

const { check, db, pool, rpc, person, make, row, enter, fill, rested, have, send, session, reason, end } = await kit('release', 25455, '20261229000012');
// 아래에서 연결 하나를 일부러 끊는다. 그 알림으로 시험이 멈추지 않게 한다
pool.on('acquire', (c) => { if (c.listenerCount('error') < 2) c.on('error', () => {}); });
const live = (rand) => async (who, body) => {
  try { return await livePlay(who, JSON.parse(JSON.stringify({ ...body, v: 13 })), { rand, rpc: (n, a) => db.rpc('service_role', null, n, a) }); } catch (e) { if (e.code === 'P0001') return { error: e.message }; throw e; }
};
const [lucky, unlucky] = [() => 0, () => 0.999999];
const IRON = { itemId: 'starIron', count: 500, uid: 2 };
const sql = (name) => pool.query(readFileSync(`supabase/${name}.sql`, 'utf8'));
/** 모든 표의 모든 줄. broken은 새 칸이므로 뺀다 */
const everything = async () => {
  const { rows } = await pool.query(`select schemaname || '.' || tablename as t from pg_tables where schemaname in ('public', 'private') order by 1`);
  const out = {};
  for (const { t } of rows) out[t] = (await pool.query(`select coalesce(jsonb_agg(to_jsonb(x) - 'broken' order by to_jsonb(x)::text), '[]') as v from ${t} x`)).rows[0].v;
  return JSON.stringify(out);
};
const rights = async () => JSON.stringify((await pool.query(`select n.nspname, p.proname, p.proacl::text, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1, 2`)).rows);
const logs = async (request) => (await pool.query('select count(*)::int as n from private.forge_log where ($1::uuid is null or request = $1)', [request ?? null])).rows[0].n;

try {
  const [alice, chief] = [await person('alice'), await person('chief', 'admin')];
  const [bow, spare] = [await make(alice, '활잡이'), await make(alice, '둘째')];
  await enter(alice, bow);
  await enter(alice, spare);
  // 지어낸 기록. 실제 이용자의 기록은 쓰지 않는다: 고유 번호가 없는 +10이 여덟 칸과 가방에 있고, 강화 기록이 150줄
  const worn = { weapon: 'bow4', necklace: 't4_necklace_rare', ring: 't4_ring_rare', armor: 't4_armor_rare', shoes: 't4_shoes_rare', gloves: 't4_gloves_rare', helmet: 't4_helmet_rare', quiver: 'quiver3' };
  const { rows: [{ state: blank }] } = await pool.query('select state from public.characters where id = $1', [bow]);
  const slots = Object.keys(blank.equipped);
  const equipped = Object.fromEntries(slots.map((s, n) => [s, { uid: 50 + n, count: 1, itemId: worn[s], enhancementLevel: 10 }]));
  await fill(bow, [{ itemId: 't6_helmet_hero', uid: 1, enhancementLevel: 10 }, IRON, { itemId: 'bow3', uid: 3, enhancementLevel: 3 }], 5_000_000, { level: 700, equipped });
  await pool.query('update public.characters set level = 700 where id = $1', [bow]);
  await pool.query(`insert into private.forge_log (character_id, request, owner, item_id, from_level, to_level, success, chance, roll, gold, iron, rev) select $1, gen_random_uuid(), $2, 'bow4', n % 10, n % 10 + (n % 2), n % 2 = 1, 0.5, case when n % 2 = 1 then 0.1 else 0.9 end, 5, 5, n from generate_series(1, 150) n`, [bow, alice]);
  const tens = (state) => [...state.inventory, ...Object.values(state.equipped)].filter((i) => i?.enhancementLevel === 10).length;
  check('옛 강화 장비가 있는 기록을 만들었다', slots.length === 8 && tens((await row(bow)).state) === 9 && (await logs()) === 150, slots.join());

  // --- 올리기 앞의 백업(문서 3장의 문장 그대로) ---
  const [snapshot] = readFileSync('docs/v0.16.0-forge-release-check.md', 'utf8').match(/(?<=```sql\n-- 전환 앞의 백업\n)[\s\S]*?(?=```)/) ?? [];
  const charsWere = JSON.stringify((await pool.query('select * from public.characters order by id')).rows);
  await pool.query(snapshot);
  const { rows: kept } = await pool.query(`select b.id, b.state = c.state as same from public.character_backups b join public.characters c on c.id = b.character_id where b.reason = 'release'`);
  const { rows: [whole] } = await pool.query(`select id, jsonb_array_length(data -> 'characters') as n from private.account_backups where owner = $1 and reason = 'release'`, [alice]);
  check('백업 문장이 모든 캐릭터와 계정을 뜨고 캐릭터는 바꾸지 않는다', kept.length === 2 && kept.every((k) => k.same) && whole?.n === 2 && JSON.stringify((await pool.query('select * from public.characters order by id')).rows) === charsWere);

  // --- 변경 12 ---
  const [was, could] = [await everything(), await rights()];
  const t0 = Date.now();
  await sql('migrations/20261229000012_forge_break');
  const took = Date.now() - t0;
  check('변경 12를 적용해도 모든 표의 모든 줄이 그대로다(새 칸 broken만 더해진다)', (await everything()) === was, `${took}ms`);
  check('함수의 권한과 실행 설정이 그대로다', (await rights()) === could);
  check('앞의 기록 150줄은 모두 부서지지 않은 것으로 적힌다', (await pool.query('select count(*)::int as n from private.forge_log where broken')).rows[0].n === 0);

  // --- 서버 함수를 올리기 전의 사이: 새 DB + 지금 운영의 서버 ---
  const go = (uid, level, o = {}) => send(alice, bow, 'forge', { uid, level, ...o.body }, { request: o.request, deps: o.deps ?? playWith(db, o.rand ?? unlucky) });
  const still = async (then) => { const c = await row(bow); return c.rev === then.rev && JSON.stringify(c.state) === JSON.stringify(then.state) && Number(c.gold) === Number(then.gold); };
  let at = await row(bow);
  let r = await go(3, 3, { deps: live(unlucky) });
  check('사이: 앞의 서버에서 실패한 강화는 저장되지 않고, 장비와 골드와 운철이 그대로다', r.error === 'unequal' && (await still(at)) && (await logs()) === 150, r.error);
  r = await go(3, 3, { deps: live(lucky) });
  check('사이: 앞의 서버에서 성공한 +4는 저장된다', r.success === true && have((await row(bow)).state, 'bow3', 4) === 1);
  at = await row(bow);
  await fill(bow, at.state.inventory.map((i) => (i.itemId === 'bow3' ? { ...i, enhancementLevel: 7 } : i)), at.state.gold);
  at = await row(bow);
  r = await go(3, 7, { deps: live(lucky) });
  check('사이: 앞의 서버가 +8에 성공했다고 해도 DB가 저장하지 않는다', r.error === 'unequal' && (await still(at)), r.error);
  r = await go(3, 7, { body: { v: 13 }, rand: lucky });
  check('옛 화면(규칙 13)에서 새 서버로 강화하면 새로 열라고 하고 아무것도 바꾸지 않는다', r.error === 'update' && (await still(at)), r.error);

  // --- 새 서버: 기존 +10 ---
  await rested();
  const refused = [];
  for (const i of [...Object.values(at.state.equipped), at.state.inventory[0]]) refused.push((await go(i.uid, 10, { rand: lucky })).result);
  check('고유 번호가 없는 +10 아홉 점은 모두 강화만 막히고 기록이 그대로다', refused.length === 9 && refused.every((x) => x === 'max') && (await still(at)), refused.join());
  await enter(alice, bow);
  const again = (await row(bow)).state;
  check('새 서버로 다시 들어와도 +10 아홉 점이 그대로다', tens(again) === 9 && JSON.stringify(again.equipped) === JSON.stringify(at.state.equipped));

  // --- 끊김 ---
  const gear = async (level = 3) => { await rested(); await fill(bow, [{ itemId: 'bow3', uid: 3, enhancementLevel: level, id: randomUUID() }, IRON], 1_000_000); return row(bow); };
  const cost = { gold: 200, iron: 2 };
  const once = async (then, request) => { const c = await row(bow); return c.rev === then.rev + 1 && have(c.state, 'bow3') === 0 && then.state.gold - c.state.gold === cost.gold && 500 - have(c.state, 'starIron') === cost.iron && Number(c.gold) === c.state.gold && (await logs(request)) === 1; };
  const cutting = (when, times = 1) => { let left = times; return playWith({ rpc: async (role, who, name, args) => { const cut = name === 'forge_commit' && left > 0 && left--; if (cut && when === 'before') throw new Error('cut'); const got = await db.rpc(role, who, name, args); if (cut) throw new Error('cut'); return got; } }, unlucky); };
  at = await gear();
  let request = randomUUID();
  const early = cutting('before');
  let why = await reason(go(3, 3, { request, deps: early }));
  check('끊김: 저장하기 전에 끊기면 장비와 골드와 운철이 그대로다', why === 'cut' && (await still(at)) && (await logs(request)) === 0);
  r = await go(3, 3, { request, deps: early });
  check('끊김: 같은 요청을 다시 보내면 그때 한 번만 처리한다', r.broken === true && (await once(at, request)));

  at = await gear();
  request = randomUUID();
  const late = cutting('after');
  why = await reason(go(3, 3, { request, deps: late }));
  check('끊김: 저장한 뒤 답을 잃어도 한 번만 부서졌다', why === 'cut' && (await once(at, request)));
  const five = [];
  for (let n = 0; n < 5; n++) { await rested(); five.push(await go(3, 3, { request, rand: lucky })); }
  check('끊김: 다시 다섯 번 물어도(성공할 수를 뽑아도) 처음의 파괴를 알릴 뿐 되살아나거나 더 쓰지 않는다', five.every((x) => x.broken && !x.success && have(x.full.state, 'bow3') === 0) && (await once(at, request)));
  await rested();
  await enter(alice, bow);
  r = await go(3, 3, { request, rand: lucky });
  check('끊김: 새로 접속해 같은 요청을 보내도 같다', r.broken && have((await row(bow)).state, 'bow3') === 0 && (await logs(request)) === 1);
  check('끊김: 부서진 장비에 새 요청을 보내면 없는 장비라고 한다', (await go(3, 3, { rand: lucky })).result === 'missing');

  // DB가 저장하는 도중에 연결이 죽는다. 장비를 지운 다음, 기록을 적기 직전이다
  at = await gear();
  request = randomUUID();
  await pool.query(`create function private.slow() returns trigger language plpgsql as $$ begin perform pg_sleep(20); return new; end $$; create trigger slow before insert on private.forge_log for each row execute function private.slow()`);
  const dying = reason(go(3, 3, { request }));
  let killed = 0;
  for (let n = 0; n < 50 && !killed; n++) {
    await new Promise((d) => setTimeout(d, 100));
    killed = (await pool.query(`select pg_terminate_backend(pid) from pg_stat_activity where wait_event = 'PgSleep' and pid <> pg_backend_pid()`)).rowCount;
  }
  why = await dying;
  await pool.query('drop trigger slow on private.forge_log; drop function private.slow()');
  check('끊김: DB가 저장하는 도중에 죽으면 절반만 남지 않고 모두 없던 일이 된다', killed === 1 && !!why && (await still(at)) && (await logs(request)) === 0, why);
  r = await go(3, 3, { request });
  check('끊김: 그 뒤에 다시 보내면 한 번만 처리한다', r.broken && (await once(at, request)));

  // --- 겹침 ---
  const odd = [];
  const seen = { broke: 0, moved: 0, none: 0 };
  for (let n = 0; n < 25; n++) {
    at = await gear();
    const [f, s] = await Promise.all([go(3, 3), send(alice, bow, 'storage', { moves: [['in', 3, 1]] })]);
    const [bag, { rows: box }] = [have((await row(bow)).state, 'bow3'), await pool.query(`delete from private.storage_items where owner = $1 returning *`, [alice])];
    const [broke, moved] = [f.broken === true, s.result === 'ok'];
    if (broke) seen.broke++; else if (moved) seen.moved++; else seen.none++;
    if (broke === moved || bag !== 0 || box.length !== (moved ? 1 : 0) || (broke && s.result !== 'missing' && s.error !== 'busy') || at.state.gold - (await row(bow)).state.gold !== (broke ? 200 : 0)) odd.push([f.error ?? f.result, broke, s.error ?? s.result, bag, box.length]);
  }
  check('부서지는 강화와 창고에 넣기가 겹쳐도 하나만 일어나고, 장비가 둘이 되거나 까닭 없이 사라지지 않는다(25번)', odd.length === 0, `${JSON.stringify(seen)} ${JSON.stringify(odd.slice(0, 3))}`);
  odd.length = 0;
  for (let n = 0; n < 15; n++) {
    at = await gear();
    const all = await Promise.all(Array.from({ length: 5 }, () => go(3, 3)));
    const c = await row(bow);
    if (all.filter((x) => x.broken).length !== 1 || c.rev !== at.rev + 1 || at.state.gold - c.state.gold !== 200 || 500 - have(c.state, 'starIron') !== 2) odd.push(all.map((x) => x.error ?? x.result));
  }
  check('서로 다른 요청 다섯 개가 겹쳐도 한 번만 부서지고 한 번만 쓴다(15번)', odd.length === 0, JSON.stringify(odd.slice(0, 3)));

  // --- +8로 가는 다른 길 ---
  await gear(7);
  await enter(alice, bow);
  at = await row(bow);
  const say = async (events, more = {}) => { await rested(); await enter(alice, bow); return playWith(db, lucky)(alice, { op: 'report', v: 14, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events }], ...more }); };
  const sneaks = [[['forge', 3, 7]], [['enhance', 3, 8]], [['use', 3, 8]], [['buy', 'bow3', 1, 8]], [['set', { enhancementLevel: 8 }]]];
  const heard = [];
  for (const e of sneaks) { const x = await say(e, { state: { inventory: [{ uid: 3, itemId: 'bow3', count: 1, enhancementLevel: 8 }] } }); heard.push(x.error ?? (x.refused ? 'refused' : 'ok')); }
  const level = async () => { const { state } = await row(bow); return [...state.inventory, ...Object.values(state.equipped)].filter((i) => i?.itemId === 'bow3').map((i) => i.enhancementLevel).join(); };
  check('사냥 보고에 강화나 +8을 섞어 보내도 +7에서 오르지 않는다', /^7(,0)*$/.test((await level()).split(',').sort().reverse().join()), `${heard.join()} → ${await level()}`);
  await rested();
  await fill(bow, [{ itemId: 'bow3', uid: 3, enhancementLevel: 7, id: randomUUID() }, IRON], 1_000_000, { equipped: Object.fromEntries(slots.map((k) => [k, null])) });
  const extra = await send(alice, bow, 'storage', { moves: [['in', 3, 1, 8]] });
  const inn = await send(alice, bow, 'storage', { moves: [['in', 3, 1]], level: 8, enhancementLevel: 8 });
  const inBox = (await pool.query('select id, level from private.storage_items where owner = $1', [alice])).rows;
  const out = inBox.length ? await send(alice, bow, 'storage', { moves: [['out', inBox[0].id, 1]], level: 8, enhancementLevel: 8 }) : null;
  check('창고에 넣고 꺼내며 단계를 적어 보내도 +7 그대로다', extra.error === 'form' && inBox.length === 1 && inBox[0].level === 7 && out?.result === 'ok' && (await level()) === '7', `${inn.error ?? inn.result} ${out?.error ?? out?.result ?? '-'} ${await level()}`);
  const direct = [];
  for (const role of ['anon', 'authenticated']) for (const q of [`update public.characters set state = jsonb_set(state, '{inventory,0,enhancementLevel}', '8')`, `insert into public.character_backups (character_id, reason, rev, state) select id, 'daily', 1, '{}' from public.characters`, `update private.storage_items set level = 8`, `select public.play_commit(null, null, null, 0, 0, 0, 0, '{}', '{}', null, null)`]) direct.push(await reason(db.as(role, alice, q)));
  check('로그인한 기기로 표와 저장 함수를 바로 건드릴 수 없다', direct.every((d) => /permission denied/.test(d ?? '')), direct.map((d) => (d ?? '됨').slice(0, 40)).join(' | '));

  // --- 되살리기 ---
  await pool.query('delete from private.storage_moves; delete from private.storage_items');
  await rpc('authenticated', chief, 'admin_restore_character', { backup_id: (await pool.query(`select id from public.character_backups where character_id = $1 and reason = 'release'`, [bow])).rows[0].id });
  let back = (await row(bow)).state;
  check('전환 앞의 백업으로 캐릭터를 되살리면 +10 아홉 점과 골드와 운철이 돌아온다', tens(back) === 9 && back.gold === 5_000_000 && have(back, 'starIron') === 500 && have(back, 'bow3', 3) === 1);
  await rested();
  await enter(alice, bow);
  check('되살린 뒤 앞의 강화 요청을 다시 보내도 장비를 또 부수지 않는다', (await go(3, 3, { request, rand: unlucky })).broken === true && have((await row(bow)).state, 'bow3', 3) === 1);
  await rpc('authenticated', chief, 'admin_restore_account', { backup_id: whole.id });
  back = (await row(bow)).state;
  check('계정 백업으로 되살려도 같다', tens(back) === 9 && back.gold === 5_000_000);

  // --- 되돌리기 ---
  await rested();
  await enter(alice, bow);
  await go(3, 3);
  const broken = await row(bow);
  const count = await logs();
  const later = await everything();
  await sql('rollback/forge_break');
  check('되돌려도 모든 표의 모든 줄이 그대로고, 부서진 장비는 돌아오지 않는다', (await everything()) === later && have((await row(bow)).state, 'bow3') === 0 && (await logs()) === count);
  check('되돌린 뒤 함수와 권한이 적용 앞과 같다', (await rights()) === could);
  // 새 서버를 먼저 올렸거나 서버 함수보다 DB를 먼저 되돌린 경우
  at = await gear();
  r = await go(3, 3);
  check('차례가 어긋남: 앞의 DB에서 새 서버의 파괴는 저장되지 않고 아무것도 잃지 않는다', !r.broken && (await still(at)), r.error);
  check('되돌린 뒤 앞의 서버는 전처럼 실패해도 장비가 남는다', (await go(3, 3, { deps: live(unlucky) })).result === 'ok' && have((await row(bow)).state, 'bow3', 3) === 1 && broken.rev > 0);
  await sql('migrations/20261229000012_forge_break');
  check('되돌린 뒤 다시 적용할 수 있다', (await go(3, 3)).broken === true);
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 700));
}
await end();
