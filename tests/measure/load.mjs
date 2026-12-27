/**
 * 여러 사람이 함께 사냥할 때의 서버 호출량, 통신량, DB 증가량을 잰다. 임시 PostgreSQL만 쓰며 실제 Supabase에는 닿지 않는다.
 * 사용법: node --experimental-strip-types --no-warnings tests/measure/load.mjs [사람 수=10] [분=30]
 */
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const [people, minutes] = [Number(process.argv[2] ?? 10), Number(process.argv[3] ?? 30)];
const port = 25500 + people;
const out = mkdtempSync(join(tmpdir(), 'chosun-load-'));
await build({ configFile: false, logLevel: 'error', build: { outDir: out, target: 'es2022', minify: false, copyPublicDir: false, lib: { entry: resolve('tests/measure/client.ts'), formats: ['es'], fileName: () => 'client.mjs' } } });
// 함께 묶인 balance 도구가 명령줄 인자를 자기 것으로 알지 않게 비운다.
process.argv.length = 2;
const { client, strong } = await import(join(out, 'client.mjs'));
const db = await startDb(25460 + (people % 20));
/** Edge Function과 DB 사이의 호출 */
const inner = { calls: {}, up: 0, down: 0 };
const { rpc } = db;
db.rpc = async (role, user, name, args) => {
  const got = await rpc(role, user, name, args);
  if (role === 'service_role') { inner.calls[name] = (inner.calls[name] ?? 0) + 1; inner.up += JSON.stringify(args).length; inner.down += JSON.stringify(got)?.length ?? 0; }
  return got;
};
const http = await startHttp(db, port);
const calls = [];
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const at = performance.now();
  const res = await real(url, { ...init, keepalive: false });
  const body = Buffer.from(await res.clone().arrayBuffer());
  let op = '';
  try { op = JSON.parse(init.body).op ?? ''; } catch { /* 본문이 없는 요청 */ }
  calls.push({ at, ms: performance.now() - at, name: new URL(url).pathname.split('/').at(-1) + (op && `:${op}`), up: init.body?.length ?? 0, down: body.length, gz: gzipSync(body).length, error: body.toString().includes('"error"') });
  return res;
};
const LEVELS = [1, 20, 60, 120, 200, 300, 450, 600, 800, 950];
const base = `http://127.0.0.1:${port}`;
const players = [];
for (let i = 0; i < people; i++) {
  const [login, cls, level] = [`tester_${i}`, i % 2 ? 'swordsman' : 'archer', LEVELS[i % LEVELS.length]];
  const { rows: [{ id: who }] } = await db.pool.query(`insert into auth.users (email, password) values ($1, 'password1') returning id`, [`${login}@players.chosun-rpg.invalid`]);
  await db.pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [who, login]);
  const id = await rpc('authenticated', who, 'create_character', { new_name: `부하시험${i}`, new_class: cls });
  if (level > 1) await db.pool.query('update public.characters set state = state || $2::jsonb, level = $3, gold = ($2::jsonb ->> \'gold\')::bigint, rev = rev + 1 where id = $1', [id, JSON.stringify(strong(cls, level)), level]);
  players.push({ login, id, level });
}
const size = async () => Object.fromEntries((await db.pool.query(`select c.relname, pg_total_relation_size(c.oid)::int as n from pg_class c join pg_namespace s on s.oid = c.relnamespace where c.relkind = 'r' and s.nspname in ('public', 'private') order by 2 desc`)).rows.map((r) => [r.relname, r.n]));
const began = performance.now();
const start = await size();
const games = [];
for (const p of players) games.push(await client(base, p.login, p.id));
const count = (list, key) => Object.fromEntries([...Map.groupBy(list, key)].map(([k, v]) => [k, v.length]));
const show = async (label) => {
  const min = (performance.now() - began) / 60000;
  const plays = calls.filter((c) => c.name === 'play:report').map((c) => c.ms).sort((a, b) => a - b);
  const sum = (k) => calls.reduce((n, c) => n + c[k], 0);
  console.log(JSON.stringify({ label, min: +min.toFixed(1), people, calls: calls.length, by: count(calls, (c) => c.name), perPersonMin: +(calls.length / people / min).toFixed(2), upKB: sum('up') >> 10, downKB: sum('down') >> 10, gzKB: sum('gz') >> 10, inner: { ...inner.calls }, innerUpKB: inner.up >> 10, innerDownKB: inner.down >> 10, reportMs: { mid: plays[plays.length >> 1]?.toFixed(1), p95: plays[Math.floor(plays.length * 0.95)]?.toFixed(1), max: plays.at(-1)?.toFixed(1) }, errors: calls.filter((c) => c.error).length, size: await size(), start: label === 'end' ? start : undefined }));
};
for (let m = 1; m <= minutes; m++) {
  await new Promise((r) => setTimeout(r, 60_000));
  if (m % 5 === 0) for (const g of games) g.shopping();
  if (m % 10 === 5) for (const g of games) g.travel();
  if (m === 10) await show('10분');
}
for (const g of games) g.saved = await g.stop();
await show('end');
const { rows } = await db.pool.query('select id, state, level, gold from public.characters');
players.forEach((p, i) => {
  const g = games[i], s = rows.find((r) => r.id === p.id), w = g.world.player;
  console.log(JSON.stringify({ from: p.level, level: w.level, kills: g.kills(), ...g.tally, saved: g.saved, same: s.level === w.level && Number(s.gold) === w.gold && s.state.exp === w.exp && s.state.inventory.length === w.inventory.items.length, gold: w.gold, stateB: JSON.stringify(s.state).length }));
});
const { rows: why } = await db.pool.query('select why, count(*)::int as n from private.play_rejects group by 1');
const { rows: [log] } = await db.pool.query('select count(*)::int as n, avg(pg_column_size(l.*))::int as b from private.play_log l');
const { rows: play } = await db.pool.query('select max(octet_length(play::text)) as max, avg(octet_length(play::text))::int as avg from private.play_sessions');
console.log(JSON.stringify({ rejects: why, log, play }));
await http.stop();
await db.stop();
process.exit(0);
