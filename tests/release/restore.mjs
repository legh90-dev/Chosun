/**
 * 운영에서 읽기 전용으로 내보낸 게임 표를 빈 로컬 DB에 되살려 견주고, 그 사본에서 변경 12와 새 서버를 미리 해 본다.
 * 운영 서버에는 연결하지 않는다. 내보낸 자료에는 이용자의 아이디가 있으므로 저장소에 넣지 않는다.
 * **더는 쓰지 않는다.** 2026-12-30부터 시험에 실제 운영 데이터를 쓰지 않기로 했다. 지난 전환의 기록으로만 남긴다.
 * 사용법: node --no-warnings tests/release/restore.mjs <extract.py가 만든 파일>
 */
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { startDb } from '../server/db.mjs';
import { playWith } from '../server/playkit.mjs';
if (!process.env.OWNER_APPROVED_LIVE_DATA) throw new Error('시험에 실제 운영 데이터를 쓰지 않습니다');
const { at, tables } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
let failed = 0;
const check = (n, ok, d = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, d); };
const db = await startDb(25461, '20261229000012');
const { pool } = db;
const KEYS = { 'public.profiles': 'x.id', 'public.characters': 'x.id', 'private.storages': 'x.owner', 'private.storage_items': 'x.id', 'private.storage_moves': 'x.owner,x.request,x.n', 'private.play_sessions': 'x.character_id', 'public.character_backups': 'x.id', 'private.account_backups': 'x.id', 'private.forge_log': 'x.character_id,x.request', 'private.pedlar_visits': 'x.period', 'private.pedlar_goods': 'x.period,x.slot', 'private.pedlar_buys': 'x.character_id,x.request', 'private.posts': 'x.id' };
const sum = async (t) => (await pool.query(`select md5(coalesce(jsonb_agg(to_jsonb(x) - 'broken' order by ${KEYS[t]}), '[]')::text) as v from ${t} x`)).rows[0].v;
const GEAR = `select c.name, 'bag' as place, null as slot, v as i from public.characters c, jsonb_array_elements(c.state->'inventory') v where coalesce((v->>'enhancementLevel')::int,0)>0 union all select c.name, 'worn', k, v from public.characters c, jsonb_each(c.state->'equipped') e(k,v) where jsonb_typeof(v)='object' and coalesce((v->>'enhancementLevel')::int,0)>0 order by 1,2,3,4`;
const gear = async () => JSON.stringify((await pool.query(GEAR)).rows);
try {
  const users = tables.find((t) => t.t === 'public.profiles').rows;
  for (const u of users) await pool.query('insert into auth.users (id, email) values ($1, $2)', [u.id, `${u.login_id}@x`]);
  for (const { t, rows } of tables) if (rows.length) await pool.query(`insert into ${t} overriding system value select * from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(rows)]);
  // 자동으로 매기는 번호를 이어 맞춘다
  for (const t of ['public.character_backups', 'private.account_backups', 'private.posts']) await pool.query(`select setval(pg_get_serial_sequence('${t}', 'id'), greatest((select max(id) from ${t}), 1))`);
  const same = [];
  for (const { t, md5 } of tables) if ((await sum(t)) !== md5) same.push(t);
  check(`${at}의 내보내기를 빈 DB에 되살리면 표 ${tables.length}개의 모든 줄이 운영과 같다(md5)`, same.length === 0, same.join());
  const before = await gear();
  const list = JSON.parse(before);
  check('강화 장비가 있다', list.length > 0, list.map((g) => `${g.name}/${g.place}${g.slot ? ':' + g.slot : ''}/${g.i.itemId}+${g.i.enhancementLevel}`).join(' '));
  await pool.query(readFileSync('supabase/migrations/20261229000012_forge_break.sql', 'utf8'));
  const diff = [];
  for (const { t, md5 } of tables) if ((await sum(t)) !== md5) diff.push(t);
  check('변경 12를 적용해도 모든 줄이 같다', diff.length === 0 && (await gear()) === before, diff.join());

  const play = playWith(db, () => 0);
  for (const name of [...new Set(list.map((g) => g.name))]) {
    const { rows: [c] } = await pool.query('select * from public.characters where name = $1', [name]);
    const inn = await play(c.owner, { op: 'enter', v: 15, character: c.id });
    check(`${name}: 새 서버로 들어간다`, !!inn.session, inn.error ?? '');
    const now = () => pool.query('select state from public.characters where id = $1', [c.id]).then((r) => r.rows[0].state);
    const mine = JSON.stringify(JSON.parse(await gear()).filter((g) => g.name === name).map((g) => [g.place, g.slot, g.i.itemId, g.i.enhancementLevel, g.i.uid]));
    check(`${name}: 들어간 뒤에도 강화 장비의 자리와 단계가 같다`, mine === JSON.stringify(list.filter((g) => g.name === name).map((g) => [g.place, g.slot, g.i.itemId, g.i.enhancementLevel, g.i.uid])));
    let n = (await pool.query('select seq from private.play_sessions where character_id = $1', [c.id])).rows[0].seq;
    const rest = () => pool.query('delete from private.throttle');
    const report = async (events) => { await rest(); const a = await play(c.owner, { op: 'report', v: 15, character: c.id, session: inn.session, known: n, batches: [{ n: n + 1, events }] }); if (!a.error) n++; return a; };
    const trade = async (body) => { await rest(); return play(c.owner, { v: 15, character: c.id, session: inn.session, request: randomUUID(), ...body }); };
    for (const g of list.filter((x) => x.name === name)) {
      const { uid, itemId, enhancementLevel: lv } = g.i;
      const find = (s) => [...s.inventory, ...Object.values(s.equipped).filter(Boolean)].filter((i) => i.itemId === itemId && i.enhancementLevel === lv).length;
      const start = find(await now());
      const deny = lv >= 7 ? (await trade({ op: 'forge', uid, level: lv })).result : '-';
      let steps = [];
      let cur = uid;
      if (g.place === 'worn') { const a = await report([['off', g.slot]]); steps.push(a.error ?? (a.refused ? 'refused' : 'off')); cur = (await now()).inventory.find((i) => i.itemId === itemId && i.enhancementLevel === lv)?.uid; }
      const a = await trade({ op: 'storage', moves: [['in', cur, 1]] });
      steps.push(`in:${a.error ?? a.result}`);
      const box = a.storage?.find((s) => s.itemId === itemId && s.enhancementLevel === lv);
      const b = await trade({ op: 'storage', moves: [['out', box?.id, 1]] });
      steps.push(`out:${b.error ?? b.result}`);
      const back = (await now()).inventory.filter((i) => i.itemId === itemId && i.enhancementLevel === lv).at(-1);
      if (g.place === 'worn') { const d = await report([['use', back.uid]]); steps.push(d.error ?? (d.refused ? 'refused' : 'on')); }
      const end = await now();
      const placed = g.place === 'worn' ? end.equipped[g.slot]?.itemId === itemId && end.equipped[g.slot]?.enhancementLevel === lv : find(end) === start;
      check(`${name} ${itemId}+${lv}: ${lv >= 7 ? '강화만 막히고, ' : ''}벗고 창고에 넣고 꺼내 다시 제자리에 둔다`, (lv < 7 || deny === 'max') && placed && find(end) === start && !steps.some((s) => /refused|unequal|form|error/.test(s)), `${deny} ${steps.join(',')}`);
    }
  }
} catch (e) { check('끝까지', false, String(e.stack).slice(0, 600)); }
await db.stop();
console.log(failed ? `실패 ${failed}` : '모두 통과');
process.exit(failed ? 1 : 0);
