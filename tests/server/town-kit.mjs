/** 강화, 보따리상, 게시판을 진짜 PostgreSQL에서 시험하기 위한 준비 */
import { randomUUID } from 'node:crypto';
import { startDb } from './db.mjs';
import { playWith } from './playkit.mjs';

export async function kit(label, port, upTo) {
  let failed = 0;
  const check = (name, ok, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  [${label}] ${name}${detail ? `  (${detail})` : ''}`);
  };
  const db = await startDb(port, upTo);
  // 시험이 뜻밖에 멈춰도 띄워 둔 DB는 끈다.
  process.on('uncaughtException', async (e) => {
    console.error(e);
    await db.stop();
    process.exit(1);
  });
  const { pool, rpc } = db;
  const person = async (login, role = 'player') => {
    const { rows: [{ id }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [login]);
    await pool.query('insert into public.profiles (id, login_id, role) values ($1, $2, $3)', [id, login, role]);
    return id;
  };
  const make = (who, name, cls = 'archer') => rpc('authenticated', who, 'create_character', { new_name: name, new_class: cls });
  const row = async (id) => (await pool.query('select * from public.characters where id = $1', [id])).rows[0];
  const play = playWith(db);
  const session = {};
  const enter = async (who, id) => (session[id] = (await play(who, { op: 'enter', v: 14, character: id })).session);
  /** 가방과 골드를 시험에 맞게 채운다 */
  const fill = async (id, items, gold, more = {}) => pool.query('update public.characters set gold = $3::bigint, state = state || $2::jsonb, rev = rev + 1 where id = $1',
    [id, JSON.stringify({ inventory: items.map((i, n) => ({ uid: n + 1, count: 1, enhancementLevel: 0, ...i })), nextUid: 1000, gold, ...more }), gold]);
  const rested = () => pool.query('delete from private.throttle');
  const have = (state, item, level) => [...state.inventory, ...Object.values(state.equipped).filter(Boolean)].filter((i) => i.itemId === item && (level === undefined || i.enhancementLevel === level)).reduce((n, i) => n + i.count, 0);
  const send = (who, id, op, body, { request = randomUUID(), deps = play } = {}) => deps(who, { op, v: 14, character: id, session: session[id], request, ...body });
  return { check, db, pool, rpc, person, make, row, play, session, enter, fill, rested, have, send, reason: (p) => p.then(() => null, (e) => e.message), end: async () => { await db.stop(); process.exit(failed ? 1 : 0); } };
}
